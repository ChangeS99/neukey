import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

type KeyPointFormProps = {
  placeholder: string;
  /** Resolves true when the key point was saved; the field is then cleared for the next one. */
  onSubmit: (title: string) => Promise<boolean> | boolean;
  /** Called on Esc. */
  onCancel: () => void;
  pending: boolean;
};

/** Title field for adding key points. Enter submits and clears the field, Esc cancels. */
export function KeyPointForm({ placeholder, onSubmit, onCancel, pending }: KeyPointFormProps) {
  const [title, setTitle] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
  }, []);

  const trimmed = title.trim();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!trimmed || pending) return;
    const saved = await onSubmit(trimmed);
    if (saved) setTitle("");
    input.current?.focus();
  };

  return (
    <form onSubmit={submit} className="flex items-center gap-2">
      <input
        ref={input}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && onCancel()}
        maxLength={200}
        aria-label="Key point title"
        placeholder={placeholder}
        className="h-9 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm outline-none focus:ring-2 focus:ring-ring/50"
      />
      <button
        type="submit"
        disabled={!trimmed || pending}
        className="h-9 shrink-0 rounded-md bg-primary px-3 text-sm text-primary-foreground disabled:opacity-50"
      >
        Add
      </button>
    </form>
  );
}
