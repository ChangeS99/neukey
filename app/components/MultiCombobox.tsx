import { Fragment, type ReactNode } from "react";
import { Check } from "lucide-react";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { ComboboxOption } from "./Combobox";

type Props = {
  options: readonly ComboboxOption[];
  value: string[];
  onChange: (value: string[]) => void;
  /** Most values that can be picked; further options are disabled until one is removed. */
  max?: number;
  /** Extra limit for one option: false disables it while the picked values are at their limit. */
  canPick?: (picked: readonly string[], option: ComboboxOption) => boolean;
  /** The element that opens the list. */
  trigger: ReactNode;
  searchPlaceholder?: string;
  emptyText?: string;
  footer?: ReactNode;
  className?: string;
};

/**
 * Searchable multi-select in a popover. The list stays open while picking. Matching is by label only.
 * When any option has a `group`, options are listed under their group headings, in the order the groups first appear.
 */
export function MultiCombobox({
  options,
  value,
  onChange,
  max,
  canPick,
  trigger,
  searchPlaceholder = "Search...",
  emptyText = "No results.",
  footer,
  className,
}: Props) {
  const full = max !== undefined && value.length >= max;
  const isDisabled = (o: ComboboxOption, checked: boolean) =>
    !checked && (full || (canPick !== undefined && !canPick(value, o)));
  const toggle = (o: ComboboxOption) => {
    if (value.includes(o.value)) onChange(value.filter((x) => x !== o.value));
    else if (!isDisabled(o, false)) onChange([...value, o.value]);
  };

  const renderItem = (o: ComboboxOption) => {
    const checked = value.includes(o.value);
    return (
      <CommandItem
        key={o.value}
        value={o.value}
        keywords={[o.label]}
        disabled={isDisabled(o, checked)}
        onSelect={() => toggle(o)}
      >
        <span className="truncate">{o.label}</span>
        <Check className={cn("ml-auto size-4 shrink-0", checked ? "opacity-100" : "opacity-0")} />
      </CommandItem>
    );
  };

  const groups = new Map<string | undefined, ComboboxOption[]>();
  for (const o of options) {
    const list = groups.get(o.group) ?? [];
    list.push(o);
    groups.set(o.group, list);
  }
  const grouped = options.some((o) => o.group !== undefined);

  return (
    // modal: lets the list scroll with the wheel while inside a Dialog.
    <Popover modal>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent align="start" className={cn("w-72 p-0", className)}>
        <Command filter={(_v, search, keywords) => (keywords?.join(" ").toLowerCase().includes(search.toLowerCase()) ? 1 : 0)}>
          <CommandInput placeholder={searchPlaceholder} />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>
            {grouped
              ? [...groups].map(([heading, items]) => (
                  <CommandGroup key={heading ?? ""} heading={heading}>
                    {items.map(renderItem)}
                  </CommandGroup>
                ))
              : options.map((o) => <Fragment key={o.value}>{renderItem(o)}</Fragment>)}
          </CommandList>
        </Command>
        {footer && <div className="border-t px-3 py-2 text-xs text-muted-foreground">{footer}</div>}
      </PopoverContent>
    </Popover>
  );
}
