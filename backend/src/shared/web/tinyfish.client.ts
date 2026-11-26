import { z } from "zod";
import { callJson, oneLine, parseReply, SEARCH_LIMIT, toHit } from "./web-http";
import { type WebFailure, type WebHit, type WebPage, type WebTools } from "./web-tools";

const SEARCH_URL = "https://api.search.tinyfish.ai";
const FETCH_URL = "https://api.fetch.tinyfish.ai";
/** The fetch API takes at most this many URLs per request. */
const FETCH_BATCH = 10;

export type TinyFishOptions = { apiKey: string };

const searchBody = z.object({
  results: z
    .array(
      z.object({
        url: z.string(),
        title: z.string().nullish(),
        snippet: z.string().nullish(),
        site_name: z.string().nullish(),
      }),
    )
    .default([]),
});

const fetchBody = z.object({
  results: z
    .array(z.object({ url: z.string(), title: z.string().nullish(), text: z.string().nullish() }))
    .default([]),
  errors: z.array(z.object({ url: z.string(), error: z.string().nullish() })).default([]),
});

/** Short reasons for per-page failures. Unknown codes fall back to a generic phrase. */
const readReasons: Record<string, string> = {
  bot_blocked: "the site blocked automated reading",
  login_required: "login required",
  timeout: "the page timed out",
  page_not_found: "page not found",
  content_too_large: "the page is too large",
  empty_content: "no readable text",
};

/** TinyFish Search and Fetch APIs. The API key only ever goes in the X-API-Key header. */
export class TinyFishWebTools implements WebTools {
  readonly enabled = true;
  readonly canRead = true;
  private readonly apiKey: string;

  constructor({ apiKey }: TinyFishOptions) {
    this.apiKey = apiKey;
  }

  async search(query: string, signal?: AbortSignal): Promise<WebHit[]> {
    const url = new URL(`${SEARCH_URL}/`);
    url.searchParams.set("query", query);
    const reply = parseReply(searchBody, await callJson({ provider: "tinyfish", op: "search", method: "GET", url, headers: this.headers(), signal }));
    return reply.results
      .map((r) => toHit(r.url, r.title, r.snippet, r.site_name ?? undefined))
      .filter((hit): hit is WebHit => hit !== null)
      .slice(0, SEARCH_LIMIT);
  }

  async fetchPages(urls: string[], signal?: AbortSignal): Promise<{ pages: WebPage[]; failed: WebFailure[] }> {
    const pages: WebPage[] = [];
    const failed: WebFailure[] = [];
    for (let i = 0; i < urls.length; i += FETCH_BATCH) {
      const batch = urls.slice(i, i + FETCH_BATCH);
      const reply = parseReply(
        fetchBody,
        await callJson({
          provider: "tinyfish",
          op: "fetch",
          method: "POST",
          url: FETCH_URL,
          headers: this.headers(),
          body: { urls: batch, format: "markdown" },
          signal,
        }),
      );
      for (const r of reply.results) {
        const text = r.text?.trim() ?? "";
        if (text === "") {
          failed.push({ url: r.url, reason: readReasons.empty_content! });
          continue;
        }
        pages.push({ url: r.url, title: oneLine(r.title) || r.url, text });
      }
      for (const e of reply.errors) {
        failed.push({ url: e.url, reason: readReasons[e.error ?? ""] ?? "could not be read" });
      }
    }
    return { pages, failed };
  }

  private headers(): Record<string, string> {
    return { "X-API-Key": this.apiKey };
  }
}
