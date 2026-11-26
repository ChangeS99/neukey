import { streamSSE } from "hono/streaming";
import { HttpError } from "@/shared/errors";
import { LlmError, llmErrorMessage } from "@/shared/llm/llm-client";
import type { AppContext } from "./app-env";
import { sendEvent } from "./sse";

/** A failure as the client sees it: a code when there is one, and a message that is safe to show. */
export function failureEvent(err: unknown): { code?: string; message: string } {
  if (err instanceof LlmError) return { code: err.code, message: llmErrorMessage[err.code] };
  if (err instanceof HttpError) return { code: err.code, message: err.message };
  return { code: "unknown", message: llmErrorMessage.unknown };
}

/**
 * Streams a run as server-sent events, one per yielded event (`type` is the event name).
 * A failure is logged and sent as one `error` event. `onEnd` runs however the stream ends.
 */
export function streamEvents<E extends { type: string }>(
  c: AppContext,
  run: (signal: AbortSignal) => AsyncIterable<E>,
  onEnd?: () => void,
) {
  return streamSSE(c, async (stream) => {
    const abort = new AbortController();
    stream.onAbort(() => abort.abort());
    try {
      for await (const event of run(abort.signal)) {
        if (abort.signal.aborted) break;
        const { type, ...data } = event;
        await sendEvent(stream, type, data);
      }
    } catch (err) {
      console.error(
        JSON.stringify({
          level: "error",
          requestId: c.get("requestId"),
          method: c.req.method,
          path: c.req.path,
          userId: c.get("userId"),
          error: err instanceof Error ? err.message : String(err),
        }),
      );
      await sendEvent(stream, "error", failureEvent(err));
    } finally {
      onEnd?.();
    }
  });
}
