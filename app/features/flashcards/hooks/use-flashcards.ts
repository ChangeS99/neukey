import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { toastAiError } from "@/features/ai/utility/setup-error";
import { errorCode, errorMessage, flashcardsApi } from "@/lib/api";
import {
  checkFlashcardFacts,
  createFlashcardsBulk,
  streamGenerateFlashcards,
  type CardResponse,
  type CreateFlashcardInput,
  type Draft,
  type GenerateFlashcardsError,
  type GenerateFlashcardsInput,
  type QueueParams,
  type ReviewInput,
} from "@/lib/api/flashcards";
import { flashcardKeys } from "../utility/flashcard-keys";

export function useKpFlashcards(kpId: string) {
  return useQuery({
    queryKey: flashcardKeys.byKp(kpId),
    queryFn: () => flashcardsApi.listByKp(kpId),
  });
}

export function useSubjectFlashcardCounts(subjectId: string) {
  return useQuery({
    queryKey: flashcardKeys.counts(subjectId),
    queryFn: () => flashcardsApi.counts(subjectId),
  });
}

export function useSubjectFlashcardSchedule(subjectId: string) {
  return useQuery({
    queryKey: flashcardKeys.schedule(subjectId),
    queryFn: () => flashcardsApi.schedule(subjectId),
  });
}

export function useSubjectFlashcardStats(subjectId: string) {
  return useQuery({
    queryKey: flashcardKeys.stats(subjectId),
    queryFn: () => flashcardsApi.stats(subjectId, Intl.DateTimeFormat().resolvedOptions().timeZone),
  });
}

export function useFlashcardQueue(params: QueueParams) {
  return useQuery({
    queryKey: flashcardKeys.queue(params),
    queryFn: () => flashcardsApi.queue(params),
    // A review session must start from the server's current state.
    staleTime: 0,
    refetchOnMount: "always",
  });
}

/** Refreshes every flashcard query: lists, counts and queues. */
function useInvalidateFlashcards() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: flashcardKeys.all });
}

export function useCreateFlashcard(kpId: string) {
  const invalidate = useInvalidateFlashcards();
  return useMutation({
    mutationFn: (input: CreateFlashcardInput) => flashcardsApi.create(kpId, input),
    onSuccess: () => invalidate(),
    onError: async (err) => toast.error(await errorMessage(err, "Could not save the flashcard")),
  });
}

export function useUpdateFlashcard() {
  const invalidate = useInvalidateFlashcards();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: CreateFlashcardInput }) => flashcardsApi.update(id, input),
    onSuccess: () => invalidate(),
    onError: async (err) => toast.error(await errorMessage(err, "Could not save the flashcard")),
  });
}

/** Saves a new deck order for a key point's flashcards (the full ordered id list). */
export function useReorderFlashcards(kpId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => flashcardsApi.reorder(kpId, ids),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: flashcardKeys.byKp(kpId) }),
    onError: async (err) => toast.error(await errorMessage(err, "Could not reorder flashcards")),
  });
}

export function useDeleteFlashcard() {
  const invalidate = useInvalidateFlashcards();
  return useMutation({
    mutationFn: (id: string) => flashcardsApi.remove(id),
    onSuccess: () => invalidate(),
    onError: async (err) => toast.error(await errorMessage(err, "Could not delete the flashcard")),
  });
}

export function useBulkDeleteFlashcards() {
  const invalidate = useInvalidateFlashcards();
  return useMutation({
    mutationFn: (ids: string[]) => flashcardsApi.bulkDelete(ids),
    onSuccess: () => invalidate(),
    onError: async (err) => toast.error(await errorMessage(err, "Could not delete the selected flashcards")),
  });
}

/**
 * Drafts flashcards over the generate SSE stream. Nothing is saved until `useCreateFlashcardsBulk` or
 * `useCreateFlashcard`. `stop()` aborts quietly; `reset()` stops and clears the drafts.
 */
