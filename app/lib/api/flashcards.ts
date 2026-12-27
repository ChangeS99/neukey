import { api } from "./client";
import { unwrap } from "./envelope";
import { readSse } from "@/features/teaching/utility/sse";

export type FlashcardType =
  | "basic"
  | "basic_reverse"
  | "reverse_only"
  | "basic_optional_reverse"
  | "type_in"
  | "cloze"
  | "multiple_choice";

export type CardState = "new" | "learning" | "review" | "relearning";

/** One schedulable card of a flashcard. `key` is stable, so its review history survives edits. */
export type CardSummary = {
  id: string;
  key: string;
  state: CardState;
  dueAt: string;
  suspended: boolean;
  reps: number;
  lapses: number;
};

/** Type-specific fields, validated by the server. Shapes are described in the editor's form utility. */
export type FlashcardContent = Record<string, unknown>;

export type Flashcard = {
  id: string;
  kpId: string;
  type: FlashcardType;
  content: FlashcardContent;
  notes: string;
  /** Position within its key point for sorted-order review/revise. */
  sortOrder: number;
  cards: CardSummary[];
  createdAt: string;
  updatedAt: string;
};

export type CreateFlashcardInput = { type: FlashcardType; content: FlashcardContent; notes?: string };

/** Where a generated draft came from. `id` is the source's id. */
export type DraftSource = { kind: "note" | "record" | "subpoint" | "text"; id: string; title: string };

export type Citation = { title: string; url: string };

export type FactCheck = {
  verdict: "ok" | "issue" | "unsure";
  /** 1 to 2 sentences, plain text. */
  note: string;
  /** A corrected card of the same type, or null. */
  suggestion: { type: FlashcardType; content: FlashcardContent } | null;
  /** Web pages actually used, at most 3. */
  citations: Citation[];
};

/** A card drafted by the LLM. Nothing is saved until the learner accepts it. */
export type Draft = {
  /** Client key only, never stored. */
  id: string;
  type: FlashcardType;
  content: FlashcardContent;
  source: DraftSource | null;
  /** Null when the automatic fact check failed. */
  check: FactCheck | null;
};

export type GenerateFlashcardsInput = {
  sources: { notes: boolean; records: boolean; subPoints: boolean };
  /** Which of the key point's notes to use when `sources.notes` is on. Leave it out to use them all. */
  noteIds?: string[];
  /** Optional highlighted excerpt from a note; when set, generates cards from this text. */
  selection?: string;
  /** Optional pasted text to use as a source alongside any ticked sources. */
  text?: string;
  /** An exact number of cards, 1 to 30, or "auto" for as many as the material supports (at most 30). */
  count: number | "auto";
  types: FlashcardType[];
  /** Extra instructions. With no sources or pasted text, it is the direction to generate from. */
  guidance?: string;
};

export type GenerateFlashcardsResult = { drafts: Draft[] };

/** Payload of an SSE `error` event, or of a failed request. */
export type GenerateFlashcardsError = { code?: string; message: string };

/** Handlers for the SSE events of a generate stream. Every handler is optional. */
export type GenerateFlashcardsHandlers = {
  status?: (text: string) => void;
  notice?: (text: string) => void;
  result?: (result: GenerateFlashcardsResult) => void;
  error?: (error: GenerateFlashcardsError) => void;
};

export type FactCheckResult = { check: FactCheck; usedWeb: boolean };

/** A piece of a rendered card. Question-side blanks are inputs in type mode and boxes in reveal mode. */
export type Segment =
  | { kind: "text"; text: string }
  | { kind: "blank"; hint: string | null }
  | { kind: "mark"; text: string };

export type RenderedCard = {
  mode: "reveal" | "type" | "choice";
  question: Segment[];
  answer: Segment[];
  /** Inputs needed in type mode; 0 in reveal mode. */
  blanks: number;
  extra: string | null;
  choices?: string[];
  answerIndex?: number;
};

export type Rating = 1 | 2 | 3 | 4;

export type Grade = "correct" | "almost" | "wrong";

export type BlankResult = { given: string; expected: string; result: Grade };

export type GradeResult = { grade: Grade | null; blanks: BlankResult[]; rating: Rating };

export type CardResponse = { kind: "reveal"; rating: Rating } | { kind: "type"; answers: string[] };

export type ReviewInput = { response: CardResponse; durationMs: number; easy?: boolean };

export type ReviewResult = {
  review: { id: string; rating: Rating; grade: Grade | null };
  card: CardSummary;
  result: GradeResult;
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
  /** ISO due date for each rating, from a preview at the time the queue was built. */
  nextDue: Record<"1" | "2" | "3" | "4", string>;
};

