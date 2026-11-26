import { WebToolsError, type WebFailure, type WebHit, type WebPage, type WebTools } from "./web-tools";

const VIDEO_HOSTS = ["youtube.com", "youtu.be", "vimeo.com", "dailymotion.com", "twitch.tv", "tiktok.com"];

/** Video pages are not read: their text is not useful to the tutor. */
export function isVideoUrl(url: string): boolean {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return false;
  }
  return VIDEO_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}

/** Comparison key for URLs: trimmed, lowercase host, no trailing slash. */
export function normalizeUrl(url: string): string {
  const trimmed = url.trim();
  try {
    const parsed = new URL(trimmed);
    return parsed.toString().replace(/\/+$/, "");
  } catch {
    return trimmed.replace(/\/+$/, "");
  }
}

/** Search results for a query. Throws `WebToolsError` when the service fails. */
export function searchWeb(web: WebTools, query: string, signal?: AbortSignal): Promise<WebHit[]> {
  return web.search(query, signal);
}

/**
 * The first `pages` result URLs that are not videos and not in `skip`, in result order.
 * Duplicates (after normalising) are dropped.
 */
export function pickPages(hits: WebHit[], opts: { pages: number; skip?: string[] }): string[] {
  const skipped = new Set((opts.skip ?? []).map(normalizeUrl));
  const picked: string[] = [];
  const seen = new Set<string>();
  for (const hit of hits) {
    if (picked.length >= opts.pages) break;
    const key = normalizeUrl(hit.url);
    if (isVideoUrl(hit.url) || skipped.has(key) || seen.has(key)) continue;
    seen.add(key);
    picked.push(hit.url);
  }
  return picked;
}

/**
 * Reads the given URLs. A whole-call failure becomes a failure per URL, so callers never
 * lose the search results; anything else is rethrown.
 */
export async function readPages(
  web: WebTools,
  urls: string[],
  signal?: AbortSignal,
): Promise<{ pages: WebPage[]; failed: WebFailure[] }> {
  if (urls.length === 0) return { pages: [], failed: [] };
  try {
    return await web.fetchPages(urls, signal);
  } catch (err) {
    if (!(err instanceof WebToolsError)) throw err;
    return { pages: [], failed: urls.map((url) => ({ url, reason: err.message })) };
  }
}
