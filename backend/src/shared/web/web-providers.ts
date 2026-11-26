import { BraveWebTools } from "./brave.client";
import { ExaWebTools } from "./exa.client";
import { FirecrawlWebTools } from "./firecrawl.client";
import { JinaWebTools } from "./jina.client";
import { SerperWebTools } from "./serper.client";
import { TavilyWebTools } from "./tavily.client";
import { TinyFishWebTools } from "./tinyfish.client";
import type { WebTools } from "./web-tools";

export const WEB_PROVIDER_KINDS = ["tavily", "exa", "firecrawl", "jina", "tinyfish", "brave", "serper"] as const;

export type WebProviderKind = (typeof WEB_PROVIDER_KINDS)[number];

/** Whether a provider can fetch page text. Brave and Serper only search, so saved links are not read for them. */
export const WEB_PROVIDER_CAN_READ: Record<WebProviderKind, boolean> = {
  tavily: true,
  exa: true,
  firecrawl: true,
  jina: true,
  tinyfish: true,
  brave: false,
  serper: false,
};

/** The client for a provider kind, built with the user's own key. */
export function createWebTools(kind: WebProviderKind, apiKey: string): WebTools {
  switch (kind) {
    case "tavily":
      return new TavilyWebTools({ apiKey });
    case "exa":
      return new ExaWebTools({ apiKey });
    case "firecrawl":
      return new FirecrawlWebTools({ apiKey });
    case "jina":
      return new JinaWebTools({ apiKey });
    case "tinyfish":
      return new TinyFishWebTools({ apiKey });
    case "brave":
      return new BraveWebTools({ apiKey });
    case "serper":
      return new SerperWebTools({ apiKey });
  }
}
