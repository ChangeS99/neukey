import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { aiApi, errorMessage, type CreateAiProviderInput, type UpdateAiProviderInput } from "@/lib/api";
import { aiKeys } from "../utility/ai-keys";

export function useAiProviders() {
  return useQuery({
    queryKey: aiKeys.providers(),
    queryFn: aiApi.listProviders,
  });
}

/** Rejects with `ai_provider_rejected` when the key is not accepted. The caller shows that inline. */
export function useCreateAiProvider() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateAiProviderInput) => aiApi.createProvider(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: aiKeys.providers() }),
  });
}

export function useUpdateAiProvider() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateAiProviderInput }) => aiApi.updateProvider(id, input),
    onSuccess: (_provider, { id }) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: aiKeys.providers() }),
        qc.invalidateQueries({ queryKey: aiKeys.modelsOf(id) }),
      ]),
  });
}

export function useDeleteAiProvider() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => aiApi.removeProvider(id),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: aiKeys.providers() }),
        qc.invalidateQueries({ queryKey: aiKeys.slots() }),
        qc.invalidateQueries({ queryKey: aiKeys.models() }),
      ]),
    onError: async (err) => toast.error(await errorMessage(err, "Could not delete the provider")),
  });
}
