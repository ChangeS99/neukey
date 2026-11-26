import type { WebFailure, WebHit, WebPage, WebTools } from "./web-tools";

/** Dev and test provider: canned search hits and page text, no network. */
export class MockWebTools implements WebTools {
  readonly enabled = true;
  readonly canRead = true;

  async search(query: string): Promise<WebHit[]> {
    return [
      { title: `Mock guide to ${query}`, url: "https://example.com/mock-guide", snippet: "A short mock snippet about the topic." },
      { title: `Mock overview of ${query}`, url: "https://example.com/mock-overview", snippet: "Another mock snippet." },
      { title: "Mock video", url: "https://www.youtube.com/watch?v=mock", snippet: "Skipped when reading pages." },
    ];
  }

  async fetchPages(urls: string[]): Promise<{ pages: WebPage[]; failed: WebFailure[] }> {
    const pages = urls.map((url) => ({
      url,
      title: `Mock page ${url}`,
      text: "Mock page text. It explains the main ideas in a few plain sentences so the tutor has something to quote.",
    }));
    return { pages, failed: [] };
  }
}
