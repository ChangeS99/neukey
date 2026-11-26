/** A web search result as teaching sessions use it. */
export type WebHit = { title: string; url: string; snippet: string; siteName?: string };

/** A page whose readable text was extracted. `url` is the address that was asked for. */
export type WebPage = { url: string; title: string; text: string };

/** A page that could not be read. `reason` is a short plain phrase, never provider text. */
export type WebFailure = { url: string; reason: string };

export type WebToolsErrorCode =
  | "not_configured"
  | "auth"
  | "credits"
  | "rate_limited"
  | "busy"
  | "timeout"
  | "network"
  | "unknown";

/** Short, user-safe texts. Provider messages and keys never reach the browser. */
export const webToolsErrorMessage: Record<WebToolsErrorCode, string> = {
  not_configured: "web tools are not set up on this server",
  auth: "the service key was rejected",
  credits: "the service account is out of credits",
  rate_limited: "the service rate limit was reached, try again in a moment",
  busy: "the service is busy, try again in a moment",
  timeout: "the service took too long to answer",
  network: "could not reach the service",
  unknown: "the service failed",
};

/** A whole web-tool call failed. Per-page failures are reported in `failed`, not thrown. */
export class WebToolsError extends Error {
  constructor(
    public code: WebToolsErrorCode,
    public status?: number,
  ) {
    super(webToolsErrorMessage[code]);
    this.name = "WebToolsError";
  }
}

/** Web search and page reading for teaching sessions. Implementations never expose their keys or provider text. */
export interface WebTools {
  /** False when no provider is configured. Calls then throw `WebToolsError("not_configured")`. */
  readonly enabled: boolean;
  /** False when the provider can only search: `fetchPages` then returns no pages. */
  readonly canRead: boolean;
  search(query: string, signal?: AbortSignal): Promise<WebHit[]>;
  fetchPages(urls: string[], signal?: AbortSignal): Promise<{ pages: WebPage[]; failed: WebFailure[] }>;
}

/** Used when no API key is configured: the feature is off and every call says so. */
export class NoWebTools implements WebTools {
  readonly enabled = false;
  readonly canRead = false;

  async search(): Promise<WebHit[]> {
    throw new WebToolsError("not_configured");
  }

  async fetchPages(): Promise<{ pages: WebPage[]; failed: WebFailure[] }> {
    throw new WebToolsError("not_configured");
  }
}
