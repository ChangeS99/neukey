import { z } from "zod";
import { callJson, oneLine, parseReply, readEach, SEARCH_LIMIT, toHit } from "./web-http";
import { type WebFailure, type WebHit, type WebPage, type WebTools } from "./web-tools";

const BASE_URL = "https://api.firecrawl.dev/v2";
/** Firecrawl reads one URL per call. */
const STATUS_CODES = { 408: "timeout" } as const;

const searchBody = z.object({
  data: z
    .object({
      web: z.array(z.object({ url: z.string(), title: z.string().nullish(), description: z.string().nullish() })).default([]),
    })
    .nullish(),
});

const scrapeBody = z.object({
  data: z
    .object({
      markdown: z.string().nullish(),
      metadata: z.object({ title: z.string().nullish() }).nullish(),
    })
    .nullish(),
});

export type FirecrawlOptions = { apiKey: string };

/** Firecrawl Search and Scrape APIs. The key only goes in the Authorization header. */
export class FirecrawlWebTools implements WebTools {
  readonly enabled = true;
  readonly canRead = true;
  private readonly apiKey: string;

  constructor({ apiKey }: FirecrawlOptions) {
    this.apiKey = apiKey;
  }

  async search(query: string, signal?: AbortSignal): Promise<WebHit[]> {
    const reply = parseReply(
      searchBody,
      await callJson({
        provider: "firecrawl",
        op: "search",
        method: "POST",
        url: `${BASE_URL}/search`,
        headers: this.headers(),
        body: { query, limit: SEARCH_LIMIT },
        signal,
        statusCodes: STATUS_CODES,
      }),
    );
    return (reply.data?.web ?? [])
      .map((r) => toHit(r.url, r.title, r.description))
      .filter((hit): hit is WebHit => hit !== null)
      .slice(0, SEARCH_LIMIT);
  }

  async fetchPages(urls: string[], signal?: AbortSignal): Promise<{ pages: WebPage[]; failed: WebFailure[] }> {
    return readEach(urls, (url) => this.scrape(url, signal));
  }

  private async scrape(url: string, signal?: AbortSignal): Promise<WebPage> {
    const reply = parseReply(
      scrapeBody,
      await callJson({
        provider: "firecrawl",
        op: "fetch",
        method: "POST",
        url: `${BASE_URL}/scrape`,
        headers: this.headers(),
        body: { url, formats: ["markdown"], onlyMainContent: true },
        signal,
        statusCodes: STATUS_CODES,
      }),
    );
    const text = reply.data?.markdown?.trim() ?? "";
    return { url, title: oneLine(reply.data?.metadata?.title) || url, text };
  }

  private headers(): Record<string, string> {
    return { Authorization: `Bearer ${this.apiKey}` };
  }
}
