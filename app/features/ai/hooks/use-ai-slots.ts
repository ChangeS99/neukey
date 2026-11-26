import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { aiApi, errorMessage, type AiOperation, type AiSlot } from "@/lib/api";
import { aiKeys } from "../utility/ai-keys";

export function useAiSlots() {
  return useQuery({
    queryKey: aiKeys.slots(),
    queryFn: aiApi.listSlots,
  });
}

/** Sets one operation's model, or removes its slot when `slot` is null. Changes apply at once and roll back on error. */
export type SlotChange = { providerId: string; model: string } | null;

function withChange(slots: AiSlot[], operation: AiOperation, change: SlotChange): AiSlot[] {
  const rest = slots.filter((s) => s.operation !== operation);
  return change ? [...rest, { operation, ...change }] : rest;
}

/**
 * Saves the slots as one PUT. Each change is built from the slots in the cache when it is made, and the
 * mutations run one after another, so a quick second change never overwrites the first.
 */
export function useSetAiSlot() {
  const qc = useQueryClient();
  const key = aiKeys.slots();

  const mutation = useMutation({
    scope: { id: "ai-slots" },
    mutationFn: (slots: AiSlot[]) => aiApi.replaceSlots(slots),
    onMutate: async (slots) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<AiSlot[]>(key);
      qc.setQueryData<AiSlot[]>(key, slots);
      return { previous };
    },
    onError: async (err, _slots, ctx) => {
      if (ctx?.previous) qc.setQueryData<AiSlot[]>(key, ctx.previous);
      toast.error(await errorMessage(err, "Could not save the model choice"));
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });

  return {
    setSlot: (operation: AiOperation, change: SlotChange) =>
      mutation.mutate(withChange(qc.getQueryData<AiSlot[]>(key) ?? [], operation, change)),
    isPending: mutation.isPending,
  };
}
