import type { Cradle } from "@/container/cradle";
import { unfetchedHits } from "@/modules/teaching/teaching.context";
import { collectJson } from "@/shared/llm/json";
import { normalizeUrl, pickPages, readPages, searchWeb } from "@/shared/web/research";
import { WebToolsError, type WebHit, type WebPage } from "@/shared/web/web-tools";
import { buildFactcheckPrompt, type CheckCardInput, type MaterialSource } from "./flashcards.generate-prompt";
import { llmChecksJson, llmChecksSchema, type Citation, type FactCheck } from "./flashcards.dto";
import { pluginFor } from "./types/registry";
import type { FlashcardType } from "./types/plugin";

const PAGES_TO_READ = 2;
const MAX_CITATIONS = 3;
const MAX_NOTE = 600;

export type CheckMaterial = { kpTitle: string; path: string[]; sources: MaterialSource[] };

/** What the web gave the check: pages actually read, search hits, and notices for anything that was skipped. */
export type Research = { pages: WebPage[]; hits: WebHit[]; notices: string[] };

export type RawCheck = { index: number; verdict: string; note?: string | null; suggestion?: unknown; citations?: string[] | null };

const DEFAULT_NOTE: Record<FactCheck["verdict"], string> = {
  ok: "Matches your material.",
  issue: "This card may be wrong.",
  unsure: "Could not verify this card.",
};

function unsureCheck(): FactCheck {
  return { verdict: "unsure", note: DEFAULT_NOTE.unsure, suggestion: null, citations: [] };
}

/** A suggestion is kept only when it has the card's type and passes that type's schema. */
function suggestionFor(value: unknown, type: FlashcardType): FactCheck["suggestion"] {
  if (!value || typeof value !== "object") return null;
  const s = value as { type?: unknown; content?: unknown };
  if (s.type !== type) return null;
  const parsed = pluginFor(type).schema.safeParse(s.content);
  return parsed.success ? { type, content: parsed.data } : null;
}

/** Citations are the pages that were actually read, titled from the page, at most three. */
function citationsFor(urls: string[] | null | undefined, pages: WebPage[]): Citation[] {
  const out: Citation[] = [];
  for (const url of urls ?? []) {
    const page = pages.find((p) => normalizeUrl(p.url) === normalizeUrl(url));
    if (!page || out.some((c) => c.url === page.url)) continue;
    out.push({ title: page.title, url: page.url });
    if (out.length === MAX_CITATIONS) break;
  }
  return out;
}

/**
 * Maps the model's checks onto the cards, one per card in order. A card with no entry is "unsure";
 * a verdict other than ok or issue is "unsure".
 */
export function mapChecks(raw: RawCheck[], cards: CheckCardInput[], pages: WebPage[]): FactCheck[] {
  return cards.map((card, i) => {
    const hit = raw.find((r) => r.index === i);
    if (!hit) return unsureCheck();
    const verdict: FactCheck["verdict"] = hit.verdict === "ok" || hit.verdict === "issue" ? hit.verdict : "unsure";
    const note = (hit.note ?? "").trim().slice(0, MAX_NOTE) || DEFAULT_NOTE[verdict];
    return { verdict, note, suggestion: suggestionFor(hit.suggestion, card.type), citations: citationsFor(hit.citations, pages) };
  });
}

/** Shared by card generation and the single-card check. A failed check is reported as null, never thrown. */
export class FlashcardFactChecker {
  private readonly llm: Cradle["llmClient"];
  private readonly webTools: Cradle["webTools"];

  constructor({ llmClient, webTools }: Pick<Cradle, "llmClient" | "webTools">) {
    this.llm = llmClient;
    this.webTools = webTools;
  }

  /** Web search and page reads. A web failure becomes a notice and the check goes on without it. */
  async research(userId: string, query: string, signal?: AbortSignal): Promise<Research> {
    const web = await this.webTools.forUser(userId);
    const research: Research = { pages: [], hits: [], notices: [] };
    if (!web.enabled) return research;
    try {
      research.hits = await searchWeb(web, query, signal);
    } catch (err) {
      if (!(err instanceof WebToolsError)) throw err;
      research.notices.push(`Web search was skipped: ${err.message}`);
    }
    const urls = web.canRead ? pickPages(research.hits, { pages: PAGES_TO_READ }) : [];
    if (urls.length > 0) {
      const read = await readPages(web, urls, signal);
      research.pages = read.pages;
      if (read.failed.length > 0) research.notices.push(`Could not read ${read.failed.length} web pages`);
    }
    return research;
  }

  /** One batched call for all cards. Returns null when the check cannot be read. */
  async judge(userId: string, material: CheckMaterial, cards: CheckCardInput[], research: Research, signal?: AbortSignal): Promise<FactCheck[] | null> {
    const { system, user } = buildFactcheckPrompt({
      kpTitle: material.kpTitle,
      path: material.path,
      sources: material.sources,
      pages: research.pages,
      hits: unfetchedHits(research.hits, research.pages),
      cards,
    });
    try {
      const reply = await collectJson(
        this.llm,
        { userId, system, messages: [{ role: "user", content: user }], json: { kind: "factcheck", schema: llmChecksJson }, signal },
        llmChecksSchema,
      );
      return mapChecks(reply.checks, cards, research.pages);
    } catch {
      return null;
    }
  }
}
