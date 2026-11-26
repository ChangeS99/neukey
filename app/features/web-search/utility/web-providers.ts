import type { WebProviderKind } from "@/lib/api";

export type WebProviderInfo = {
  value: WebProviderKind;
  label: string;
  /** One line, shown under the name in the provider list. */
  description: string;
  /** Where to get a key. */
  docsUrl: string;
  /** Whether the provider can fetch a page's full text, not just search snippets. */
  canRead: boolean;
};

export const WEB_PROVIDERS: readonly WebProviderInfo[] = [
  {
    value: "tavily",
    label: "Tavily",
    description: "Search built for AI, reads pages",
    docsUrl: "https://docs.tavily.com",
    canRead: true,
  },
  {
    value: "exa",
    label: "Exa",
    description: "Neural search, reads pages",
    docsUrl: "https://docs.exa.ai",
    canRead: true,
  },
  {
    value: "firecrawl",
    label: "Firecrawl",
    description: "Search and full page content",
    docsUrl: "https://docs.firecrawl.dev",
    canRead: true,
  },
  {
    value: "jina",
    label: "Jina",
    description: "Reader and search, reads pages",
    docsUrl: "https://jina.ai/reader",
    canRead: true,
  },
  {
    value: "tinyfish",
    label: "TinyFish",
    description: "Web agents that read pages",
    docsUrl: "https://tinyfish.ai",
    canRead: true,
  },
  {
    value: "brave",
    label: "Brave Search",
    description: "Independent search index, snippets only",
    docsUrl: "https://api-dashboard.search.brave.com/app/documentation",
    canRead: false,
  },
  {
    value: "serper",
    label: "Serper",
    description: "Google results via API, snippets only",
    docsUrl: "https://serper.dev",
    canRead: false,
  },
];

export function webProviderInfo(kind: WebProviderKind): WebProviderInfo | undefined {
  return WEB_PROVIDERS.find((p) => p.value === kind);
}
