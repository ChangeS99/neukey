import { z } from "zod";

export const createKeyPointDto = z.object({
  parentId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(1).max(200),
  description: z.string().max(2000).optional(),
});
export type CreateKeyPointDto = z.infer<typeof createKeyPointDto>;

export const updateKeyPointDto = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().max(2000),
    /** Moves the key point under another one (null for top level). */
    parentId: z.string().uuid().nullable(),
    position: z.number().int().min(0),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Nothing to update");
export type UpdateKeyPointDto = z.infer<typeof updateKeyPointDto>;

export type KeyPoint = {
  id: string;
  subjectId: string;
  parentId: string | null;
  title: string;
  description: string;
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

export const generateKeyPointsDto = z.object({
  parentId: z.string().uuid().nullable().default(null),
  guidance: z.string().trim().max(500).optional(),
  coverage: z.enum(GENERATE_COVERAGE).default("standard"),
});
export type GenerateKeyPointsDto = z.infer<typeof generateKeyPointsDto>;

export type GeneratedKeyPoint = { title: string; description: string; children: GeneratedKeyPoint[] };
/** One event of a generation stream. `type` is the SSE event name; `error` is sent by the stream helper. */
export type GenerateEvent =
  | { type: "status"; text: string }
  | { type: "notice"; text: string }
  | { type: "result"; mode: "outline" | "expand"; items: GeneratedKeyPoint[]; depth?: ExpandDepth }
  | { type: "done" };

/** One node of a bulk-created tree. Recursive, so it is built with z.lazy. */
const keyPointTreeItem: z.ZodType<GeneratedKeyPoint> = z.lazy(() =>
  z.object({
    title: z.string().trim().min(1).max(200),
    description: z.string().max(2000).default(""),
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

/** The model's reply. Lenient: null/missing description or children become empty; malformed items are dropped. */
const llmItem: z.ZodType<GeneratedKeyPoint> = z.lazy(() =>
  z.object({
    title: z.string(),
    description: z
      .string()
      .nullish()
      .transform((v) => v ?? ""),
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
    depth: llmDepth.optional().catch(undefined),
  }),
);
