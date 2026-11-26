import { sql } from "drizzle-orm";
import { index, integer, jsonb, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { users } from "../auth/auth.schema";
import { keyPoints } from "../key-points/key-points.schema";
import { notes } from "../notes/notes.schema";
import type { BloomLevel, Citation, LevelResult, LevelVerdict, TeachingStage } from "./teaching.dto";

export const TEACHING_STATUSES = ["active", "finished"] as const;
export const TEACHING_ROLES = ["user", "assistant"] as const;

export const teachingStatusEnum = pgEnum("teaching_status", TEACHING_STATUSES);
export const teachingRoleEnum = pgEnum("teaching_role", TEACHING_ROLES);

/** One Socratic session on a key point. At most one may be active per user and key point. */
export const teachingSessions = pgTable(
  "teaching_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kpId: uuid("kp_id")
      .notNull()
      .references(() => keyPoints.id, { onDelete: "cascade" }),
    status: teachingStatusEnum("status").notNull().default("active"),
    /** The stage the session is in: a Bloom level or "review". */
    level: text("level").$type<TeachingStage>().notNull().default("remember"),
    /** Reference material gathered once when the session starts. Never sent to the client. */
    context: text("context").notNull().default(""),
    /** Sources, links and web results the context was built from. */
    citations: jsonb("citations").$type<Citation[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("teaching_sessions_active_uidx")
      .on(t.userId, t.kpId)
      .where(sql`${t.status} = 'active'`),
  ],
);

/** Messages of an active session. Deleted when the session finishes. */
export const teachingMessages = pgTable(
  "teaching_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => teachingSessions.id, { onDelete: "cascade" }),
    role: teachingRoleEnum("role").notNull(),
    text: text("text").notNull(),
    /** The stage the message was sent in. */
    level: text("level").$type<TeachingStage>().notNull().default("remember"),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("teaching_messages_session_idx").on(t.sessionId, t.createdAt)],
);

/** Rolling summary of a session per stage (a Bloom level, "review", or "rolling:<level>"). Deleted when the session finishes. */
export const teachingCheckpoints = pgTable(
  "teaching_checkpoints",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => teachingSessions.id, { onDelete: "cascade" }),
    /** A Bloom level, "review", or "rolling:<level>". */
    stage: text("stage").notNull(),
    summary: text("summary").notNull(),
    misconceptions: jsonb("misconceptions").$type<string[]>().notNull().default([]),
    gaps: jsonb("gaps").$type<string[]>().notNull().default([]),
    /** Per-level verdicts. Only filled for the "review" stage. */
    verdicts: jsonb("verdicts").$type<LevelVerdict[]>().notNull().default([]),
    /** createdAt of the last message the summary includes. */
    coversUntil: timestamp("covers_until", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("teaching_checkpoints_session_stage_uidx").on(t.sessionId, t.stage)],
);

/** Written when a session finishes. A key point can have many; the newest is its current record. */
export const teachingRecords = pgTable(
  "teaching_records",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kpId: uuid("kp_id")
      .notNull()
      .references(() => keyPoints.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id").references(() => teachingSessions.id, { onDelete: "set null" }),
    summary: text("summary").notNull(),
    bloomLevel: text("bloom_level").$type<BloomLevel>().notNull(),
    misconceptions: jsonb("misconceptions").$type<string[]>().notNull().default([]),
    gaps: jsonb("gaps").$type<string[]>().notNull().default([]),
    /** Highest level Review judged solid, with all lower covered levels solid. Null when Review did not run. */
    verifiedLevel: text("verified_level").$type<BloomLevel>(),
    /** Per-level results. */
    levels: jsonb("levels").$type<LevelResult[]>().notNull().default([]),
    /** The revision note written when the session finished, if one was. Cleared when the note is deleted. */
    noteId: uuid("note_id").references(() => notes.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("teaching_records_kp_idx").on(t.kpId, t.createdAt)],
);
