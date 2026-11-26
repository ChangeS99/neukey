import { useState } from "react";
import { EmojiPicker } from "frimousse";
import { Check } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { SubjectColor } from "@/lib/domain/types";
import { SubjectIcon } from "../SubjectIcon";
import { SUBJECT_COLORS, subjectColorSwatch } from "../../utility/subject-colors";

type AppearancePickerProps = {
  emoji: string | null;
  /** The colour chosen by the user, or null for the automatic one. */
  color: SubjectColor | null;
  /** The colour shown when `color` is null. */
  fallbackColor: SubjectColor;
  onChange: (next: { emoji: string | null; color: SubjectColor | null }) => void;
};

/** A tile that opens a popover with an emoji picker and background colour swatches. */
export function AppearancePicker({ emoji, color, fallbackColor, onChange }: AppearancePickerProps) {
  const [open, setOpen] = useState(false);

  return (
    // modal: keeps wheel scrolling working inside a Dialog.
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Choose emoji and colour"
          className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <SubjectIcon emoji={emoji} color={color ?? fallbackColor} className="size-10" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-2">
        <div className="mb-2 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Background colour">
          {SUBJECT_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={c === color}
              aria-label={c}
              onClick={() => onChange({ emoji, color: c === color ? null : c })}
              className={`flex size-6 items-center justify-center rounded-full text-white ${subjectColorSwatch[c]}`}
            >
              {c === color && <Check className="size-3.5" aria-hidden />}
            </button>
          ))}
        </div>
        <EmojiPicker.Root
          columns={8}
          className="isolate flex h-64 flex-col"
          onEmojiSelect={({ emoji: picked }) => {
            onChange({ emoji: picked, color });
            setOpen(false);
          }}
        >
          <EmojiPicker.Search
            placeholder="Search emoji"
            className="mb-1 h-8 w-full rounded-md border bg-background px-2 text-sm outline-none focus:ring-2 focus:ring-ring/50"
          />
          <EmojiPicker.Viewport className="relative flex-1 outline-none">
            <EmojiPicker.Loading className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
              Loading…
            </EmojiPicker.Loading>
            <EmojiPicker.Empty className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
              No emoji found.
            </EmojiPicker.Empty>
            <EmojiPicker.List
              components={{
                CategoryHeader: ({ category, ...props }) => (
                  <div className="bg-popover px-1 py-1 text-xs font-medium text-muted-foreground" {...props}>
                    {category.label}
                  </div>
                ),
                Row: ({ children, ...props }) => (
                  <div className="scroll-my-1 px-1" {...props}>
                    {children}
                  </div>
                ),
                Emoji: ({ emoji: e, ...props }) => (
                  <button
                    type="button"
                    className="flex size-8 items-center justify-center rounded-md text-lg data-[active]:bg-muted"
                    {...props}
                  >
                    {e.emoji}
                  </button>
                ),
              }}
            />
          </EmojiPicker.Viewport>
        </EmojiPicker.Root>
        {emoji && (
          <button
            type="button"
            onClick={() => {
              onChange({ emoji: null, color });
              setOpen(false);
            }}
            className="mt-2 w-full rounded-md px-2 py-1 text-left text-sm text-muted-foreground hover:bg-muted"
          >
            Remove emoji
          </button>
        )}
      </PopoverContent>
    </Popover>
  );
}
