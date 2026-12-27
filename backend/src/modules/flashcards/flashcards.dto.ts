import { z } from "zod";
import { jsonSchema, type JsonSchemaSpec } from "@/shared/llm/json-schema";
import { FLASHCARD_TYPES, type FlashcardType, type GradeResult, type RenderedCard } from "./types/plugin";

export const flashcardBodyDto = z.object({
  type: z.enum(FLASHCARD_TYPES),
  content: z.unknown(),
  notes: z.string().max(20_000).optional().default(""),
});
export type FlashcardBody = z.infer<typeof flashcardBodyDto>;

export const flashcardNotesDto = z.object({
  notes: z.string().max(20_000),
});
export type FlashcardNotesBody = z.infer<typeof flashcardNotesDto>;

export const explainFlashcardDto = z.object({
  cardKey: z.string().max(200).optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().min(1).max(10_000),
      }),
    )
    .max(30)
    .default([]),
});
export type ExplainFlashcardBody = z.infer<typeof explainFlashcardDto>;

export type ExplainEvent = { type: "delta"; text: string } | { type: "done" };

const rating = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]);

export const cardResponseDto = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("reveal"), rating }),
  z.object({ kind: z.literal("type"), answers: z.array(z.string().max(5000)).max(200) }),
]);

export const checkDto = z.object({
  answers: z.array(z.string().max(5000)).max(200),
});
export type CheckBody = z.infer<typeof checkDto>;

export const reviewDto = z.object({
  response: cardResponseDto,
  durationMs: z.number().int().min(0).max(3_600_000),
  easy: z.boolean().optional(),
});
export type ReviewBody = z.infer<typeof reviewDto>;

export const suspendDto = z.object({ suspended: z.boolean() });

/** Blank or missing means the default of 50. Anything else is clamped to 1..200. */
function parseLimit(value: string | undefined): number {
  const n = Number.parseInt(value ?? "", 10);
  if (!Number.isFinite(n)) return 50;
  return Math.min(Math.max(n, 1), 200);
}

export const QUEUE_MODES = ["all", "due", "new", "ahead", "revise"] as const;
export type QueueMode = (typeof QUEUE_MODES)[number];

export const QUEUE_ORDERS = ["due", "sorted", "random"] as const;
export type QueueOrder = (typeof QUEUE_ORDERS)[number];

export const queueQueryDto = z.object({
  subjectId: z.uuid().optional(),
  kpId: z.uuid().optional(),
  limit: z.string().optional().transform(parseLimit),
  /** all: due then new. due: due only. new: new only. ahead: scheduled cards not due yet. revise: every scheduled card, read-only. */
  mode: z.enum(QUEUE_MODES).optional().default("all"),
  /** due: by due date (new cards by creation). sorted: by each flashcard's sortOrder. random: shuffled. */
  order: z.enum(QUEUE_ORDERS).optional().default("due"),
});

export const reorderFlashcardsDto = z.object({
  ids: z.array(z.uuid()).min(1),
});
export type ReorderFlashcardsBody = z.infer<typeof reorderFlashcardsDto>;
export type QueueQuery = z.output<typeof queueQueryDto>;

export type CardState = "new" | "learning" | "review" | "relearning";

export type CardSummary = {
  id: string;
  key: string;
  state: CardState;
  dueAt: string;
  suspended: boolean;
  reps: number;
  lapses: number;
};

export type Flashcard = {
  id: string;
  kpId: string;
  type: FlashcardType;
  content: Record<string, unknown>;
  notes: string;
  sortOrder: number;
  cards: CardSummary[];
  createdAt: string;
  updatedAt: string;
};

export type QueueItem = {
  cardId: string;
  flashcardId: string;
  subjectId: string;
  subjectTitle: string;
  kpId: string;
  kpTitle: string;
  /** Key point chain from the top-level ancestor down to this card's key point. */
  kpPath: { id: string; title: string }[];
  type: FlashcardType;
  key: string;
  state: CardState;
  dueAt: string;
  render: RenderedCard;
  notes: string;
  nextDue: { "1": string; "2": string; "3": string; "4": string };
};

