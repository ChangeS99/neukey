import { sql } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgTable, smallint, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { users } from "../auth/auth.schema";
import { keyPoints } from "../key-points/key-points.schema";
import type { CardResponse, FlashcardType } from "./types/plugin";
import type { FsrsCard, FsrsRevlog } from "./fsrs";

/** A flashcard as the learner wrote it. It produces one or more scheduled cards. */
export const flashcards = pgTable(
  "flashcards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kpId: uuid("kp_id")
      .notNull()
      .references(() => keyPoints.id, { onDelete: "cascade" }),
    type: text("type").$type<FlashcardType>().notNull(),
    content: jsonb("content").$type<Record<string, unknown>>().notNull(),
    notes: text("notes").notNull().default(""),
    /** Position within its key point for sorted-order review/revise; created_at breaks ties. */
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("flashcards_kp_idx").on(t.kpId)],
);

/** One scheduled card of a flashcard. `key` is stable across edits, so its history survives them. */
export const flashcardCards = pgTable(
  "flashcard_cards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    flashcardId: uuid("flashcard_id")
      .notNull()
      .references(() => flashcards.id, { onDelete: "cascade" }),
    /** Denormalised from the flashcard, for queue queries. */
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    /** ts-fsrs card JSON. `dueAt` and `lastReviewAt` are revived to Date before use. */
    fsrs: jsonb("fsrs").$type<FsrsCard>().notNull(),
    /** Mirror of fsrs.state: 0 new, 1 learning, 2 review, 3 relearning. */
    state: smallint("state").$type<0 | 1 | 2 | 3>().notNull(),
    /** Mirror of fsrs.dueAt. */
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    suspended: boolean("suspended").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("flashcard_cards_flashcard_key_uq").on(t.flashcardId, t.key), index("flashcard_cards_user_due_idx").on(t.userId, t.dueAt)],
);

/** One answer. `cardBefore` and `stateBefore` let the review be undone. */
export const flashcardReviews = pgTable(
  "flashcard_reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cardId: uuid("card_id")
      .notNull()
      .references(() => flashcardCards.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    rating: smallint("rating").$type<1 | 2 | 3 | 4>().notNull(),
    grade: text("grade").$type<"correct" | "almost" | "wrong">(),
    response: jsonb("response").$type<CardResponse>().notNull(),
    durationMs: integer("duration_ms").notNull(),
    stateBefore: smallint("state_before").$type<0 | 1 | 2 | 3>().notNull(),
    cardBefore: jsonb("card_before").$type<FsrsCard>().notNull(),
    revlog: jsonb("revlog").$type<FsrsRevlog>().notNull(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }).notNull().default(sql`now()`),
  },
  (t) => [index("flashcard_reviews_user_reviewed_idx").on(t.userId, t.reviewedAt), index("flashcard_reviews_card_idx").on(t.cardId)],
);

export type FlashcardRow = typeof flashcards.$inferSelect;
export type FlashcardCardRow = typeof flashcardCards.$inferSelect;
export type FlashcardReviewRow = typeof flashcardReviews.$inferSelect;
