import { useQueryClient } from "@tanstack/react-query";
import { subjectKeys } from "@/features/subjects/utility/subject-keys";
import { treeKeys } from "../utility/tree-keys";

/** Counts shown on boxes, chips and home cards come from the key-point and subject lists, so refresh them. */
export function useRefreshCounts() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: treeKeys.all });
    void qc.invalidateQueries({ queryKey: subjectKeys.all });
    void qc.invalidateQueries({ queryKey: subjectKeys.recent() });
  };
}
