import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { toastAiError } from "@/features/ai/utility/setup-error";
import { subjectKeys } from "@/features/subjects/utility/subject-keys";
import {
  errorCode,
  errorMessage,
  keyPointsApi,
  streamGenerateKeyPoints,
  type ApiKeyPoint,
  type CreateKeyPointInput,
  type CreateKeyPointTreeInput,
  type GenerateKeyPointsInput,
  type GenerateKeyPointsResult,
  type UpdateKeyPointInput,
} from "@/lib/api";
import { treeKeys } from "../utility/tree-keys";

// Call inside withFallback() (see docs/architecture.md).
export function useKeyPoints(subjectId: string) {
  return useSuspenseQuery({
    queryKey: treeKeys.bySubject(subjectId),
    queryFn: () => keyPointsApi.listBySubject(subjectId),
  });
}

export function useCreateKeyPoint(subjectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateKeyPointInput) => keyPointsApi.create(subjectId, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: treeKeys.bySubject(subjectId) });
      void qc.invalidateQueries({ queryKey: subjectKeys.all });
    },
  });
}

/**
 * Drafts key points over the generate SSE stream. Nothing changes on the server until `useCreateKeyPointTree`.
 * `steps` holds the status texts so far (the last one is current while running). `stop()` aborts quietly.
 * `reset()` stops and clears everything.
 */
export function useGenerateStream(subjectId: string) {
  const [running, setRunning] = useState(false);
  const [steps, setSteps] = useState<string[]>([]);
  const [notices, setNotices] = useState<string[]>([]);
  const [result, setResult] = useState<GenerateKeyPointsResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const controllerRef = useRef<AbortController | null>(null);
  const startedAtRef = useRef(0);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setElapsed(Math.floor((Date.now() - startedAtRef.current) / 1000)), 1000);
    return () => window.clearInterval(id);
  }, [running]);

  // Abort a run still in flight when the component unmounts.
  useEffect(() => () => controllerRef.current?.abort(), []);

  const stop = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setRunning(false);
  }, []);

  const reset = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setRunning(false);
    setSteps([]);
    setNotices([]);
    setResult(null);
    setError(null);
    setElapsed(0);
  }, []);

  const run = useCallback(
    async (body: GenerateKeyPointsInput) => {
      controllerRef.current?.abort();
      const controller = new AbortController();
      const live = () => controllerRef.current === controller && !controller.signal.aborted;
      controllerRef.current = controller;
      startedAtRef.current = Date.now();
      setRunning(true);
      setSteps([]);
      setNotices([]);
      setResult(null);
      setError(null);
      setElapsed(0);
      let resultReceived = false;
      let errorReceived = false;
      try {
        await streamGenerateKeyPoints(subjectId, body, controller.signal, {
          status: (text) => live() && setSteps((s) => [...s, text]),
          notice: (text) => live() && setNotices((n) => [...n, text]),
          result: (next) => {
            resultReceived = true;
            if (live()) setResult(next);
          },
          error: ({ code, message }) => {
            errorReceived = true;
            if (!live()) return;
            setError(message);
            toastAiError(message, code);
          },
        });
        if (live() && !resultReceived && !errorReceived) {
          const message = "The connection closed before the draft was ready. Try again.";
          setError(message);
          toast.error(message);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        const message = await errorMessage(err, "Couldn't generate key points");
        const code = await errorCode(err);
        if (!live()) return;
        setError(message);
        toastAiError(message, code);
      } finally {
        if (controllerRef.current === controller) {
          controllerRef.current = null;
          setRunning(false);
        }
      }
    },
    [subjectId],
  );

  return { running, steps, notices, result, error, elapsed, run, stop, reset };
}

export function useCreateKeyPointTree(subjectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateKeyPointTreeInput) => keyPointsApi.createTree(subjectId, input),
    onSuccess: (created) => {
      void qc.invalidateQueries({ queryKey: treeKeys.bySubject(subjectId) });
      void qc.invalidateQueries({ queryKey: subjectKeys.all });
      const n = created.length;
      toast.success(`Added ${n} key point${n === 1 ? "" : "s"}`);
    },
    onError: async (err) => toast.error(await errorMessage(err, "Could not add the key points")),
  });
}

/** Title and description apply instantly; a move (parentId) waits for the server. */
export function useUpdateKeyPoint(subjectId: string) {
  const qc = useQueryClient();
  const key = treeKeys.bySubject(subjectId);
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateKeyPointInput }) => keyPointsApi.update(id, input),
    onMutate: async ({ id, input }) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<ApiKeyPoint[]>(key);
      qc.setQueryData<ApiKeyPoint[]>(key, (list) =>
        list?.map((kp) =>
          kp.id === id
            ? { ...kp, title: input.title ?? kp.title, description: input.description ?? kp.description }
            : kp,
        ),
      );
      return { previous };
    },
    onError: async (err, _vars, ctx) => {
      if (ctx?.previous) qc.setQueryData(key, ctx.previous);
      toast.error(await errorMessage(err, "Could not update the key point"));
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: key });
      void qc.invalidateQueries({ queryKey: subjectKeys.all });
    },
  });
}

/** Resolves to `{ removed }`, the number of nested key points deleted with it. */
export function useDeleteKeyPoint(subjectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => keyPointsApi.remove(id),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: treeKeys.bySubject(subjectId) }),
        qc.invalidateQueries({ queryKey: treeKeys.all }),
        qc.invalidateQueries({ queryKey: subjectKeys.all }),
      ]),
    onError: async (err) => toast.error(await errorMessage(err, "Could not delete the key point")),
  });
}
