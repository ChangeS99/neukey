import { api } from "./client";
import { unwrap } from "./envelope";

export type WebProviderKind = "tavily" | "exa" | "firecrawl" | "jina" | "tinyfish" | "brave" | "serper";

/** The key itself is never returned; `keyHint` is the last few characters of it. */
export type WebProvider = {
  kind: WebProviderKind;
  keyHint: string;
  /** False when the provider only returns search snippets, so saved links are not read. */
  canRead: boolean;
  createdAt: string;
  updatedAt: string;
};

export type SetWebProviderInput = { kind: WebProviderKind; apiKey: string };

export const webSearchApi = {
  get: () => unwrap<{ provider: WebProvider | null }>(api.get("ai/web-search")).then((r) => r.provider),
  /** Replaces any existing provider. Rejects with `web_provider_rejected` when the key is not accepted. */
  set: (input: SetWebProviderInput) =>
    unwrap<{ provider: WebProvider }>(api.put("ai/web-search", { json: input })).then((r) => r.provider),
  remove: () => api.delete("ai/web-search"),
};
