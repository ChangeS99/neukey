import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { errorMessage, webSearchApi, type SetWebProviderInput } from "@/lib/api";
import { webSearchKeys } from "../utility/web-search-keys";

export function useWebProvider() {
  return useQuery({
    queryKey: webSearchKeys.provider(),
    queryFn: webSearchApi.get,
  });
}

/** Rejects with `web_provider_rejected` when the key is not accepted. The caller shows that inline. */
export function useSetWebProvider() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SetWebProviderInput) => webSearchApi.set(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: webSearchKeys.provider() }),
  });
}

export function useRemoveWebProvider() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => webSearchApi.remove(),
    onSuccess: () => qc.invalidateQueries({ queryKey: webSearchKeys.provider() }),
    onError: async (err) => toast.error(await errorMessage(err, "Could not remove the provider")),
  });
}