export function useGenerateFlashcards(kpId: string) {
  const [running, setRunning] = useState(false);
  const [steps, setSteps] = useState<string[]>([]);
  const [notices, setNotices] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [error, setError] = useState<GenerateFlashcardsError | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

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
    setDrafts(null);
    setError(null);
  }, []);

  const removeDraft = useCallback((id: string) => setDrafts((list) => list?.filter((d) => d.id !== id) ?? null), []);

  const replaceDraft = useCallback(
    (draft: Draft) => setDrafts((list) => list?.map((d) => (d.id === draft.id ? draft : d)) ?? null),
    [],
  );

  const start = useCallback(
    async (body: GenerateFlashcardsInput) => {
      controllerRef.current?.abort();
      const controller = new AbortController();
      const live = () => controllerRef.current === controller && !controller.signal.aborted;
      controllerRef.current = controller;
      setRunning(true);
      setSteps([]);
      setNotices([]);
      setDrafts(null);
      setError(null);
      let resultReceived = false;
      let errorReceived = false;
      try {
        await streamGenerateFlashcards(kpId, body, controller.signal, {
          status: (text) => live() && setSteps((s) => [...s, text]),
          notice: (text) => live() && setNotices((n) => [...n, text]),
          result: ({ drafts: next }) => {
            resultReceived = true;
            if (live()) setDrafts(next);
          },
          error: ({ code, message }) => {
            errorReceived = true;
            if (!live()) return;
            setError({ code, message });
          },
        });
        if (live() && !resultReceived && !errorReceived) {
          setError({ message: "The connection closed before the cards were ready. Try again." });
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        const message = await errorMessage(err, "Couldn't generate flashcards");
        const code = await errorCode(err);
        if (!live()) return;
        setError({ code, message });
      } finally {
        if (controllerRef.current === controller) {
          controllerRef.current = null;
          setRunning(false);
        }
      }
    },
    [kpId],
  );

  return { running, steps, notices, drafts, error, start, stop, reset, removeDraft, replaceDraft };
}

/** Checks one card's facts. The check uses the web, so it is slow; nothing changes on the server. */
export function useCheckFacts(kpId: string) {
  return useMutation({
    mutationFn: (input: CreateFlashcardInput) => checkFlashcardFacts(kpId, input),
    onError: async (err) => toastAiError(await errorMessage(err, "Couldn't check the facts"), await errorCode(err)),
  });
}

/** Saves every card in one transaction. Toasts the count, then the caller leaves the list. */
export function useCreateFlashcardsBulk(kpId: string) {
  const invalidate = useInvalidateFlashcards();
  return useMutation({
    mutationFn: (inputs: CreateFlashcardInput[]) => createFlashcardsBulk(kpId, inputs),
    onSuccess: (created) => {
      void invalidate();
      const n = created.length;
      toast.success(`Added ${n} flashcard${n === 1 ? "" : "s"}`);
    },
    onError: async (err) => toast.error(await errorMessage(err, "Could not add the flashcards")),
  });
}

export function useSetCardSuspended() {
  const invalidate = useInvalidateFlashcards();
  return useMutation({
    mutationFn: ({ cardId, suspended }: { cardId: string; suspended: boolean }) =>
      flashcardsApi.setCardSuspended(cardId, suspended),
    onSuccess: () => invalidate(),
    onError: async (err) => toast.error(await errorMessage(err, "Could not update the card")),
  });
}

/** Grades a type-mode answer without saving. No invalidation: nothing changed on the server. */
export function useCheckAnswer() {
  return useMutation({
    mutationFn: ({ cardId, answers }: { cardId: string; answers: string[] }) => flashcardsApi.check(cardId, answers),
    onError: async (err) => toast.error(await errorMessage(err, "Could not check the answer")),
  });
}

export function useReviewCard() {
  const invalidate = useInvalidateFlashcards();
  return useMutation({
    mutationFn: ({ cardId, input }: { cardId: string; input: ReviewInput & { response: CardResponse } }) =>
      flashcardsApi.review(cardId, input),
    onSuccess: () => invalidate(),
    onError: async (err) => toast.error(await errorMessage(err, "Could not save your review")),
  });
}

export function useUndoReview() {
  const invalidate = useInvalidateFlashcards();
  return useMutation({
    mutationFn: (reviewId: string) => flashcardsApi.undo(reviewId),
    onSuccess: () => invalidate(),
    onError: async (err) => toast.error(await errorMessage(err, "Could not undo that review")),
  });
}
