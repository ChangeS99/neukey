import { z } from "zod";
import { callJson, hostOf, parseReply, SEARCH_LIMIT, toHit } from "./web-http";
import { type WebFailure, type WebHit, type WebPage, type WebTools } from "./web-tools";

const SEARCH_URL = "https://api.tavily.com/search";
const EXTRACT_URL = "https://api.tavily.com/extract";
/** The extract API takes at most this many URLs per request. */
const EXTRACT_BATCH = 20;
/** Tavily reports these statuses when the account is out of credits. */
const CREDIT_STATUSES = { 432: "credits", 433: "credits" } as const;

const searchBody = z.object({
  results: z.array(z.object({ title: z.string().nullish(), url: z.string(), content: z.string().nullish() })).default([]),
});

const extractBody = z.object({
  results: z.array(z.object({ url: z.string(), raw_content: z.string().nullish() })).default([]),
  failed_results: z.array(z.object({ url: z.string() })).default([]),
});

export type TavilyOptions = { apiKey: string };

/** Tavily Search and Extract APIs. The key only goes in the Authorization header. */
export class TavilyWebTools implements WebTools {
  readonly enabled = true;
  readonly canRead = true;
  private readonly apiKey: string;

  constructor({ apiKey }: TavilyOptions) {
    this.apiKey = apiKey;
  }

  async search(query: string, signal?: AbortSignal): Promise<WebHit[]> {
    const reply = parseReply(
      searchBody,
      await callJson({
        provider: "tavily",
        op: "search",
        method: "POST",
        url: SEARCH_URL,
        headers: this.headers(),
        body: { query, max_results: SEARCH_LIMIT, search_depth: "basic" },
        signal,
        statusCodes: CREDIT_STATUSES,
      }),
    );
    return reply.results
      .map((r) => toHit(r.url, r.title, r.content))
      .filter((hit): hit is WebHit => hit !== null)
      .slice(0, SEARCH_LIMIT);
  }

  async fetchPages(urls: string[], signal?: AbortSignal): Promise<{ pages: WebPage[]; failed: WebFailure[] }> {
    const pages: WebPage[] = [];
    const failed: WebFailure[] = [];
    for (let i = 0; i < urls.length; i += EXTRACT_BATCH) {
      const batch = urls.slice(i, i + EXTRACT_BATCH);
      const reply = parseReply(
        extractBody,
        await callJson({
          provider: "tavily",
          op: "fetch",
          method: "POST",
          url: EXTRACT_URL,
          headers: this.headers(),
          body: { urls: batch, format: "markdown" },
          signal,
          statusCodes: CREDIT_STATUSES,
        }),
      );
      for (const r of reply.results) {
        const text = r.raw_content?.trim() ?? "";
        if (text === "") {
          failed.push({ url: r.url, reason: "no readable text" });
          continue;
        }
        pages.push({ url: r.url, title: hostOf(r.url), text });
      }
      for (const f of reply.failed_results) {
        failed.push({ url: f.url, reason: "could not be read" });
      }
    }
    return { pages, failed };
  }

  private headers(): Record<string, string> {
    return { Authorization: `Bearer ${this.apiKey}` };
  }
}
