import { useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { useAiModels } from "../hooks/use-ai-models";

type ModelPickerProps = {
  providerId: string;
  value: string | undefined;
  onSelect: (model: string) => void;
  disabled?: boolean;
};

const CUSTOM_VALUE = "__custom__";

/** Picks a model from the provider's list, or types a custom model id. Models load only while open. */
export function ModelPicker({ providerId, value, onSelect, disabled }: ModelPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const models = useAiModels(open ? providerId : null);
  const typed = search.trim();
  const showCustom = typed !== "" && !(models.data ?? []).some((m) => m.id === typed);

  const choose = (model: string) => {
    onSelect(model);
    setOpen(false);
    setSearch("");
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setSearch("");
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          title={value}
          className="w-full min-w-0 justify-between font-normal sm:w-72"
        >
          <span className={cn("truncate", !value && "text-muted-foreground")}>{value ?? "Choose a model"}</span>
          <ChevronsUpDown className="opacity-50" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(28rem,calc(100vw-2rem))] min-w-(--radix-popover-trigger-width) p-0" align="start">
        <Command>
          <CommandInput placeholder="Search or type a model id" value={search} onValueChange={setSearch} />
          <CommandList>
            {models.isPending && <div className="py-6 text-center text-sm text-muted-foreground">Loading models…</div>}
            {models.isError && (
              <div className="py-6 text-center text-sm text-destructive">Could not load models for this provider.</div>
            )}
            {models.isSuccess && (
              <>
                <CommandEmpty>{typed ? "No matching models." : "This provider has no models."}</CommandEmpty>
                <CommandGroup>
                  {models.data.map((m) => (
                    <CommandItem key={m.id} value={m.id} onSelect={() => choose(m.id)}>
                      <Check className={cn("mr-2 shrink-0", value === m.id ? "opacity-100" : "opacity-0")} aria-hidden />
                      <span className="min-w-0 [overflow-wrap:anywhere]">{m.name && m.name !== m.id ? `${m.name} (${m.id})` : m.id}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            )}
            {showCustom && (
              <CommandGroup>
                <CommandItem forceMount value={`${CUSTOM_VALUE}:${typed}`} onSelect={() => choose(typed)}>
                  <span className="min-w-0 [overflow-wrap:anywhere]">Use "{typed}"</span>
                </CommandItem>
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
