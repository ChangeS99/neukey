import { useState } from "react";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { AiOperation } from "@/lib/api";
import { useAiProviders } from "../hooks/use-ai-providers";
import { useAiSlots, useSetAiSlot } from "../hooks/use-ai-slots";
import { AI_OPERATIONS, DEFAULT_OPERATION } from "../utility/operations";
import { ModelPicker } from "./ModelPicker";

/** Which provider each operation uses, and the model it uses. Changes save at once. */
export function ModelsSection() {
  const providers = useAiProviders();
  const slots = useAiSlots();
  const { setSlot } = useSetAiSlot();
  // A provider picked on a row before a model is chosen. It is not saved until a model is picked.
  const [drafts, setDrafts] = useState<Partial<Record<AiOperation, string>>>({});

  const providerList = providers.data ?? [];
  const noProviders = providers.isSuccess && providerList.length === 0;
  const slotList = slots.data ?? [];
  const hasDefault = slotList.some((s) => s.operation === DEFAULT_OPERATION);
  const clearDraft = (op: AiOperation) => setDrafts((d) => ({ ...d, [op]: undefined }));

  return (
    <section className="flex flex-col gap-3" aria-labelledby="ai-models-heading">
      <div className="min-w-0">
        <h3 id="ai-models-heading" className="text-base font-medium">
          Model per feature
        </h3>
        <p className="text-sm text-muted-foreground">Choose which provider and model each feature uses.</p>
      </div>

      {noProviders && (
        <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
          Add a provider above to choose models.
        </p>
      )}

      {slots.isSuccess && !hasDefault && !noProviders && (
        <p role="alert" className="flex items-center gap-2 text-sm text-destructive">
          <TriangleAlert className="size-4 shrink-0" aria-hidden />
          Pick a default model so every feature works.
        </p>
      )}

      {slots.isError && <p className="text-sm text-destructive">Could not load your model choices.</p>}

      <ul className="flex flex-col divide-y rounded-lg border">
        {AI_OPERATIONS.map((op, index) => {
          const slot = slotList.find((s) => s.operation === op.value);
          const providerId = drafts[op.value] ?? slot?.providerId ?? "";
          const isDefault = op.value === DEFAULT_OPERATION;
          const providerName = providerList.find((p) => p.id === providerId)?.label;
          const providerChanged = slot === undefined ? providerId !== "" : providerId !== slot.providerId;
          const selectId = `ai-slot-provider-${op.value}`;
          return (
            <li
              key={op.value}
              className={cn("flex flex-col gap-3 p-3 sm:p-4", isDefault && index === 0 && "bg-muted/40")}
            >
              <div className="min-w-0 flex-1">
                <Label htmlFor={selectId} className="text-sm font-medium">
                  {op.label}
                </Label>
                <p className="text-xs text-muted-foreground">{op.description}</p>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                <Select
                  value={providerId || undefined}
                  disabled={noProviders || providers.isPending}
                  onValueChange={(next) => {
                    if (next === slot?.providerId) {
                      clearDraft(op.value);
                    } else {
                      setDrafts((d) => ({ ...d, [op.value]: next }));
                    }
                  }}
                >
                  <SelectTrigger id={selectId} className="w-full sm:w-48">
                    <SelectValue placeholder={noProviders ? "No providers" : "Provider"} />
                  </SelectTrigger>
                  <SelectContent>
                    {providerList.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {providerId && (
                  <ModelPicker
                    providerId={providerId}
                    value={providerChanged ? undefined : slot?.model}
                    disabled={slots.isPending}
                    onSelect={(model) => {
                      clearDraft(op.value);
                      setSlot(op.value, { providerId, model });
                    }}
                  />
                )}

                {!isDefault && slot && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      clearDraft(op.value);
                      setSlot(op.value, null);
                    }}
                  >
                    Use default
                  </Button>
                )}
              </div>

              {providerChanged && providerName && (
                <p className="text-xs text-muted-foreground">Pick a model for {providerName} to save this choice.</p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
