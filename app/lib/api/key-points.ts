import { api } from "./client";
import { unwrap, unwrapWithMeta } from "./envelope";
import { readSse } from "@/features/teaching/utility/sse";

export type KpCoverItem = { id: string; title: string; description: string };
export type KpPriority = "core" | "standard" | "deep";

export type ApiKeyPoint = {
  id: string;
  subjectId: string;
  parentId: string | null;
  title: string;
  /** One-line summary shown on the graph box. */
  description: string;
  covers: KpCoverItem[];
  priority: KpPriority;
  position: number;
  createdAt: string;
  noteCount: number;
  sourceCount: number;
  linkCount: number;
};

export type ApiRecentKeyPoint = {
  id: string;
  subjectId: string;
  subjectTitle: string;
  title: string;
  path: string[];
  noteCount: number;
  linkCount: number;
  editedAt: string;
};

export type CreateKeyPointInput = {
  title: string;
  parentId: string | null;
  description?: string;
  covers?: KpCoverItem[];
  priority?: KpPriority;
};

export type GeneratedCover = { title: string; description: string };

/** A key point in a bulk insert. Nested items are created under it. */
export type KeyPointTreeItem = {
  title: string;
  description?: string;
  priority?: KpPriority;
  covers?: GeneratedCover[];
  children?: KeyPointTreeItem[];
};

/** A key point suggested by the LLM. Nothing is saved until it is posted to `createTree`. */
export type GeneratedKeyPoint = {
  title: string;
  description: string;
  priority?: KpPriority;
  covers?: GeneratedCover[];
  children: GeneratedKeyPoint[];
};

export type GenerateCoverage = "standard" | "comprehensive" | "gaps";
export type GenerateTarget = "nested" | "cover";

export type GenerateKeyPointsInput = {
  parentId: string | null;
  guidance?: string;
  coverage?: GenerateCoverage;
  target?: GenerateTarget;
};

/** The AI's opinion on whether a key point is worth expanding. "basic" means it can be studied as it is. */
export type ExpandDepth = { verdict: "expand" | "basic"; reason: string; suggestedDescription?: string };

export type GenerateKeyPointsResult = {
  mode: "outline" | "expand";
  target?: GenerateTarget;
  items: GeneratedKeyPoint[];
  covers?: GeneratedCover[];
  opinion?: string;
  /** Only for a key point inside the tree, not for an outline or the subject's top level. */
  depth?: ExpandDepth;
};

export type CompressJudgeResult = {
  verdict: "compress" | "keep_nested" | "partial";
  reason: string;
  warnings: string[];
  covers: GeneratedCover[];
};

/** Payload of an SSE `error` event. */
export type GenerateKeyPointsError = { code?: string; message: string };

/** Handlers for the SSE events of a generate stream. Every handler is optional. */
export type GenerateKeyPointsHandlers = {
  /** Progress such as "Searching the web", in order. */
  status?: (text: string) => void;
  /** Non-fatal problem, shown muted. */
  notice?: (text: string) => void;
  result?: (result: GenerateKeyPointsResult) => void;
  error?: (error: GenerateKeyPointsError) => void;
};

export type CreateKeyPointTreeInput = { parentId: string | null; items: KeyPointTreeItem[] };

export type UpdateKeyPointInput = {
  title?: string;
  description?: string;
  covers?: KpCoverItem[];
  priority?: KpPriority;
  parentId?: string | null;
  position?: number;
};

