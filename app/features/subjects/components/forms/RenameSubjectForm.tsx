import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { AppearancePicker } from "./AppearancePicker";
import type { SubjectColor } from "@/lib/domain/types";
import { asSubjectColor, subjectColorFor } from "../../utility/subject-colors";
import { useRenameSubject } from "../../hooks/use-subjects";

type RenameSubjectFormProps = {
  subject: { id: string; title: string; emoji: string | null; color: string | null };
  onDone: () => void;
  onCancel: () => void;
};

/** Single prefilled title field. Enter saves, Esc cancels. */
export function RenameSubjectForm({ subject, onDone, onCancel }: RenameSubjectFormProps) {
  const [title, setTitle] = useState(subject.title);
  const [emoji, setEmoji] = useState(subject.emoji);
  const [color, setColor] = useState<SubjectColor | null>(asSubjectColor(subject.color));
  const rename = useRenameSubject();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);

  const trimmed = title.trim();
  const unchanged = trimmed === subject.title && emoji === subject.emoji && color === asSubjectColor(subject.color);
  const disabled = !trimmed || unchanged || rename.isPending;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (disabled) return;
    try {
      await rename.mutateAsync({ id: subject.id, title: trimmed, emoji, color });
      onDone();
    } catch {
      // The mutation's onError already shows a toast.
    }
  };

  const field = "h-9 w-full rounded-md border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring/50";
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <AppearancePicker
          emoji={emoji}
          color={color}
          fallbackColor={subjectColorFor(subject.id)}
          onChange={(next) => {
            setEmoji(next.emoji);
            setColor(next.color);
          }}
        />
        <input
          ref={input}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && onCancel()}
          maxLength={200}
          aria-label="Subject name"
          className={field}
        />
      </div>
      <div className="mt-1 flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="h-9 rounded-md border bg-background px-3 text-sm hover:bg-accent"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={disabled}
          className="h-9 rounded-md bg-primary px-3 text-sm text-primary-foreground disabled:opacity-60"
        >
          {rename.isPending ? "Saving..." : "Save"}
        </button>
      </div>
    </form>
  );
}
