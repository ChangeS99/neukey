import { z } from "zod";
import { jsonSchema, type JsonSchemaSpec } from "@/shared/llm/json-schema";
import type { KpCoverItem, KpPriority } from "./key-points.schema";

export const KP_PRIORITIES = ["core", "standard", "deep"] as const;

export const kpCoverItemDto = z.object({
  id: z.string().min(1).max(100),
  title: z.string().trim().min(1).max(200),
  description: z.string().max(2000).default(""),
});

export const createKeyPointDto = z.object({
  parentId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(1).max(200),
  description: z.string().max(2000).optional(),
  covers: z.array(kpCoverItemDto).max(50).optional(),
  priority: z.enum(KP_PRIORITIES).optional(),
});
export type CreateKeyPointDto = z.infer<typeof createKeyPointDto>;

export const updateKeyPointDto = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().max(2000),
    covers: z.array(kpCoverItemDto).max(50),
    priority: z.enum(KP_PRIORITIES),
    /** Moves the key point under another one (null for top level). */
    parentId: z.string().uuid().nullable(),
    position: z.number().int().min(0),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Nothing to update");
export type UpdateKeyPointDto = z.infer<typeof updateKeyPointDto>;

export const compressKeyPointsDto = z.object({
  covers: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(200),
        description: z.string().max(2000).default(""),
      }),
    )
    .min(1)
    .max(50),
});
export type CompressKeyPointsDto = z.infer<typeof compressKeyPointsDto>;

export type CompressJudgeResult = {
  verdict: "compress" | "keep_nested" | "partial";
  reason: string;
  warnings: string[];
  covers: { title: string; description: string }[];
};

export type KeyPoint = {
  id: string;
  subjectId: string;
  parentId: string | null;
  title: string;
  description: string;
  covers: KpCoverItem[];
  priority: KpPriority;
  position: number;
  createdAt: Date;
};

/** Key point as listed for a subject, with attachment counts for the graph boxes. */
export type KeyPointListItem = KeyPoint & { noteCount: number; sourceCount: number; linkCount: number };

export type RecentRow = { kp: KeyPoint; subjectTitle: string; noteCount: number; editedAt: Date };

export type RecentKeyPoint = {
  id: string;
  subjectId: string;
  subjectTitle: string;
  title: string;
  path: string[];
  noteCount: number;
  linkCount: number;
  editedAt: Date;
};

/** A key point plus its path from the top, for context ("Linux / Permissions"). */
export type KeyPointWithPath = KeyPoint & { path: string[] };

export const GENERATE_COVERAGE = ["standard", "comprehensive", "gaps"] as const;
export type GenerateCoverage = (typeof GENERATE_COVERAGE)[number];

export const GENERATE_TARGET = ["nested", "cover"] as const;
export type GenerateTarget = (typeof GENERATE_TARGET)[number];

export const generateKeyPointsDto = z.object({
  parentId: z.string().uuid().nullable().default(null),
  guidance: z.string().trim().max(500).optional(),
  coverage: z.enum(GENERATE_COVERAGE).default("standard"),
  target: z.enum(GENERATE_TARGET).default("nested"),
});
export type GenerateKeyPointsDto = z.infer<typeof generateKeyPointsDto>;

export type GeneratedCover = { title: string; description: string };
export type GeneratedKeyPoint = {
  title: string;
  description: string;
  priority?: KpPriority;
  covers?: GeneratedCover[];
  children: GeneratedKeyPoint[];
};
/** One event of a generation stream. `type` is the SSE event name; `error` is sent by the stream helper. */
export type GenerateEvent =
  | { type: "status"; text: string }
  | { type: "notice"; text: string }
  | { type: "result"; mode: "outline" | "expand"; target?: GenerateTarget; items: GeneratedKeyPoint[]; covers?: GeneratedCover[]; opinion?: string; depth?: ExpandDepth }
  | { type: "done" };

/** One node of a bulk-created tree. Recursive, so it is built with z.lazy. */
const keyPointTreeItem: z.ZodType<GeneratedKeyPoint> = z.lazy(() =>
  z.object({
    title: z.string().trim().min(1).max(200),
    description: z.string().max(2000).default(""),
    priority: z.enum(KP_PRIORITIES).optional(),
    covers: z
      .array(z.object({ title: z.string().trim().min(1).max(200), description: z.string().max(2000).default("") }))
      .max(50)
      .optional(),
    children: z.array(keyPointTreeItem).default([]),
  }),
);

const MAX_TREE_NODES = 100;
const MAX_TREE_DEPTH = 5;

export const createKeyPointTreeDto = z
  .object({
    parentId: z.string().uuid().nullable().default(null),
    items: z.array(keyPointTreeItem).min(1).max(100),
  })
  .superRefine(({ items }, ctx) => {
    let nodes = 0;
    let deepest = 0;
    const walk = (list: GeneratedKeyPoint[], depth: number) => {
      for (const n of list) {
        nodes++;
        deepest = Math.max(deepest, depth);
        walk(n.children, depth + 1);
      }
    };
    walk(items, 1);
    if (nodes > MAX_TREE_NODES) ctx.addIssue({ code: "custom", message: `At most ${MAX_TREE_NODES} key points per request`, path: ["items"] });
    if (deepest > MAX_TREE_DEPTH) ctx.addIssue({ code: "custom", message: `Key points nest at most ${MAX_TREE_DEPTH} levels deep`, path: ["items"] });
  });