export const keyPointsApi = {
  listBySubject: (subjectId: string) => unwrap<ApiKeyPoint[]>(api.get(`subjects/${subjectId}/key-points`)),
  recent: (limit = 5) => unwrap<ApiRecentKeyPoint[]>(api.get("key-points/recent", { searchParams: { limit } })),
  get: (id: string) => unwrap<ApiKeyPoint>(api.get(`key-points/${id}`)),
  create: (subjectId: string, input: CreateKeyPointInput) =>
    unwrap<ApiKeyPoint>(api.post(`subjects/${subjectId}/key-points`, { json: input })),
  /** Saves a whole tree of key points in one request. */
  createTree: (subjectId: string, input: CreateKeyPointTreeInput) =>
    unwrap<ApiKeyPoint[]>(api.post(`subjects/${subjectId}/key-points/bulk`, { json: input })),
  update: (id: string, input: UpdateKeyPointInput) =>
    unwrap<ApiKeyPoint>(api.patch(`key-points/${id}`, { json: input })),
  judgeCompress: (id: string, signal?: AbortSignal) =>
    unwrap<CompressJudgeResult>(api.post(`key-points/${id}/compress/judge`, { signal, timeout: false })),
  compressToCover: (id: string, covers: GeneratedCover[]) =>
    unwrap<ApiKeyPoint>(api.post(`key-points/${id}/compress`, { json: { covers } })),
  /** Resolves to how many nested key points were deleted along with it. */
  remove: (id: string) =>
    unwrapWithMeta<null, { removed: number }>(api.delete(`key-points/${id}`)).then((r) => ({
      removed: r.meta?.removed ?? 0,
    })),
};

/**
 * Opens the generate SSE stream (`POST`). Resolves when the stream ends; rejects on an HTTP error
 * (validation or ownership, before the stream opens) or a network failure. Abort `signal` to stop it.
 */
export async function streamGenerateKeyPoints(
  subjectId: string,
  body: GenerateKeyPointsInput,
  signal: AbortSignal,
  handlers: GenerateKeyPointsHandlers,
): Promise<void> {
  const res = await api.post(`subjects/${subjectId}/key-points/generate`, {
    json: body,
    signal,
    timeout: false,
    retry: 0,
  });
  if (!res.body) throw new Error("No response body");

  for await (const { event, data } of readSse(res.body)) {
    const payload = parsePayload(data);
    switch (event) {
      case "status":
        handlers.status?.(textOf(payload));
        break;
      case "notice":
        handlers.notice?.(textOf(payload));
        break;
      case "result":
        handlers.result?.({
          mode: payload.mode === "expand" ? "expand" : "outline",
          target: payload.target === "cover" ? "cover" : "nested",
          items: toGenerated(payload.items),
          covers: Array.isArray(payload.covers)
            ? payload.covers
                .filter((c): c is { title: string; description?: unknown } => Boolean(c && typeof c === "object" && typeof (c as { title?: unknown }).title === "string"))
                .map((c) => ({ title: c.title, description: typeof c.description === "string" ? c.description : "" }))
            : undefined,
          opinion: typeof payload.opinion === "string" ? payload.opinion : undefined,
          depth: toDepth(payload.depth),
        });
        break;
      case "error":
        handlers.error?.({
          code: typeof payload.code === "string" ? payload.code : undefined,
          message: textOf(payload) || "Couldn't generate key points",
        });
        break;
    }
  }
}

type Payload = Record<string, unknown>;

function parsePayload(data: string): Payload {
  try {
    const value: unknown = JSON.parse(data);
    return value && typeof value === "object" ? (value as Payload) : {};
  } catch {
    return {};
  }
}

function textOf(payload: Payload): string {
  if (typeof payload.text === "string") return payload.text;
  if (typeof payload.message === "string") return payload.message;
  return "";
}

function toDepth(value: unknown): ExpandDepth | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { verdict, reason, suggestedDescription } = value as Record<string, unknown>;
  const suggested = typeof suggestedDescription === "string" ? suggestedDescription.trim() : "";
  return {
    verdict: verdict === "basic" ? "basic" : "expand",
    reason: typeof reason === "string" ? reason : "",
    ...(suggested ? { suggestedDescription: suggested } : {}),
  };
}

/** Gives every node a `description` and `children` so the preview can rely on both. */
function toGenerated(items: unknown): GeneratedKeyPoint[] {
  if (!Array.isArray(items)) return [];
  return (items as KeyPointTreeItem[]).map((item) => ({
    title: item.title,
    description: item.description ?? "",
    ...(item.priority ? { priority: item.priority } : {}),
    ...(item.covers?.length ? { covers: item.covers } : {}),
    children: toGenerated(item.children),
  }));
}
