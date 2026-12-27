import type { QueueOrder } from "./flashcards.dto";
import type { FsrsCard } from "./fsrs";
import type { FlashcardCardRow, FlashcardReviewRow, FlashcardRow } from "./flashcards.schema";
import type { FlashcardType } from "./types/plugin";

export type NumericState = 0 | 1 | 2 | 3;

export type NewCardRow = { key: string; fsrs: FsrsCard; state: NumericState; dueAt: Date };

export type NewReviewRow = Omit<FlashcardReviewRow, "id" | "reviewedAt">;

/** Which cards a queue or count covers. Every field except userId is optional. */
export type QueueScope = { userId: string; subjectId?: string; kpIds?: string[] };

export type QueueRow = {
  card: FlashcardCardRow;
  flashcard: FlashcardRow;
  subjectId: string;
  subjectTitle: string;
  kpTitle: string;
};

/** One non-suspended card of a subject with what the schedule page shows. */
export type ScheduleRow = { cardId: string; key: string; state: NumericState; dueAt: Date; kpId: string; kpTitle: string; type: FlashcardType; content: Record<string, unknown> };

export type KpCountRow = { kpId: string; total: number; due: number; newAvailable: number };

/** Reviews on one local day. `day` is YYYY-MM-DD in the learner's time zone. */
export type StatsDayRow = { day: string; reviews: number; again: number; timeMs: number };

/** Totals over a window. `matureReviews` are answers to cards in the review state; `matureCorrect` of them were not "Again". */
export type StatsWindowRow = { reviews: number; timeMs: number; r1: number; r2: number; r3: number; r4: number; matureReviews: number; matureCorrect: number };

export type StatsCardRow = { newCards: number; learning: number; review: number; relearning: number; suspended: number; mature: number };

export type StatsForecastRow = { day: string; due: number };

export type StatsKpRow = { kpId: string; kpTitle: string; reviews: number; correct: number };

export interface FlashcardsRepository {
  /** Runs `fn` against a repository bound to one database transaction. */
  runInTransaction<T>(fn: (repo: FlashcardsRepository) => Promise<T>): Promise<T>;

  findFlashcard(userId: string, id: string): Promise<FlashcardRow | null>;
  listFlashcardsByKp(userId: string, kpId: string): Promise<FlashcardRow[]>;
  insertFlashcard(input: { userId: string; kpId: string; type: FlashcardType; content: Record<string, unknown>; notes: string; sortOrder: number }): Promise<FlashcardRow>;
  /** The sortOrder a new flashcard should get in this key point: one past the current maximum. */
  nextSortOrder(kpId: string): Promise<number>;
  /** Assigns sortOrder 1..n to the key point's flashcards in the given order. Caller validates the ids. */
  reorderFlashcards(kpId: string, orderedIds: string[]): Promise<void>;
  updateFlashcard(id: string, input: { type: FlashcardType; content: Record<string, unknown>; notes: string }): Promise<FlashcardRow>;
  updateFlashcardNotes(userId: string, id: string, notes: string): Promise<FlashcardRow | null>;
  deleteFlashcard(userId: string, id: string): Promise<boolean>;
  deleteFlashcards(userId: string, ids: string[]): Promise<number>;

  listCards(flashcardIds: string[]): Promise<FlashcardCardRow[]>;
  findCardWithFlashcard(userId: string, cardId: string): Promise<{ card: FlashcardCardRow; flashcard: FlashcardRow } | null>;
  insertCards(flashcardId: string, userId: string, cards: NewCardRow[]): Promise<FlashcardCardRow[]>;
  deleteCards(ids: string[]): Promise<void>;
  updateCardSchedule(id: string, input: { fsrs: FsrsCard; state: NumericState; dueAt: Date }): Promise<void>;
  setSuspended(userId: string, id: string, suspended: boolean): Promise<FlashcardCardRow | null>;

  insertReview(input: NewReviewRow): Promise<FlashcardReviewRow>;
  findReview(userId: string, id: string): Promise<FlashcardReviewRow | null>;
  latestReviewId(cardId: string): Promise<string | null>;
  deleteReview(id: string): Promise<void>;
  countNewIntroducedSince(userId: string, since: Date): Promise<number>;

  /** The key point and all its descendants, found with a recursive CTE over key_points.parent_id. */
  descendantKpIds(kpId: string): Promise<string[]>;
  queueDue(scope: QueueScope, now: Date, limit: number, order: QueueOrder): Promise<QueueRow[]>;
  queueNew(scope: QueueScope, limit: number, order: QueueOrder): Promise<QueueRow[]>;
  /** Scheduled cards not due yet, soonest first, for studying ahead. */
  queueAhead(scope: QueueScope, now: Date, limit: number, order: QueueOrder): Promise<QueueRow[]>;
  /** Every scheduled card in scope, due or not, for read-only revise. */
  queueRevise(scope: QueueScope, limit: number, order: QueueOrder): Promise<QueueRow[]>;
  countDue(scope: QueueScope, now: Date): Promise<number>;
  countNew(scope: QueueScope): Promise<number>;
  countsBySubject(userId: string, subjectId: string, now: Date): Promise<KpCountRow[]>;
  /** Non-suspended cards of the subject, scheduled ones first by dueAt, at most `limit`. */
  scheduleBySubject(userId: string, subjectId: string, limit: number): Promise<ScheduleRow[]>;

  /** Stats queries cover every card of the subject, suspended ones included, unless noted. `tz` is an IANA zone. */
  statsDays(userId: string, subjectId: string, since: Date, tz: string): Promise<StatsDayRow[]>;
  statsWindow(userId: string, subjectId: string, since: Date): Promise<StatsWindowRow>;
  statsCards(userId: string, subjectId: string): Promise<StatsCardRow>;
  /** Non-suspended scheduled cards due before `until`, per local day. Overdue cards count on today. */
  statsForecast(userId: string, subjectId: string, now: Date, until: Date, tz: string): Promise<StatsForecastRow[]>;
  /** Answers to non-new cards per key point since `since`, for key points with at least `minReviews`. */
  statsByKp(userId: string, subjectId: string, since: Date, minReviews: number): Promise<StatsKpRow[]>;
}

