import { z } from "zod";
import { WebToolsError, type WebFailure, type WebHit, type WebPage, type WebToolsErrorCode } from "./web-tools";

/** Client-side limit per call. */
export const CALL_TIMEOUT_MS = 60_000;
/** Hits asked from every search provider. */
export const SEARCH_LIMIT = 8;
/** Pages read at once by providers that read one URL per call. */
export const READ_CONCURRENCY = 3;

/** Provider error envelope. Only the code and request id are read, for logs. */
const errorEnvelope = z.object({
  error: z.object({ code: z.string().nullish() }).nullish(),
  request_id: z.string().nullish(),
});

export type JsonCall = {
  provider: string;
  op: "search" | "fetch";
  method: "GET" | "POST";
  url: URL | string;
  headers: Record<string, string>;
  body?: unknown;
  signal?: AbortSignal;
  /** Provider-specific status meanings, checked before the shared ones. */
  statusCodes?: Partial<Record<number, WebToolsErrorCode>>;
};

/**
 * One JSON call with the shared timeout and status mapping. Every failure becomes a `WebToolsError` with a plain code.
 * Logs the provider name, status and the provider's own error code and request id only; never keys or messages.
 */
export async function callJson(call: JsonCall): Promise<unknown> {
  const timeout = AbortSignal.timeout(CALL_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(call.url, {
      method: call.method,
      headers: {
        ...call.headers,
        ...(call.body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: call.body !== undefined ? JSON.stringify(call.body) : undefined,
      signal: call.signal ? AbortSignal.any([call.signal, timeout]) : timeout,
    });
  } catch {
    const code: WebToolsErrorCode = timeout.aborted && !call.signal?.aborted ? "timeout" : "network";
    logFailure(call, code, undefined, undefined);
    throw new WebToolsError(code);
  }

  if (!res.ok) {
    const envelope = errorEnvelope.safeParse(await res.json().catch(() => null));
    const code = codeForStatus(res.status, call.statusCodes);
    logFailure(
      call,
      res.status,
      envelope.success ? (envelope.data.error?.code ?? undefined) : undefined,
      envelope.success ? (envelope.data.request_id ?? undefined) : undefined,
    );
    throw new WebToolsError(code, res.status);
  }

  try {
    return await res.json();
  } catch {
    throw new WebToolsError("unknown", res.status);
  }
}

/** The plain code for an HTTP status. Provider-specific meanings win over the shared ones. */
export function codeForStatus(status: number, extra: Partial<Record<number, WebToolsErrorCode>> = {}): WebToolsErrorCode {
  const mapped = extra[status];
  if (mapped) return mapped;
  if (status === 401 || status === 403) return "auth";
  if (status === 402) return "credits";
  if (status === 429) return "rate_limited";
  if (status === 503) return "busy";
  return "unknown";
}

/** Parses a provider reply. A reply of an unexpected shape is an `unknown` failure. */
export function parseReply<S extends z.ZodType>(schema: S, raw: unknown): z.output<S> {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new WebToolsError("unknown");
  return parsed.data;
}

/**
 * Reads each URL, `READ_CONCURRENCY` at a time, in result order. A failed read becomes that page's failure. An auth or
 * credits refusal on the first URL is a whole-call failure instead, so a bad key is reported once.
 */
export async function readEach(
  urls: string[],
  read: (url: string) => Promise<WebPage>,
): Promise<{ pages: WebPage[]; failed: WebFailure[] }> {
  const outcomes = await mapLimit(urls, READ_CONCURRENCY, async (url, index) => {
    try {
      const page = await read(url);
      if (page.text.trim() === "") return { failure: { url, reason: "no readable text" } };
      return { page };
    } catch (err) {
      if (!(err instanceof WebToolsError)) throw err;
      if (index === 0 && (err.code === "auth" || err.code === "credits")) throw err;
      return { failure: { url, reason: err.code === "timeout" ? "the page timed out" : "could not be read" } };
    }
  });
  const pages: WebPage[] = [];
  const failed: WebFailure[] = [];
  for (const outcome of outcomes) {
    if (outcome.page) pages.push(outcome.page);
    if (outcome.failure) failed.push(outcome.failure);
  }
  return { pages, failed };
}

/** Maps `items` with at most `limit` calls running at once. Results keep the input order. */
export async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      out[index] = await fn(items[index] as T, index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

/** A hit with its title and snippet tidied, or null when the URL is not http(s). */
export function toHit(url: string, title: string | null | undefined, snippet: string | null | undefined, siteName?: string): WebHit | null {
  if (!isHttpUrl(url)) return null;
  const hit: WebHit = { title: oneLine(title) || url, url, snippet: oneLine(snippet) };
  if (siteName) hit.siteName = siteName;
  return hit;
}

/** The host of a URL without "www.", or "" when it does not parse. */
export function hostOf(url: string): string {
  if (!URL.canParse(url)) return "";
  return new URL(url).hostname.replace(/^www\./, "");
}

export function isHttpUrl(value: string): boolean {
  if (!URL.canParse(value)) return false;
  const { protocol } = new URL(value);
  return protocol === "http:" || protocol === "https:";
}

/** Collapses whitespace so titles and snippets fit on one line. Null or blank becomes "". */
export function oneLine(value: string | null | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

function logFailure(call: JsonCall, status: number | WebToolsErrorCode, providerCode: string | undefined, requestId: string | undefined): void {
  console.error(JSON.stringify({ level: "error", source: call.provider, op: call.op, status, providerCode, requestId }));
}
