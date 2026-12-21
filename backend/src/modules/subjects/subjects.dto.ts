import { z } from "zod";
import { jsonSchema, type JsonSchemaSpec } from "@/shared/llm/json-schema";
import type { SubjectGuideData } from "./subjects.schema";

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
export type SubjectGuide = {
  id: string;
  subjectId: string;
  guide: SubjectGuideData;
  kpCountSnapshot: number;
  createdAt: string;
  updatedAt: string;
};

const guideTierSchema = z
  .object({
    focusNow: z.array(z.string()).nullish().transform((v) => v ?? []),
    next: z.array(z.string()).nullish().transform((v) => v ?? []),
  })
  .default({ focusNow: [], next: [] });

export const llmSubjectGuideSchema: z.ZodType<SubjectGuideData> = z.object({
  summary: z.string().nullish().transform((v) => v ?? ""),
  tiers: z
    .object({
      beginner: guideTierSchema,
      intermediate: guideTierSchema,
      advanced: guideTierSchema,
    })
    .default({
      beginner: { focusNow: [], next: [] },
      intermediate: { focusNow: [], next: [] },
      advanced: { focusNow: [], next: [] },
    }),
  expansions: z
    .array(
      z
        .object({
          kpId: z.string(),
          reason: z.string().default(""),
          helperPrompt: z.string().default(""),
          target: z
            .string()
            .nullish()
            .transform((v): "nested" | "cover" => (v === "cover" ? "cover" : "nested")),
        })
        .catch(null as unknown as SubjectGuideData["expansions"][number]),
    )
    .nullish()
    .transform((list) => (list ?? []).filter((x): x is SubjectGuideData["expansions"][number] => x !== null)),
});

const wireTier = z.object({ focusNow: z.array(z.string()), next: z.array(z.string()) });

const llmSubjectGuideWireSchema = z.object({
  summary: z.string(),
  tiers: z.object({ beginner: wireTier, intermediate: wireTier, advanced: wireTier }),
  expansions: z.array(
    z.object({
      kpId: z.string(),
      reason: z.string(),
      helperPrompt: z.string(),
      target: z.enum(["nested", "cover"]),
    }),
  ),
});

export const llmSubjectGuideJson: JsonSchemaSpec = jsonSchema("subject_guide", llmSubjectGuideWireSchema);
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
