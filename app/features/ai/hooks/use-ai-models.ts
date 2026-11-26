import { useQuery } from "@tanstack/react-query";
import { aiApi } from "@/lib/api";
import { aiKeys } from "../utility/ai-keys";

/** Models of one provider. Runs only when a provider id is given. Errors are shown by the caller. */
export function useAiModels(providerId: string | null) {
  return useQuery({
    queryKey: aiKeys.modelsOf(providerId ?? ""),
    queryFn: () => aiApi.listModels(providerId ?? ""),
    enabled: providerId !== null,
    retry: false,
  });
}
