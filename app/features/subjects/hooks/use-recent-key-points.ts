import { useSuspenseQuery } from "@tanstack/react-query";
import { keyPointsApi } from "@/lib/api";
import { subjectKeys } from "../utility/subject-keys";
import { timeAgo } from "../utility/time";

export function useRecentKeyPoints() {
  return useSuspenseQuery({
    queryKey: subjectKeys.recent(),
    queryFn: async () =>
      (await keyPointsApi.recent(5)).map((k) => ({
        ...k,
        editedAt: timeAgo(k.editedAt),
      })),
  });
}
