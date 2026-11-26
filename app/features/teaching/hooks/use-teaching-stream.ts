import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { errorCode, errorMessage, teachingStreams, type TeachingState, type TeachingStreamHandlers } from "@/lib/api";
import { toastAiError } from "@/features/ai/utility/setup-error";
import { teachingKeys } from "./use-teaching";

/** One turn in progress: the learner's message (empty for the opening turn) and the streamed reply so far. */
export type Turn = { userText: string; assistantText: string; status: string | null; notices: string[] };

type Opener = (signal: AbortSignal, handlers: TeachingStreamHandlers) => Promise<void>;

/**
 * Streams one turn at a time for a key point's teaching session. While a turn streams, `turn` holds the text
 * so far; when it ends the server state is refetched first, so the saved messages replace the turn without a flicker.
 */
export function useTeachingStream(kpId: string) {
  const qc = useQueryClient();
  const key = teachingKeys.byKp(kpId);
  const ctrl = useRef<AbortController | null>(null);
  const [turn, setTurn] = useState<Turn | null>(null);

  /** Resolves true when the turn ran without a failure (a stop counts as no failure). */
  const run = async (userText: string, open: Opener): Promise<boolean> => {
    if (ctrl.current) return false;
    const c = new AbortController();
    ctrl.current = c;
    setTurn({ userText, assistantText: "", status: null, notices: [] });
    const failure = { message: null as string | null, code: undefined as string | undefined };

    try {
      await open(c.signal, {
        session: (session) =>
          qc.setQueryData<TeachingState>(key, (old) => ({
            records: old?.records ?? [],
            active: { session, messages: [], checkpoints: [] },
          })),
        status: (text) => setTurn((t) => t && { ...t, status: text }),
        notice: (text) => setTurn((t) => t && { ...t, notices: [...t.notices, text] }),
        delta: (text) => setTurn((t) => t && { ...t, assistantText: t.assistantText + text }),
        error: (e) => {
          failure.message = e.message;
          failure.code = e.code;
        },
      });
    } catch (err) {
      // Stopping on purpose is not a failure.
      if (!c.signal.aborted) {
        failure.message = await errorMessage(err, "The tutor could not answer");
        failure.code = await errorCode(err);
      }
    } finally {
      ctrl.current = null;
    }

    if (failure.message) toastAiError(failure.message, failure.code);
    // Load the saved messages before clearing the turn, so the reply does not vanish for a moment.
    await qc.invalidateQueries({ queryKey: key });
    setTurn(null);
    return failure.message === null;
  };

  return {
    turn,
    busy: turn !== null,
    /** Starts a new session for the key point. */
    start: () => run("", (signal, h) => teachingStreams.start(kpId, signal, h)),
    /** Sends the learner's message into an active session. */
    send: (sessionId: string, text: string) =>
      run(text, (signal, h) => teachingStreams.reply(sessionId, text, signal, h)),
    /** Has the tutor open the level the session just moved to. */
    open: (sessionId: string) => run("", (signal, h) => teachingStreams.open(sessionId, signal, h)),
    /** Stops the turn in progress; the partial reply is kept by the server when it was saved. */
    stop: () => ctrl.current?.abort(),
  };
}
