import { pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "../auth/auth.schema";

export const aiProviders = pgTable("ai_providers", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  label: text("label").notNull(),
  baseUrl: text("base_url"),
  /** The API key, sealed with AES-256-GCM. Never returned to clients. */
  keyCiphertext: text("key_ciphertext").notNull(),
  /** "…" plus the last four characters of the key, for display. */
  keyHint: text("key_hint").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Which provider and model answer each operation for a user. At most one row per operation. */
export const aiSlots = pgTable(
  "ai_slots",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    operation: text("operation").notNull(),
    providerId: uuid("provider_id")
      .notNull()
      .references(() => aiProviders.id, { onDelete: "cascade" }),
    model: text("model").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.operation] })],
);

/** The user's web search provider. At most one row per user. */
export const webSearchProviders = pgTable("web_search_providers", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  /** The API key, sealed with AES-256-GCM. Never returned to clients. */
  keyCiphertext: text("key_ciphertext").notNull(),
  /** "…" plus the last four characters of the key, for display. */
  keyHint: text("key_hint").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