export type QueueView = { items: QueueItem[]; dueCount: number; newCount: number };

export type CountsView = {
  due: number;
  new: number;
  total: number;
  byKp: Record<string, { total: number; due: number }>;
};

/** A scheduled (not new) card on the subject reviews page. */
export type ScheduleCard = {
  cardId: string;
  kpId: string;
  kpTitle: string;
  state: CardState;
  dueAt: string;
  /** Plain-text label (HTML stripped, truncated) for tooltips and fallbacks. */
  label: string;
  /** The card side as written (rich HTML or plain text/Markdown) for rich rendering. */
  labelHtml: string;
};

export type ScheduleView = {
  /** Scheduled cards ordered by dueAt; the app groups them by the learner's local day. */
  cards: ScheduleCard[];
  /** New cards not yet studied, per key point. */
  newByKp: { kpId: string; kpTitle: string; count: number }[];
  /** New cards the daily limit still allows today. */
  newToday: number;
  /** True when the subject has more cards than the page lists. */
  truncated: boolean;
};

/** Review statistics for one subject. Days are YYYY-MM-DD in the time zone the app sent. */
export type StatsView = {
  today: string;
  /** Days with at least one review, oldest first, within the last year. */
  days: { date: string; reviews: number; again: number; timeMs: number }[];
  streak: { current: number; longest: number };
  /** The last 30 days. Retention is the share of review-state answers that were not "Again"; null with no such answers. */
  recent: { reviews: number; timeMs: number; ratings: { "1": number; "2": number; "3": number; "4": number }; retention: number | null; retentionSample: number };
  cards: { new: number; learning: number; review: number; relearning: number; suspended: number; mature: number };
  /** The next 30 days from today, every day present. Overdue cards count on today. */
  forecast: { date: string; due: number }[];
  /** Key points with the lowest pass rate over the last 90 days, at most 5, each with at least 5 answers. */
  weakKps: { kpId: string; kpTitle: string; reviews: number; passRate: number }[];
};

export type ReviewResult = {
  review: { id: string; rating: 1 | 2 | 3 | 4; grade: GradeResult["grade"] };
  card: CardSummary;
  result: GradeResult;
};

export const generateFlashcardsDto = z
  .object({
    sources: z.object({ notes: z.boolean(), records: z.boolean(), subPoints: z.boolean() }),
    /** Which of the key point's notes to use when `sources.notes` is on. Leave it out to use them all. */
    noteIds: z.array(z.string().uuid()).max(200).optional(),
    /** Optional highlighted excerpt from a note; when set, generates cards from this text. */
    selection: z.string().trim().min(1).max(50000).optional(),
    /** Optional pasted text to use as a source alongside any ticked sources. */
    text: z.string().trim().min(1).max(50000).optional(),
    count: z.union([z.literal("auto"), z.number().int().min(1).max(30)]),
    types: z
      .array(z.enum(FLASHCARD_TYPES))
      .min(1)
      .max(6)
      .refine((types) => new Set(types).size === types.length, "Types must be unique"),
    /** Extra instructions for the cards. With no sources or pasted text, it is the direction to generate from. */
    guidance: z.string().trim().max(500).optional(),
  })
  .refine(
    (d) =>
      Boolean(d.selection) ||
      Boolean(d.text) ||
      Boolean(d.guidance) ||
      d.sources.notes ||
      d.sources.records ||
      d.sources.subPoints,
    {
      message: "Pick a source, paste some text, or enter a direction",
      path: ["sources"],
    },
  );
export type GenerateFlashcardsBody = z.infer<typeof generateFlashcardsDto>;

export const flashcardsBulkDto = z.object({
  flashcards: z.array(flashcardBodyDto).min(1).max(50),
});
export type FlashcardsBulkBody = z.infer<typeof flashcardsBulkDto>;

export const bulkDeleteFlashcardsDto = z.object({
  ids: z.array(z.string().uuid()).min(1).max(200),
});
export type BulkDeleteFlashcardsBody = z.infer<typeof bulkDeleteFlashcardsDto>;

