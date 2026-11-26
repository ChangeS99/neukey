import { z } from "zod";
import { callJson, oneLine, parseReply, SEARCH_LIMIT, toHit } from "./web-http";
import { type WebFailure, type WebHit, type WebPage, type WebTools } from "./web-tools";

const SEARCH_URL = "https://api.exa.ai/search";
const CONTENTS_URL = "https://api.exa.ai/contents";
/** The contents API takes at most this many URLs per request. */
const CONTENTS_BATCH = 100;

const searchBody = z.object({
  results: z
    .array(z.object({ title: z.string().nullish(), url: z.string(), highlights: z.array(z.string()).nullish() }))
    .default([]),
});

const contentsBody = z.object({
  results: z.array(z.object({ url: z.string(), title: z.string().nullish(), text: z.string().nullish() })).default([]),
  statuses: z
    .array(z.object({ id: z.string(), status: z.string(), error: z.object({ tag: z.string().nullish() }).nullish() }))
    .default([]),
});

export type ExaOptions = { apiKey: string };

/** Exa Search and Contents APIs. The key only goes in the x-api-key header. */
export class ExaWebTools implements WebTools {
  readonly enabled = true;
  readonly canRead = true;
  private readonly apiKey: string;

  constructor({ apiKey }: ExaOptions) {
    this.apiKey = apiKey;
  }

  async search(query: string, signal?: AbortSignal): Promise<WebHit[]> {
    const reply = parseReply(
      searchBody,
      await callJson({
        provider: "exa",
        op: "search",
        method: "POST",
        url: SEARCH_URL,
        headers: this.headers(),
        body: { query, numResults: SEARCH_LIMIT, type: "auto", contents: { highlights: true } },
        signal,
      }),
    );
    return reply.results
      .map((r) => toHit(r.url, r.title, (r.highlights ?? []).join(" ")))
      .filter((hit): hit is WebHit => hit !== null)
      .slice(0, SEARCH_LIMIT);
  }

  async fetchPages(urls: string[], signal?: AbortSignal): Promise<{ pages: WebPage[]; failed: WebFailure[] }> {
    const pages: WebPage[] = [];
    const failed: WebFailure[] = [];
    for (let i = 0; i < urls.length; i += CONTENTS_BATCH) {
      const batch = urls.slice(i, i + CONTENTS_BATCH);
      const reply = parseReply(
        contentsBody,
        await callJson({
          provider: "exa",
          op: "fetch",
          method: "POST",
          url: CONTENTS_URL,
          headers: this.headers(),
          body: { urls: batch, text: true },
          signal,
        }),
      );
      for (const r of reply.results) {
        const text = r.text?.trim() ?? "";
        if (text === "") {
          failed.push({ url: r.url, reason: "no readable text" });
          continue;
        }
        pages.push({ url: r.url, title: oneLine(r.title) || r.url, text });
      }
      for (const s of reply.statuses) {
        if (s.status === "error") failed.push({ url: s.id, reason: s.error?.tag?.includes("NOT_FOUND") ? "page not found" : "could not be read" });
      }
    }
    return { pages, failed };
  }

  private headers(): Record<string, string> {
    return { "x-api-key": this.apiKey };
  }
}
