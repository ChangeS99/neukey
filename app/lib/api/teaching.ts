import { api } from "./client";
import { unwrap } from "./envelope";
import { readSse } from "@/features/teaching/utility/sse";

/** Bloom's taxonomy, lowest first. */
export type BloomLevel = "remember" | "understand" | "apply" | "analyze" | "evaluate" | "create";

/** A stage of a session: a Bloom level, or the review after them. */
export type TeachingStage = BloomLevel | "review";

export type TeachingSession = {
  id: string;
  kpId: string;
  status: "active" | "finished";
  level: TeachingStage;
  citations: { title: string; url: string }[];
  createdAt: string;
  updatedAt: string;
};

export type TeachingMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  /** The stage the message was sent in. */
  level: TeachingStage;
  createdAt: string;
};

/** How well the learner showed a level, as judged by Review. */
export type Verdict = "solid" | "shaky" | "missing";

/** Review's verdict on one level, in a review checkpoint. */
export type LevelVerdict = { level: BloomLevel; verdict: Verdict; summary: string };

/** A level's result in a record. The verdict is null when the level was covered but Review did not judge it. */
export type LevelResult = { level: BloomLevel; verdict: Verdict | null; summary: string };

/** The saved summary of a finished session. */
export type TeachingRecord = {
  id: string;
  kpId: string;
  sessionId: string | null;
  summary: string;
  bloomLevel: BloomLevel;
  misconceptions: string[];
  gaps: string[];
  /** Highest level Review judged solid, or null when Review did not run. */
  verifiedLevel: BloomLevel | null;
  /** Per-level results. */
  levels: LevelResult[];
  /** The revision note written from this session, if one was requested and saved. */
  noteId: string | null;
  createdAt: string;
};

/** Result of finishing a session: the saved record, and the revision note when one was written. */
export type FinishResult = {
  record: TeachingRecord;
  noteId?: string;
  noteError?: string;
};

/** A saved summary of one stage of a session. The backend sends it without the rolling summaries. */
export type TeachingCheckpoint = {
  stage: TeachingStage;
  summary: string;
  misconceptions: string[];
  gaps: string[];
  /** Per-level verdicts. Only the review has them. */
  verdicts: LevelVerdict[];
  coversUntil: string;
  updatedAt: string;
};

export type TeachingState = {
  active: { session: TeachingSession; messages: TeachingMessage[]; checkpoints: TeachingCheckpoint[] } | null;
  records: TeachingRecord[];
};

/** Result of setting a level: the session at its new level, its checkpoints, and a notice when the old stage's summary was not saved. */
export type SetLevelResult = {
  session: TeachingSession;
  checkpoints: TeachingCheckpoint[];
  notice?: string;
};

export type TeachingCapabilities = { webSearch: boolean };

/** Payload of an SSE `error` event, or of an HTTP error body. */
export type TeachingStreamError = { code?: string; message: string };

/** Handlers for the SSE events of a teaching stream. Every handler is optional. */
export type TeachingStreamHandlers = {
  /** Start only, sent first: the new session. */
  session?: (session: TeachingSession) => void;
  /** Progress such as "Searching the web". */
  status?: (text: string) => void;
  /** Non-fatal problem, shown muted. */
  notice?: (text: string) => void;
  delta?: (text: string) => void;
  done?: (messageId: string) => void;
  error?: (error: TeachingStreamError) => void;
};

export const teachingApi = {
  state: (kpId: string) => unwrap<TeachingState>(api.get(`key-points/${kpId}/teaching`)),
  capabilities: () => unwrap<TeachingCapabilities>(api.get("teaching/capabilities")),
  /**
   * Ends the session and writes its record, and a revision note when `note` is set. Fails with 400 when the learner
   * has not answered yet. Several model calls run first, so there is no client timeout and no retry.
   */
  finish: (sessionId: string, note: boolean) =>
    unwrap<FinishResult>(api.post(`teaching/${sessionId}/finish`, { json: { note }, timeout: false, retry: 0 })),
  /** Deletes the session and its messages. Nothing is saved. */
  discard: (sessionId: string) => unwrap<null>(api.delete(`teaching/${sessionId}`)),
  /** Sets the Bloom level the tutor teaches at, from its next reply. Saves a summary of the stage being left first, which can take a few seconds. */
  setLevel: (sessionId: string, level: TeachingStage) =>
    unwrap<SetLevelResult>(api.patch(`teaching/${sessionId}`, { json: { level }, timeout: false, retry: 0 })),
};

/**
 * Opens a teaching SSE stream (`POST`, with or without a JSON body) and calls the handler for each event.
 * Resolves when the stream ends; rejects on an HTTP error (e.g. 409) or a network failure.
 * Abort `signal` to stop it.
 */
export async function streamTeaching(
  url: string,
  body: unknown | undefined,
  signal: AbortSignal,
  handlers: TeachingStreamHandlers,
): Promise<void> {
  const res = await api.post(url, {
    ...(body !== undefined ? { json: body } : {}),
    signal,
    timeout: false,
    retry: 0,
  });
  if (!res.body) throw new Error("No response body");

  for await (const { event, data } of readSse(res.body)) {
    const payload = parsePayload(data);
    switch (event) {
      case "session":
        handlers.session?.(payload.session as TeachingSession);
        break;
      case "status":
        handlers.status?.(textOf(payload));
        break;
      case "notice":
        handlers.notice?.(textOf(payload));
        break;
      case "delta":
        handlers.delta?.(textOf(payload));
        break;
      case "done":
        handlers.done?.(String(payload.messageId ?? ""));
        break;
      case "error":
        handlers.error?.({
          code: typeof payload.code === "string" ? payload.code : undefined,
          message: textOf(payload) || "The tutor failed to answer",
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

/** Status, notice, delta and error payloads carry their text in `text`; `message` is accepted too. */
function textOf(payload: Payload): string {
  if (typeof payload.text === "string") return payload.text;
  if (typeof payload.message === "string") return payload.message;
  return "";
}

/** Opens the SSE streams of a teaching session: the first turn, and each reply after it. */
export const teachingStreams = {
  start: (kpId: string, signal: AbortSignal, handlers: TeachingStreamHandlers) =>
    streamTeaching(`key-points/${kpId}/teaching`, undefined, signal, handlers),
  reply: (sessionId: string, text: string, signal: AbortSignal, handlers: TeachingStreamHandlers) =>
    streamTeaching(`teaching/${sessionId}/reply`, { text }, signal, handlers),
  /** The tutor's first message at a level the session has just moved to. */
  open: (sessionId: string, signal: AbortSignal, handlers: TeachingStreamHandlers) =>
    streamTeaching(`teaching/${sessionId}/open`, undefined, signal, handlers),
};
