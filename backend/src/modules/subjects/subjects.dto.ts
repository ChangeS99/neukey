import { z } from "zod";

export const SUBJECT_COLORS = ["blue", "green", "amber", "purple", "rose", "slate", "teal", "orange"] as const;
export type SubjectColor = (typeof SUBJECT_COLORS)[number];

const title = z.string().trim().min(1).max(200);
const emoji = z
  .string()
  .trim()
  .max(32)
  .regex(/\p{Extended_Pictographic}/u, "Must be an emoji");
const color = z.enum(SUBJECT_COLORS);

/** `emoji` and `color` are optional; null (on update) clears them. */
export const createSubjectDto = z.object({
  title,
  emoji: emoji.nullish(),
  color: color.nullish(),
});
export type CreateSubjectDto = z.infer<typeof createSubjectDto>;

export const updateSubjectDto = z
  .object({ title: title.optional(), emoji: emoji.nullable().optional(), color: color.nullable().optional() })
  .refine((v) => Object.values(v).some((x) => x !== undefined), "Nothing to update");
export type UpdateSubjectDto = z.infer<typeof updateSubjectDto>;

export type SubjectSummary = Subject & { keyPointCount: number; noteCount: number; topTopics: string[] };
export type Subject = {
  id: string;
  userId: string;
  title: string;
  emoji: string | null;
  color: string | null;
  createdAt: Date;
};

export const exportSubjectQueryDto = z.object({
  format: z
    .enum(["json", "md", "markdown"])
    .default("json")
    .transform((f): "json" | "markdown" => (f === "md" ? "markdown" : f)),
});
export type ExportFormat = z.infer<typeof exportSubjectQueryDto>["format"];

export type ExportedKeyPoint = {
  title: string;
  description: string;
  children: ExportedKeyPoint[];
};

export type SubjectExport = {
  schemaVersion: 1;
  exportedAt: string;
  subject: {
    title: string;
    emoji: string | null;
    color: string | null;
  };
  keyPoints: ExportedKeyPoint[];
};
