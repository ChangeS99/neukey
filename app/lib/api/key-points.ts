import { api } from "./client";
import { unwrap, unwrapWithMeta } from "./envelope";
import { readSse } from "@/features/teaching/utility/sse";

export type ApiKeyPoint = {
  id: string;
  subjectId: string;
  parentId: string | null;
  title: string;
  /** One-line summary shown on the graph box. */
  description: string;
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

export type CreateKeyPointInput = { title: string; parentId: string | null; description?: string };

/** A key point in a bulk insert. Nested items are created under it. */
export type KeyPointTreeItem = { title: string; description?: string; children?: KeyPointTreeItem[] };

/** A key point suggested by the LLM. Nothing is saved until it is posted to `createTree`. */
export type GeneratedKeyPoint = { title: string; description: string; children: GeneratedKeyPoint[] };

export type GenerateCoverage = "standard" | "comprehensive" | "gaps";

export type GenerateKeyPointsInput = { parentId: string | null; guidance?: string; coverage?: GenerateCoverage };

/** The AI's opinion on whether a key point is worth expanding. "basic" means it can be studied as it is. */
export type ExpandDepth = { verdict: "expand" | "basic"; reason: string; suggestedDescription?: string };

export type GenerateKeyPointsResult = {
  mode: "outline" | "expand";
  items: GeneratedKeyPoint[];
  /** Only for a key point inside the tree, not for an outline or the subject's top level. */
  depth?: ExpandDepth;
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
          items: toGenerated(payload.items),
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
    children: toGenerated(item.children),
  }));
}
