import { z } from "zod";
import { callJson, oneLine, parseReply, readEach, SEARCH_LIMIT, toHit } from "./web-http";
import { type WebFailure, type WebHit, type WebPage, type WebTools } from "./web-tools";

const SEARCH_URL = "https://s.jina.ai";
const READER_URL = "https://r.jina.ai";

/** Jina's JSON replies. Fields are optional so a partial reply still yields what it can. */
const searchBody = z.object({
  data: z
    .array(z.object({ title: z.string().nullish(), url: z.string(), description: z.string().nullish() }))
    .nullish(),
});

const readBody = z.object({
  data: z
    .object({
      title: z.string().nullish(),
      url: z.string().nullish(),
      content: z.string().nullish(),
    })
    .nullish(),
});

export type JinaOptions = { apiKey: string };

/** Jina Search and Reader APIs. The key only goes in the Authorization header. */
export class JinaWebTools implements WebTools {
  readonly enabled = true;
  readonly canRead = true;
  private readonly apiKey: string;

  constructor({ apiKey }: JinaOptions) {
    this.apiKey = apiKey;
  }

  async search(query: string, signal?: AbortSignal): Promise<WebHit[]> {
    const reply = parseReply(
      searchBody,
      await callJson({
        provider: "jina",
        op: "search",
        method: "GET",
        url: `${SEARCH_URL}/${encodeURIComponent(query)}`,
        headers: this.headers(),
        signal,
      }),
    );
    return (reply.data ?? [])
      .map((r) => toHit(r.url, r.title, r.description))
      .filter((hit): hit is WebHit => hit !== null)
      .slice(0, SEARCH_LIMIT);
  }

  async fetchPages(urls: string[], signal?: AbortSignal): Promise<{ pages: WebPage[]; failed: WebFailure[] }> {
    return readEach(urls, (url) => this.read(url, signal));
  }

  private async read(url: string, signal?: AbortSignal): Promise<WebPage> {
    const reply = parseReply(
      readBody,
      await callJson({
        provider: "jina",
        op: "fetch",
        method: "GET",
        url: `${READER_URL}/${url}`,
        headers: this.headers(),
        signal,
      }),
    );
    const data = reply.data;
    const pageUrl = data?.url || url;
    return { url: pageUrl, title: oneLine(data?.title) || pageUrl, text: data?.content?.trim() ?? "" };
  }

  private headers(): Record<string, string> {
    return { Authorization: `Bearer ${this.apiKey}`, Accept: "application/json" };
  }
}
