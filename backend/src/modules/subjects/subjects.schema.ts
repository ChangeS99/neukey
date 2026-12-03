import { integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "../auth/auth.schema";

export type GuideTier = { focusNow: string[]; next: string[] };
export type GuideExpansion = { kpId: string; reason: string; helperPrompt: string; target: "nested" | "cover" };
export type SubjectGuideData = {
  summary: string;
  tiers: {
    beginner: GuideTier;
    intermediate: GuideTier;
    advanced: GuideTier;
  };
  expansions: GuideExpansion[];
};

export const subjects = pgTable("subjects", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  emoji: text("emoji"),
  color: text("color"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const subjectGuides = pgTable("subject_guides", {
  id: uuid("id").primaryKey().defaultRandom(),
  subjectId: uuid("subject_id")
    .notNull()
    .unique()
    .references(() => subjects.id, { onDelete: "cascade" }),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  guide: jsonb("guide").$type<SubjectGuideData>().notNull(),
  kpCountSnapshot: integer("kp_count_snapshot").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
