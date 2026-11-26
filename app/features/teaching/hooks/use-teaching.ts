import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { navigate } from "vike/client/router";
import { toast } from "sonner";
import {
  errorCode,
  errorMessage,
  teachingApi,
  type FinishResult,
  type SetLevelResult,
  type TeachingStage,
  type TeachingState,
} from "@/lib/api";
import { treeKeys } from "@/features/tree/utility/tree-keys";
import { noteKeys } from "@/features/notes/hooks/use-notes";
import { noteHref } from "@/lib/stores/tabs";

export const teachingKeys = {
  byKp: (kpId: string) => ["teaching", kpId] as const,
};

/** The active session (if any) and the key point's saved records. */
export function useTeachingState(kpId: string) {
  return useQuery({
    queryKey: teachingKeys.byKp(kpId),
    queryFn: () => teachingApi.state(kpId),
  });
}

/** Ends a session. With `note`, the tutor also writes a revision note on the key point. */
export function useFinishSession(subjectId: string, kpId: string) {
  const qc = useQueryClient();
  const key = teachingKeys.byKp(kpId);
  return useMutation({
    mutationFn: ({ sessionId, note }: { sessionId: string; note: boolean }) => teachingApi.finish(sessionId, note),
    onSuccess: ({ record, noteId, noteError }: FinishResult) => {
      qc.setQueryData<TeachingState>(key, (old) => ({
        active: null,
        records: [record, ...(old?.records ?? [])],
      }));
      // Finishing a session changes the key point's status in the tree.
      void qc.invalidateQueries({ queryKey: treeKeys.all });
      if (noteId) void qc.invalidateQueries({ queryKey: noteKeys.byKp(kpId) });

      toast.success("Session saved to records");
      if (noteId) {
        toast.success("Note saved", {
          action: { label: "Open", onClick: () => void navigate(noteHref(subjectId, kpId, noteId)) },
        });
      }
      if (noteError) toast.warning("Session finished, but the revision note could not be written");
    },
    onError: async (err) => {
      // Already finished elsewhere (another tab, or an earlier request that outlived the client): show the saved state.
      if ((await errorCode(err)) === "conflict") {
        await qc.invalidateQueries({ queryKey: key });
        void qc.invalidateQueries({ queryKey: treeKeys.all });
        toast.info("This session was already finished and saved to records");
        return;
      }
      toast.error(await errorMessage(err, "Could not finish the session"));
    },
  });
}

/** Sets the session's Bloom level. The level switches once the summary of the stage being left is saved. */
export function useSetLevel(kpId: string) {
  const qc = useQueryClient();
  const key = teachingKeys.byKp(kpId);
  return useMutation({
    mutationFn: ({ sessionId, level }: { sessionId: string; level: TeachingStage }) =>
      teachingApi.setLevel(sessionId, level),
    onError: async (err) => toast.error(await errorMessage(err, "Could not change the level")),
    onSuccess: ({ session, checkpoints, notice }: SetLevelResult) => {
      qc.setQueryData<TeachingState>(key, (old) =>
        old?.active?.session.id === session.id ? { ...old, active: { ...old.active, session, checkpoints } } : old,
      );
      if (notice) toast(notice);
    },
  });
}

export function useDiscardSession(kpId: string) {
  const qc = useQueryClient();
  const key = teachingKeys.byKp(kpId);
  return useMutation({
    mutationFn: (sessionId: string) => teachingApi.discard(sessionId),
    onSuccess: () => {
      qc.setQueryData<TeachingState>(key, (old) => (old ? { ...old, active: null } : old));
      toast.success("Session discarded");
    },
    onError: async (err) => toast.error(await errorMessage(err, "Could not discard the session")),
  });
}
