import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { HTTPError } from "ky";
import { toast } from "sonner";
import { errorCode, errorMessage, notesApi, type Note, type NoteContent } from "@/lib/api";
import { useRefreshCounts } from "@/features/tree/hooks/use-refresh-counts";
import { notePreview } from "../utility/note-preview";
import { useNoteConflict } from "./use-note-conflict";

export const noteKeys = {
  /** Every note of the key point, unfiltered. Other code patches this list with setQueryData. */
  byKp: (kpId: string) => ["notes", kpId] as const,
  /** Searches for one key point. Always under `searches`, so one prefix invalidates them all. */
  searches: (kpId: string) => [...noteKeys.byKp(kpId), "search"] as const,
  search: (kpId: string, q: string) => [...noteKeys.searches(kpId), q] as const,
};

export function useNotes(kpId: string) {
  return useQuery({
    queryKey: noteKeys.byKp(kpId),
    queryFn: () => notesApi.listByKp(kpId),
  });
}

/** Notes of one key point whose title or body contains `q`. Runs only when `q` is set. */
export function useKpNoteSearch(kpId: string, q: string) {
  return useQuery({
    queryKey: noteKeys.search(kpId, q),
    queryFn: () => notesApi.listByKp(kpId, q),
    enabled: q.length > 0,
    placeholderData: keepPreviousData,
  });
}

/**
 * Searches are not patched locally, so any change to a note's data marks them stale.
 * They refetch the next time they are shown.
 */
export function invalidateNoteSearches(qc: QueryClient, kpId: string) {
  void qc.invalidateQueries({ queryKey: noteKeys.searches(kpId) });
}

export function useCreateNote(kpId: string) {
  const qc = useQueryClient();
  const refresh = useRefreshCounts();
  return useMutation({
    mutationFn: () => notesApi.create(kpId),
    onSuccess: (note) => {
      qc.setQueryData<Note[]>(noteKeys.byKp(kpId), (old) => [note, ...(old ?? [])]);
      invalidateNoteSearches(qc, kpId);
      refresh();
    },
    onError: async (err) => toast.error(await errorMessage(err, "Could not create the note")),
  });
}

export function useDeleteNote(kpId: string) {
  const qc = useQueryClient();
  const refresh = useRefreshCounts();
  return useMutation({
    mutationFn: (id: string) => notesApi.remove(id).then(() => id),
    onSuccess: (id) => {
      qc.setQueryData<Note[]>(noteKeys.byKp(kpId), (old) => old?.filter((n) => n.id !== id));
      invalidateNoteSearches(qc, kpId);
      refresh();
    },
    onError: async (err) => toast.error(await errorMessage(err, "Could not delete the note")),
  });
}

// Saves for one note run one after another so each uses the version the previous one returned.
const queues = new Map<string, Promise<unknown>>();

// Saves change a note's body, which can change which searches match. Those refetch once typing pauses.
const SEARCH_REFRESH_MS = 1000;
const searchRefreshTimers = new Map<string, ReturnType<typeof setTimeout>>();

function scheduleSearchRefresh(qc: QueryClient, kpId: string) {
  clearTimeout(searchRefreshTimers.get(kpId));
  searchRefreshTimers.set(
    kpId,
    setTimeout(() => {
      searchRefreshTimers.delete(kpId);
      invalidateNoteSearches(qc, kpId);
    }, SEARCH_REFRESH_MS),
  );
}

export function useSaveNote(kpId: string) {
  const qc = useQueryClient();
  const key = noteKeys.byKp(kpId);
  return (id: string, patch: { title: string; content: NoteContent }) => {
    const run = async () => {
      // Hold all saves while a conflict waits for the user's choice; the dialog is modal, so nothing else is edited.
      if (useNoteConflict.getState().conflict) return;
      const current = qc.getQueryData<Note[]>(key)?.find((n) => n.id === id);
      if (!current) return;
      try {
        const saved = await notesApi.save(id, { ...patch, version: current.version });
        // The preview is taken from the content just saved, so the card updates without a refetch.
        const preview = notePreview(patch.content);
        qc.setQueryData<Note[]>(key, (old) =>
          old?.map((n) =>
            n.id === id ? { ...n, version: saved.version, updatedAt: saved.updatedAt, title: saved.title, preview } : n,
          ),
        );
        scheduleSearchRefresh(qc, kpId);
      } catch (err) {
        if (err instanceof HTTPError && err.response.status === 409 && (await errorCode(err)) === "version_conflict") {
          // Fetch the server's copy so the user can pick between it and their edit.
          const latest = await notesApi.listByKp(kpId).catch(() => null);
          const theirs = latest?.find((n) => n.id === id);
          if (theirs) {
            useNoteConflict.getState().setConflict({ noteId: id, kpId, mine: patch, theirs });
          } else {
            toast.error("This note was changed or removed elsewhere.");
            void qc.invalidateQueries({ queryKey: key });
          }
          return;
        }
        toast.error(await errorMessage(err, "Could not save the note"));
        void qc.invalidateQueries({ queryKey: key });
      }
    };
    const next = (queues.get(id) ?? Promise.resolve()).then(run, run);
    queues.set(id, next);
    void next.finally(() => queues.get(id) === next && queues.delete(id));
  };
}
