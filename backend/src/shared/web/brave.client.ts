import { z } from "zod";
import { callJson, parseReply, SEARCH_LIMIT, toHit } from "./web-http";
import { type WebFailure, type WebHit, type WebPage, type WebTools } from "./web-tools";

const SEARCH_URL = "https://api.search.brave.com/res/v1/web/search";

const searchBody = z.object({
  web: z
    .object({
      results: z.array(z.object({ title: z.string().nullish(), url: z.string(), description: z.string().nullish() })).default([]),
    })
    .nullish(),
});

export type BraveOptions = { apiKey: string };

/** Brave Search API. Search only: page reading is not offered. The key only goes in the X-Subscription-Token header. */
export class BraveWebTools implements WebTools {
  readonly enabled = true;
  readonly canRead = false;
  private readonly apiKey: string;

  constructor({ apiKey }: BraveOptions) {
    this.apiKey = apiKey;
  }

  async search(query: string, signal?: AbortSignal): Promise<WebHit[]> {
    const url = new URL(SEARCH_URL);
    url.searchParams.set("q", query);
    url.searchParams.set("count", String(SEARCH_LIMIT));
    const reply = parseReply(
      searchBody,
      await callJson({
        provider: "brave",
        op: "search",
        method: "GET",
        url,
        headers: { "X-Subscription-Token": this.apiKey, Accept: "application/json" },
        signal,
      }),
    );
    return (reply.web?.results ?? [])
      .map((r) => toHit(r.url, r.title, (r.description ?? "").replace(/<[^>]*>/g, "")))
      .filter((hit): hit is WebHit => hit !== null)
      .slice(0, SEARCH_LIMIT);
  }

  async fetchPages(): Promise<{ pages: WebPage[]; failed: WebFailure[] }> {
    return { pages: [], failed: [] };
  }
}
