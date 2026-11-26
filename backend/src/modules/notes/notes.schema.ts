import { index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "../auth/auth.schema";
import { keyPoints } from "../key-points/key-points.schema";

export const notes = pgTable(
  "notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kpId: uuid("kp_id")
      .notNull()
      .references(() => keyPoints.id, { onDelete: "cascade" }),
    title: text("title").notNull().default("Untitled note"),
    /** Tiptap/ProseMirror document JSON, the source of truth. */
    content: jsonb("content").$type<Record<string, unknown>>(),
    /** Plain text derived from `content`, for search and for the tutor's context. */
    contentText: text("content_text").notNull().default(""),
    /** Bumped on every save; clients send the version they edited. */
    version: integer("version").notNull().default(1),
    /** Version of the editor schema `content` was written with, for later migrations. */
    schemaVersion: integer("schema_version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("notes_kp_idx").on(t.kpId)],
);