const uuidListSchema = z.array(z.string().uuid()).max(200);

export const exportFlashcardsQueryDto = z.object({
  format: z.enum(["json", "anki"]).default("json"),
  ids: z
    .string()
    .optional()
    .transform((raw) => {
      if (!raw || raw.trim() === "") return undefined;
      return uuidListSchema.parse(raw.split(",").map((s) => s.trim()).filter(Boolean));
    }),
});
export type FlashcardExportFormat = z.infer<typeof exportFlashcardsQueryDto>["format"];

/** Lenient: each card is validated against its type after parsing. Accepts both nested `content` and flattened card fields. */
const llmRawCardSchema = z
  .object({
    type: z.string(),
    content: z.unknown().optional(),
    source: z.string().nullish(),
  })
  .passthrough()
  .transform(({ type, content, source, ...rest }) => ({
    type,
    content: content !== undefined ? content : rest,
    source,
  }));

export const llmFlashcardsSchema = z.object({
  cards: z.array(llmRawCardSchema),
});

/** Lenient: unknown verdicts become "unsure" and unknown indices are ignored. */
export const llmChecksSchema = z.object({
  checks: z.array(
    z.object({
      index: z.number(),
      verdict: z.string(),
      note: z.string().nullish(),
      suggestion: z.unknown().nullish(),
      citations: z.array(z.string()).nullish(),
    }),
  ),
});

/** Wire card shapes for structured outputs: one variant per card type, matching the shapes in the prompt. */
function wireCardVariants(withSource: boolean) {
  const source = withSource ? { source: z.string().nullable() } : {};
  return z.union([
    z.object({
      type: z.enum(["basic", "basic_reverse", "reverse_only"]),
      content: z.object({ front: z.string(), back: z.string() }),
      ...source,
    }),
    z.object({
      type: z.enum(["basic_optional_reverse"]),
      content: z.object({ front: z.string(), back: z.string(), addReverse: z.boolean() }),
      ...source,
    }),
    z.object({
      type: z.enum(["type_in"]),
      content: z.object({ front: z.string(), back: z.string(), alternatives: z.array(z.string()) }),
      ...source,
    }),
    z.object({
      type: z.enum(["cloze"]),
      content: z.object({ text: z.string(), extra: z.string() }),
      ...source,
    }),
    z.object({
      type: z.enum(["multiple_choice"]),
      content: z.object({ front: z.string(), choices: z.array(z.string()), answerIndex: z.number(), extra: z.string() }),
      ...source,
    }),
  ]);
}

const llmFlashcardsWireSchema = z.object({ cards: z.array(wireCardVariants(true)) });

const llmChecksWireSchema = z.object({
  checks: z.array(
    z.object({
      index: z.number(),
      verdict: z.enum(["ok", "issue", "unsure"]),
      note: z.string(),
      suggestion: wireCardVariants(false).nullable(),
      citations: z.array(z.string()),
    }),
  ),
});

export const llmFlashcardsJson: JsonSchemaSpec = jsonSchema("flashcards", llmFlashcardsWireSchema);
export const llmChecksJson: JsonSchemaSpec = jsonSchema("factcheck", llmChecksWireSchema);

export type DraftSource = { kind: "note" | "record" | "subpoint" | "text"; id: string; title: string };
export type Citation = { title: string; url: string };
export type FactCheck = {
  verdict: "ok" | "issue" | "unsure";
  /** 1 to 2 sentences, plain text, at most 600 characters. */
  note: string;
  suggestion: { type: FlashcardType; content: unknown } | null;
  /** Web pages actually read, at most 3. */
  citations: Citation[];
};
export type Draft = {
  id: string;
  type: FlashcardType;
  content: unknown;
  source: DraftSource | null;
  check: FactCheck | null;
};

export type FlashcardsEvent =
  | { type: "status"; text: string }
  | { type: "notice"; text: string }
  | { type: "result"; drafts: Draft[] }
  | { type: "done" };
