import { randomUUID } from "node:crypto";
import type { Cradle } from "@/container/cradle";
import { webQuery } from "@/modules/teaching/teaching.context";
import { pathTo } from "@/modules/key-points/key-points.service";
import { BadGatewayError, NotFoundError } from "@/shared/errors";
import { collectJsonSteps } from "@/shared/llm/json";
import { buildFlashcardsPrompt, type MaterialSource } from "./flashcards.generate-prompt";
import { llmFlashcardsJson, llmFlashcardsSchema, type Draft, type DraftSource, type ExplainEvent, type ExplainFlashcardBody, type FactCheck, type FlashcardsEvent, type GenerateFlashcardsBody } from "./flashcards.dto";
import { InvalidFlashcardContentError, NoMaterialError } from "./flashcards.errors";
import type { CheckMaterial, FlashcardFactChecker } from "./flashcards.factcheck";
import type { CheckCardInput, MaterialSource as Source } from "./flashcards.generate-prompt";
import { pluginFor } from "./types/registry";
import type { FlashcardType } from "./types/plugin";

const MAX_DRAFTS = 30;
const MAX_SUBPOINTS = 8;
const MAX_SUBPOINT_NOTES = 3;
const NOTE_CHARS = 1500;

type RawCard = { type: string; content: unknown; source?: string | null };

export type CleanDraft = { type: FlashcardType; content: unknown; source: DraftSource | null };

/** The text a card leads with: its front, or its cloze text. Null when it has neither. */
export function cardText(content: unknown): string | null {
  if (!content || typeof content !== "object") return null;
  const c = content as { front?: unknown; text?: unknown };
  if (typeof c.front === "string") return c.front;
  if (typeof c.text === "string") return c.text;
  return null;
}

/** Compact one-line summary of an existing card (type + prompt + answer) for generation awareness. */
export function summarizeExistingCard(type: FlashcardType, content: unknown): string | null {
  if (!content || typeof content !== "object") return null;
  const c = content as { front?: unknown; back?: unknown; text?: unknown; choices?: unknown; answerIndex?: unknown };
  if (type === "cloze" && typeof c.text === "string") return `[cloze] ${c.text}`;
  if (type === "multiple_choice" && typeof c.front === "string") {
    const answer =
      Array.isArray(c.choices) && typeof c.answerIndex === "number" && typeof c.choices[c.answerIndex] === "string"
        ? ` -> ${c.choices[c.answerIndex]}`
        : "";
    return `[multiple_choice] ${c.front}${answer}`;
  }
  if (typeof c.front === "string") {
    const back = typeof c.back === "string" && c.back.trim() ? ` -> ${c.back}` : "";
    return `[${type}] ${c.front}${back}`;
  }
  return null;
}

