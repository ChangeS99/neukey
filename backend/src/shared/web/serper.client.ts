import { z } from "zod";
import { callJson, parseReply, SEARCH_LIMIT, toHit } from "./web-http";
import { type WebFailure, type WebHit, type WebPage, type WebTools } from "./web-tools";

const SEARCH_URL = "https://google.serper.dev/search";

const searchBody = z.object({
  organic: z.array(z.object({ title: z.string().nullish(), link: z.string(), snippet: z.string().nullish() })).default([]),
});

export type SerperOptions = { apiKey: string };

/** Serper (Google results) API. Search only: page reading is not offered. The key only goes in the X-API-KEY header. */
export class SerperWebTools implements WebTools {
  readonly enabled = true;
  readonly canRead = false;
  private readonly apiKey: string;

  constructor({ apiKey }: SerperOptions) {
    this.apiKey = apiKey;
  }

  async search(query: string, signal?: AbortSignal): Promise<WebHit[]> {
    const reply = parseReply(
      searchBody,
      await callJson({
        provider: "serper",
        op: "search",
        method: "POST",
        url: SEARCH_URL,
        headers: { "X-API-KEY": this.apiKey },
        body: { q: query, num: SEARCH_LIMIT },
        signal,
      }),
    );
    return reply.organic
      .map((r) => toHit(r.link, r.title, r.snippet))
      .filter((hit): hit is WebHit => hit !== null)
      .slice(0, SEARCH_LIMIT);
  }

  async fetchPages(): Promise<{ pages: WebPage[]; failed: WebFailure[] }> {
    return { pages: [], failed: [] };
  }
}
