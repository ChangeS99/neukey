import { index, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "../auth/auth.schema";
import { keyPoints } from "../key-points/key-points.schema";
import { ATTACHMENT_KINDS } from "./attachments.dto";

export const attachmentKindEnum = pgEnum("attachment_kind", ATTACHMENT_KINDS);

export const attachments = pgTable(
  "attachments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kpId: uuid("kp_id")
      .notNull()
      .references(() => keyPoints.id, { onDelete: "cascade" }),
    kind: attachmentKindEnum("kind").notNull(),
    title: text("title").notNull(),
    url: text("url"),
    note: text("note").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("attachments_kp_idx").on(t.kpId)],
);