/** Lowercased text with collapsed whitespace, the key cards are de-duplicated by. */
export function dedupeKey(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * Keeps only cards the learner can use: requested types, content that passes the type's schema,
 * no duplicates within the batch or against `existing`. Source labels map through `sources`
 * (unknown labels become null). At most `count` cards are kept for an exact count, or 30 for "auto".
 */
export function cleanDrafts(
  raw: RawCard[],
  opts: { types: FlashcardType[]; existing: string[]; count: number | "auto"; sources: Map<string, DraftSource> },
): CleanDraft[] {
  const requested = new Set<string>(opts.types);
  const seen = new Set(opts.existing.map(dedupeKey));
  const cap = opts.count === "auto" ? MAX_DRAFTS : Math.min(MAX_DRAFTS, opts.count);
  const out: CleanDraft[] = [];
  for (const card of raw) {
    if (out.length >= cap) break;
    if (!requested.has(card.type)) continue;
    const type = card.type as FlashcardType;
    const parsed = pluginFor(type).schema.safeParse(card.content);
    if (!parsed.success) continue;
    const text = cardText(parsed.data);
    if (text === null) continue;
    const key = dedupeKey(text);
    if (key === "" || seen.has(key)) continue;
    seen.add(key);
    const source = card.source ? (opts.sources.get(card.source) ?? null) : null;
    out.push({ type, content: parsed.data, source });
  }
  return out;
}

/** The text a teaching record contributes to the material. */
export function recordText(r: { summary: string; misconceptions: string[]; gaps: string[] }): string {
  return [
    `Summary: ${r.summary}`,
    r.misconceptions.length > 0 ? `Misconceptions: ${r.misconceptions.join("; ")}` : "",
    r.gaps.length > 0 ? `Gaps: ${r.gaps.join("; ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/** Everything a generation needs once the request is validated. Web calls and the draft happen in `events`. */
export type GenerationPlan = {
  userId: string;
  kpTitle: string;
  path: string[];
  covers: { title: string; description: string }[];
  sources: MaterialSource[];
  refs: Map<string, DraftSource>;
  count: number | "auto";
  types: FlashcardType[];
  existing: string[];
  existingSummaries: string[];
  guidance?: string;
  query: string;
};

export type GenerationRun = {
  events: (signal: AbortSignal) => AsyncGenerator<FlashcardsEvent>;
};

/** Drafts flashcards from the key point's material. Nothing is saved; the learner accepts drafts through bulk. */
export class FlashcardGenerator {
  private readonly notes: Cradle["notesRepository"];
  private readonly teaching: Cradle["teachingRepository"];
  private readonly keyPoints: Cradle["keyPointsRepository"];
  private readonly flashcards: Cradle["flashcardsRepository"];
  private readonly llm: Cradle["llmClient"];
  private readonly checker: FlashcardFactChecker;

  constructor({
    notesRepository,
    teachingRepository,
    keyPointsRepository,
    flashcardsRepository,
    llmClient,
    flashcardFactChecker,
  }: Pick<Cradle, "notesRepository" | "teachingRepository" | "keyPointsRepository" | "flashcardsRepository" | "llmClient" | "flashcardFactChecker">) {
    this.notes = notesRepository;
    this.teaching = teachingRepository;
    this.keyPoints = keyPointsRepository;
    this.flashcards = flashcardsRepository;
    this.llm = llmClient;
    this.checker = flashcardFactChecker;
  }

  /** Gathers the material and existing cards. Throws before any stream opens. */
  async prepare(userId: string, kpId: string, dto: GenerateFlashcardsBody): Promise<GenerationRun> {
    const kp = await this.keyPoints.findForUser(userId, kpId);
    if (!kp) throw new NotFoundError("Key point");
    const all = await this.keyPoints.listBySubject(kp.subjectId);
    const path = pathTo(all, kpId);

    const sources: MaterialSource[] = [];
    const refs = new Map<string, DraftSource>();
    const counts = { N: 0, R: 0, S: 0, T: 0 };
    const add = (prefix: "N" | "R" | "S" | "T", source: DraftSource, text: string) => {
      const label = `${prefix}${++counts[prefix]}`;
      sources.push({ label, ...source, text });
      refs.set(label, source);
    };

    if (dto.selection) {
      add("N", { kind: "note", id: kpId, title: "Selected text" }, dto.selection);
    } else {
      if (dto.sources.notes) {
        const picked = dto.noteIds ? new Set(dto.noteIds) : null;
        for (const note of await this.notes.listByKp(userId, kpId)) {
          if (picked && !picked.has(note.id)) continue;
          add("N", { kind: "note", id: note.id, title: note.title }, note.contentText);
        }
      }
      if (dto.sources.records) {
        const [latest] = await this.teaching.listRecords(userId, kpId);
        if (latest) add("R", { kind: "record", id: latest.id, title: "Teaching record" }, recordText(latest));
      }
      if (dto.sources.subPoints) {
        const children = all.filter((k) => k.parentId === kpId).slice(0, MAX_SUBPOINTS);
        for (const child of children) {
          const notes = (await this.notes.listByKp(userId, child.id)).slice(0, MAX_SUBPOINT_NOTES);
          for (const note of notes) add("S", { kind: "subpoint", id: child.id, title: child.title }, note.contentText);
        }
      }
    }
    if (dto.text) add("T", { kind: "text", id: kpId, title: "Pasted text" }, dto.text);
    // With no material, a direction (guidance) alone is enough to generate from the model's knowledge.
    if (sources.length === 0 && !dto.guidance) throw new NoMaterialError();

    const existingRows = await this.flashcards.listFlashcardsByKp(userId, kpId);
    const existing = existingRows.map((f) => cardText(f.content)).filter((t): t is string => t !== null);
    const existingSummaries = existingRows
      .map((f) => summarizeExistingCard(f.type, f.content))
      .filter((t): t is string => t !== null);

    const plan: GenerationPlan = {
      userId,
      kpTitle: kp.title,
      path,
      covers: kp.covers,
      sources,
      refs,
      count: dto.count,
      types: dto.types,
      existing,
      existingSummaries,
      guidance: dto.guidance || undefined,
      query: webQuery({ title: kp.title, path }),
    };
    return { events: (signal) => this.draft(plan, signal) };
  }

  /** Fact check for one card in the editor. Uses notes and the latest record, not sub-points. Throws when the check fails. */
  async checkCard(
    userId: string,
    kpId: string,
    card: CheckCardInput,
    signal?: AbortSignal,
  ): Promise<{ check: FactCheck; usedWeb: boolean }> {
    const parsed = pluginFor(card.type).schema.safeParse(card.content);
    if (!parsed.success) {
      throw new InvalidFlashcardContentError(parsed.error.issues[0]?.message ?? "Invalid card content", parsed.error.issues);
    }
    const kp = await this.keyPoints.findForUser(userId, kpId);
    if (!kp) throw new NotFoundError("Key point");
    const path = pathTo(await this.keyPoints.listBySubject(kp.subjectId), kpId);

    const sources: Source[] = [];
    for (const [i, note] of (await this.notes.listByKp(userId, kpId)).entries()) {
      sources.push({ label: `N${i + 1}`, kind: "note", id: note.id, title: note.title, text: note.contentText });
    }
    const [latest] = await this.teaching.listRecords(userId, kpId);
    if (latest) sources.push({ label: "R1", kind: "record", id: latest.id, title: "Teaching record", text: recordText(latest) });

    const research = await this.checker.research(userId, webQuery({ title: kp.title, path }), signal);
    const checks = await this.checker.judge(
      userId,
      { kpTitle: kp.title, path, sources },
      [{ type: card.type, content: parsed.data }],
      research,
      signal,
    );
    if (!checks) throw new BadGatewayError("Couldn't check facts. Try again.");
    const check = checks[0];
    if (!check) throw new BadGatewayError("Couldn't check facts. Try again.");
    return { check, usedWeb: research.pages.length > 0 };
  }

  /** Status, notices, then one `result` and `done`. Failed fact checks become a notice; failed drafts throw. */
  private async *draft(plan: GenerationPlan, signal: AbortSignal): AsyncGenerator<FlashcardsEvent> {
    yield { type: "status", text: plan.sources.length > 0 ? "Reading your material…" : "Thinking about the key point…" };
    yield { type: "status", text: "Writing cards…" };
    const { system, user } = buildFlashcardsPrompt({
      kpTitle: plan.kpTitle,
      path: plan.path,
      covers: plan.covers,
      sources: plan.sources,
      count: plan.count,
      types: plan.types,
      existing: plan.existing,
      existingSummaries: plan.existingSummaries,
      guidance: plan.guidance,
    });
    const steps = collectJsonSteps(
      this.llm,
      { userId: plan.userId, system, messages: [{ role: "user", content: user }], maxTokens: 8000, json: { kind: "flashcards", schema: llmFlashcardsJson }, signal },
      llmFlashcardsSchema,
    );
    let reply: { cards: RawCard[] } | undefined;
    while (!reply) {
      const step = await steps.next();
      if (step.done) reply = step.value;
      else yield { type: "status", text: "Trying again…" };
    }

    const cleaned = cleanDrafts(reply.cards, { types: plan.types, existing: plan.existing, count: plan.count, sources: plan.refs });
    if (cleaned.length === 0) throw new BadGatewayError("The AI didn't return any usable cards. Try again.");
    if (typeof plan.count === "number" && cleaned.length < plan.count) {
      yield { type: "notice", text: `Made ${cleaned.length} of ${plan.count} cards; the material didn't support more.` };
    }

    yield { type: "status", text: "Checking facts…" };
    const research = await this.checker.research(plan.userId, plan.query, signal);
    for (const notice of research.notices) yield { type: "notice", text: notice };
    const material: CheckMaterial = { kpTitle: plan.kpTitle, path: plan.path, sources: plan.sources };
    const checks = await this.checker.judge(
      plan.userId,
      material,
      cleaned.map((d) => ({ type: d.type, content: d.content })),
      research,
      signal,
    );
    if (!checks) yield { type: "notice", text: "Couldn't check facts; review the cards yourself." };

    const drafts: Draft[] = cleaned.map((d, i) => ({
      id: randomUUID(),
      type: d.type,
      content: d.content,
      source: d.source,
      check: checks?.[i] ?? null,
    }));
    yield { type: "result", drafts };
    yield { type: "done" };
  }

  /** Stateless per-card explanation stream for the review sidebar. */
  async prepareExplain(
    userId: string,
    flashcardId: string,
    body: ExplainFlashcardBody,
  ): Promise<{ events: (signal: AbortSignal) => AsyncGenerator<ExplainEvent> }> {
    const row = await this.flashcards.findFlashcard(userId, flashcardId);
    if (!row) throw new NotFoundError("Flashcard");
    const kp = await this.keyPoints.findForUser(userId, row.kpId);
    const notes = kp ? await this.notes.listByKp(userId, kp.id) : [];
    const summary = summarizeExistingCard(row.type, row.content) ?? JSON.stringify(row.content);
    const system = [
      "You are a concise, helpful study tutor explaining a flashcard to a learner.",
      "Explain why the answer is right, clarify common misconceptions, and connect it to the key point.",
      "Keep explanations clear and formatted in Markdown (bold, lists, inline code, or math where helpful).",
      "",
      `Key point: ${kp?.title ?? "Unknown"}`,
      kp?.description ? `Description: ${kp.description}` : "",
      `Flashcard (${row.type}): ${summary}`,
      row.notes ? `Existing card note:\n${row.notes}` : "",
      notes.length > 0 ? `Key point notes:\n${notes.slice(0, 3).map((n) => n.contentText.slice(0, 800)).join("\n---\n")}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const messages =
      body.messages.length > 0
        ? body.messages
        : [{ role: "user" as const, content: "Explain this flashcard clearly and concisely." }];

    const llm = this.llm;
    return {
      events: async function* (signal: AbortSignal): AsyncGenerator<ExplainEvent> {
        for await (const text of llm.stream({ userId, system, messages, signal })) {
          if (signal.aborted) break;
          yield { type: "delta", text };
        }
        yield { type: "done" };
      },
    };
  }
}
