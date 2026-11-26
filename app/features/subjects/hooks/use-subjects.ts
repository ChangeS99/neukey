import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { errorMessage, subjectsApi, type ApiSubjectSummary } from "@/lib/api";
import type { SubjectSummary } from "@/lib/domain/types";
import { treeKeys } from "@/features/tree/utility/tree-keys";
import { asSubjectColor, subjectColorFor } from "../utility/subject-colors";
import { subjectKeys } from "../utility/subject-keys";
import { timeAgo } from "../utility/time";

const toSummary = (s: ApiSubjectSummary): SubjectSummary => ({
  ...s,
  color: asSubjectColor(s.color) ?? subjectColorFor(s.id),
  lastOpenedAt: `Created ${timeAgo(s.createdAt)}`,
});

// Uses useSuspenseQuery inside withFallback() (see docs/architecture.md).
export function useSubjects() {
  return useSuspenseQuery({
    queryKey: subjectKeys.list(),
    queryFn: async () => (await subjectsApi.list()).map(toSummary),
  });
}

export function useCreateSubject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { title: string; emoji?: string | null; color?: string | null }) => subjectsApi.create(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: subjectKeys.all }),
  });
}

export function useRenameSubject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...patch }: { id: string; title?: string; emoji?: string | null; color?: string | null }) =>
      subjectsApi.update(id, patch),
    onSuccess: () => qc.invalidateQueries({ queryKey: subjectKeys.all }),
    onError: async (err) => toast.error(await errorMessage(err, "Could not update the subject")),
  });
}

export function useDeleteSubject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => subjectsApi.remove(id),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: subjectKeys.all }),
        qc.invalidateQueries({ queryKey: treeKeys.all }),
      ]),
    onError: async (err) => toast.error(await errorMessage(err, "Could not delete the subject")),
  });
}