export type CreateKeyPointTreeDto = z.infer<typeof createKeyPointTreeDto>;

const llmCover = z.object({
  title: z.string(),
  description: z
    .string()
    .nullish()
    .transform((v) => v ?? ""),
});

/** The model's reply. Lenient: null/missing description or children become empty; malformed items are dropped. */
const llmItem: z.ZodType<GeneratedKeyPoint> = z.lazy(() =>
  z.object({
    title: z.string(),
    description: z
      .string()
      .nullish()
      .transform((v) => v ?? ""),
    priority: z
      .string()
      .nullish()
      .transform((v): KpPriority | undefined => {
        const s = v?.trim().toLowerCase();
        return s === "core" || s === "standard" || s === "deep" ? s : undefined;
      }),
    covers: z
      .array(llmCover.catch(null as unknown as { title: string; description: string }))
      .nullish()
      .transform((list) => {
        const clean = (list ?? []).filter((x): x is { title: string; description: string } => x !== null);
        return clean.length > 0 ? clean : undefined;
      }),
    children: z
      .array(llmItem.catch(null as unknown as GeneratedKeyPoint))
      .nullish()
      .transform((list) => (list ?? []).filter((x): x is GeneratedKeyPoint => x !== null)),
  }),
);
/**
 * The model's opinion on whether a key point is worth expanding. "basic" means it is already
 * atomic enough to study as it is. Lenient: an unknown verdict counts as "expand".
 */
const llmDepth: z.ZodType<ExpandDepth> = z
  .object({
    verdict: z.string(),
    reason: z.string().default(""),
    suggestedDescription: z.string().nullish(),
  })
  .transform(({ verdict, reason, suggestedDescription }) => {
    const suggested = suggestedDescription?.trim().slice(0, 2000);
    return {
      verdict: (verdict.trim().toLowerCase() === "basic" ? "basic" : "expand") as ExpandDepth["verdict"],
      reason,
      ...(suggested ? { suggestedDescription: suggested } : {}),
    };
  });
export type ExpandDepth = { verdict: "expand" | "basic"; reason: string; suggestedDescription?: string };

export const llmTreeReply = z.preprocess(
  (raw) => (Array.isArray(raw) ? { items: raw } : raw),
  z.object({
    items: z
      .array(llmItem.catch(null as unknown as GeneratedKeyPoint))
      .nullish()
      .transform((list) => (list ?? []).filter((x): x is GeneratedKeyPoint => x !== null)),
    covers: z
      .array(llmCover.catch(null as unknown as { title: string; description: string }))
      .nullish()
      .transform((list) => {
        const clean = (list ?? []).filter((x): x is { title: string; description: string } => x !== null);
        return clean.length > 0 ? clean : undefined;
      })
      .optional(),
    opinion: z
      .string()
      .nullish()
      .transform((v) => v?.trim() || undefined)
      .optional(),
    depth: llmDepth.optional().catch(undefined),
  }),
);

export const llmCompressJudgeReply = z.object({
  verdict: z
    .string()
    .transform((v): CompressJudgeResult["verdict"] => {
      const s = v.trim().toLowerCase();
      return s === "compress" || s === "partial" ? s : "keep_nested";
    }),
  reason: z.string().default(""),
  warnings: z.array(z.string()).nullish().transform((v) => v ?? []),
  covers: z
    .array(llmCover.catch(null as unknown as { title: string; description: string }))
    .nullish()
    .transform((list) => (list ?? []).filter((x): x is { title: string; description: string } => x !== null)),
});

/** Wire shapes for structured outputs: every field is required, and fields the model may skip are nullable. */
const wireCover = z.object({ title: z.string(), description: z.string() });

const wireDepth = z.object({
  verdict: z.enum(["expand", "basic"]),
  reason: z.string(),
  suggestedDescription: z.string().nullable(),
});

/** Unrolled to the four levels generation keeps, because Claude and Gemini reject recursive schemas. */
function wireTreeItem(depth: number): z.ZodType {
  const fields = {
    title: z.string(),
    description: z.string(),
    priority: z.enum(KP_PRIORITIES),
    covers: z.array(wireCover),
  };
  return depth > 1 ? z.object({ ...fields, children: z.array(wireTreeItem(depth - 1)) }) : z.object(fields);
}

const llmTreeWireSchema = z.object({
  items: z.array(wireTreeItem(4)),
  covers: z.array(wireCover),
  opinion: z.string().nullable(),
  depth: wireDepth.nullable(),
});

const llmCompressJudgeWireSchema = z.object({
  verdict: z.enum(["compress", "keep_nested", "partial"]),
  reason: z.string(),
  warnings: z.array(z.string()),
  covers: z.array(wireCover),
});

export const llmTreeJson: JsonSchemaSpec = jsonSchema("key_point_tree", llmTreeWireSchema);
export const llmCompressJudgeJson: JsonSchemaSpec = jsonSchema("compress_judge", llmCompressJudgeWireSchema);