export type FlashcardQueue = { items: QueueItem[]; dueCount: number; newCount: number };

/** all: due then new. due: due only. new: new only. ahead: scheduled cards not due yet. revise: every scheduled card, read-only. */
export type QueueMode = "all" | "due" | "new" | "ahead" | "revise";

/** due: by due date. sorted: by each flashcard's sortOrder. random: shuffled. */
export type QueueOrder = "due" | "sorted" | "random";

export type QueueParams = { subjectId?: string; kpId?: string; limit?: number; mode?: QueueMode; order?: QueueOrder };

export type KpFlashcardCounts = { total: number; due: number };

export type FlashcardCounts = {
  due: number;
  new: number;
  total: number;
  byKp: Record<string, KpFlashcardCounts>;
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

export type FlashcardSchedule = {
  /** Scheduled cards ordered by dueAt. */
  cards: ScheduleCard[];
  /** New cards not yet studied, per key point. */
  newByKp: { kpId: string; kpTitle: string; count: number }[];
  /** New cards the daily limit still allows today. */
  newToday: number;
  /** True when the subject has more cards than the server lists. */
  truncated: boolean;
};

/** Review statistics for one subject. Days are YYYY-MM-DD in the time zone sent as `tz`. */
export type FlashcardStats = {
  today: string;
  /** Days with at least one review, oldest first, within the last year. */
  days: { date: string; reviews: number; again: number; timeMs: number }[];
  streak: { current: number; longest: number };
  /** The last 30 days. Retention is null when no review-state cards were answered. */
  recent: {
    reviews: number;
    timeMs: number;
    ratings: { "1": number; "2": number; "3": number; "4": number };
    retention: number | null;
    retentionSample: number;
  };
  cards: { new: number; learning: number; review: number; relearning: number; suspended: number; mature: number };
  /** The next 30 days from today, every day present. Overdue cards count on today. */
  forecast: { date: string; due: number }[];
  /** Lowest pass rates over the last 90 days, at most 5. */
  weakKps: { kpId: string; kpTitle: string; reviews: number; passRate: number }[];
};

/** Drops unset params so they are not sent as the text "undefined". */
const search = (params: Record<string, string | number | undefined>) =>
  Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== "")) as Record<
    string,
    string | number
  >;

export type FlashcardExportFormat = "json" | "anki";

function parseDownloadFilename(header: string | null, fallback: string): string {
  const match = header?.match(/filename="([^"]+)"/);
  return match?.[1] || fallback;
}

export const flashcardsApi = {
  get: (id: string) => unwrap<{ flashcard: Flashcard }>(api.get(`flashcards/${id}`)).then((r) => r.flashcard),
  listByKp: (kpId: string) =>
    unwrap<{ flashcards: Flashcard[] }>(api.get(`key-points/${kpId}/flashcards`)).then((r) => r.flashcards),
  create: (kpId: string, input: CreateFlashcardInput) =>
    unwrap<{ flashcard: Flashcard }>(api.post(`key-points/${kpId}/flashcards`, { json: input })).then(
      (r) => r.flashcard,
    ),
  /** Edits reconcile the cards by key, so review history on unchanged keys is kept. */
  update: (id: string, input: CreateFlashcardInput) =>
    unwrap<{ flashcard: Flashcard }>(api.put(`flashcards/${id}`, { json: input })).then((r) => r.flashcard),
  updateNotes: (id: string, notes: string) =>
    unwrap<{ flashcard: Flashcard }>(api.patch(`flashcards/${id}/notes`, { json: { notes } })).then((r) => r.flashcard),
  remove: (id: string) => api.delete(`flashcards/${id}`),
  bulkDelete: (ids: string[]) => unwrap<{ deleted: number }>(api.post("flashcards/bulk-delete", { json: { ids } })),
  exportFile: async (
    kpId: string,
    format: FlashcardExportFormat,
    ids?: string[],
  ): Promise<{ blob: Blob; filename: string }> => {
    const res = await api.get(`key-points/${kpId}/flashcards/export`, {
      searchParams: search({ format, ids: ids && ids.length > 0 ? ids.join(",") : undefined }),
    });
    const fallback = format === "json" ? "flashcards.json" : "flashcards.txt";
    const filename = parseDownloadFilename(res.headers.get("content-disposition"), fallback);
    return { blob: await res.blob(), filename };
  },
  setCardSuspended: (cardId: string, suspended: boolean) =>
    unwrap<{ card: CardSummary }>(api.patch(`flashcard-cards/${cardId}`, { json: { suspended } })).then((r) => r.card),
  counts: (subjectId: string) => unwrap<FlashcardCounts>(api.get(`subjects/${subjectId}/flashcards/counts`)),
  schedule: (subjectId: string) =>
    unwrap<FlashcardSchedule>(api.get(`subjects/${subjectId}/flashcards/schedule`)),
  stats: (subjectId: string, tz: string) =>
    unwrap<FlashcardStats>(api.get(`subjects/${subjectId}/flashcards/stats`, { searchParams: { tz } })),
  /** Sets deck order for a key point: ids must list every flashcard of the key point exactly once. */
  reorder: (kpId: string, ids: string[]) => api.put(`key-points/${kpId}/flashcards/order`, { json: { ids } }),
  queue: (params: QueueParams) =>
    unwrap<FlashcardQueue>(
      api.get("flashcards/queue", {
        searchParams: search({ subjectId: params.subjectId, kpId: params.kpId, limit: params.limit, mode: params.mode, order: params.order }),
      }),
    ),
  /** Grades a type-mode answer without saving anything. */
  check: (cardId: string, answers: string[]) =>
    unwrap<{ result: GradeResult }>(api.post(`flashcard-cards/${cardId}/check`, { json: { answers } })).then(
      (r) => r.result,
    ),
  review: (cardId: string, input: ReviewInput) =>
    unwrap<ReviewResult>(api.post(`flashcard-cards/${cardId}/review`, { json: input })),
  /** Only the latest review of a card can be undone; otherwise the server answers 409. */
  undo: (reviewId: string) =>
    unwrap<{ card: CardSummary }>(api.post(`flashcard-reviews/${reviewId}/undo`)).then((r) => r.card),
};

