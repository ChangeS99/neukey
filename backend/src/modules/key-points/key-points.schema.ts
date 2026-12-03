import { type AnyPgColumn, index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { subjects } from "../subjects/subjects.schema";

export type KpCoverItem = { id: string; title: string; description: string };
export type KpPriority = "core" | "standard" | "deep";

/** Adjacency list: `parentId` null means a top-level key point of the subject. */
export const keyPoints = pgTable(
  "key_points",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    parentId: uuid("parent_id").references((): AnyPgColumn => keyPoints.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    covers: jsonb("covers").$type<KpCoverItem[]>().notNull().default([]),
    priority: text("priority").$type<KpPriority>().notNull().default("standard"),
    position: integer("position").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("key_points_subject_idx").on(t.subjectId)],
);