/**
 * Opens the generate SSE stream (`POST`). Resolves when the stream ends; rejects on an HTTP error
 * (validation, ownership or no material, before the stream opens) or a network failure. Abort `signal` to stop it.
 */
export async function streamGenerateFlashcards(
  kpId: string,
  body: GenerateFlashcardsInput,
  signal: AbortSignal,
  handlers: GenerateFlashcardsHandlers,
): Promise<void> {
  const res = await api.post(`key-points/${kpId}/flashcards/generate`, {
    json: body,
    signal,
    timeout: false,
    retry: 0,
  });
  if (!res.body) throw new Error("No response body");

  for await (const { event, data } of readSse(res.body)) {
    const payload = parsePayload(data);
    switch (event) {
      case "status":
        handlers.status?.(textOf(payload));
        break;
      case "notice":
        handlers.notice?.(textOf(payload));
        break;
      case "result":
        handlers.result?.({ drafts: Array.isArray(payload.drafts) ? (payload.drafts as Draft[]) : [] });
        break;
      case "error":
        handlers.error?.({
          code: typeof payload.code === "string" ? payload.code : undefined,
          message: textOf(payload) || "Couldn't generate flashcards",
        });
        break;
    }
  }
}

export type ExplainMessage = { role: "user" | "assistant"; content: string };

/** Streams a temporary AI explanation for one flashcard. */
export async function explainFlashcard(
  flashcardId: string,
  body: { cardKey?: string; messages: ExplainMessage[] },
  handlers: { onDelta: (text: string) => void; onDone?: () => void; onError?: (message: string) => void },
  signal?: AbortSignal,
): Promise<void> {
  const res = await api.post(`flashcards/${flashcardId}/explain`, { json: body, signal, timeout: false });
  if (!res.body) return;
  for await (const { event, data } of readSse(res.body)) {
    const payload = parsePayload(data);
    if (event === "delta") handlers.onDelta(textOf(payload));
    else if (event === "done") handlers.onDone?.();
    else if (event === "error") handlers.onError?.(textOf(payload) || "Couldn't explain flashcard");
  }
}

/** Checks one card against the notes, the teaching record and the web. Nothing is saved. */
export function checkFlashcardFacts(kpId: string, body: CreateFlashcardInput): Promise<FactCheckResult> {
  return unwrap<FactCheckResult>(api.post(`key-points/${kpId}/flashcards/check`, { json: body, timeout: false }));
}

/** Saves several cards in one transaction. Resolves to the created flashcards. */
export function createFlashcardsBulk(kpId: string, flashcards: CreateFlashcardInput[]): Promise<Flashcard[]> {
  return unwrap<{ flashcards: Flashcard[] }>(
    api.post(`key-points/${kpId}/flashcards/bulk`, { json: { flashcards } }),
  ).then((r) => r.flashcards);
}

type Payload = Record<string, unknown>;

function parsePayload(data: string): Payload {
  try {
    const value: unknown = JSON.parse(data);
    return value && typeof value === "object" ? (value as Payload) : {};
  } catch {
    return {};
  }
}

function textOf(payload: Payload): string {
  if (typeof payload.text === "string") return payload.text;
  if (typeof payload.message === "string") return payload.message;
  return "";
}
