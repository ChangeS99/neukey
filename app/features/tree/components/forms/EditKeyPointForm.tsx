import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useUpdateKeyPoint } from "../../hooks/use-key-points";

type EditKeyPointFormProps = {
  keyPoint: { id: string; title: string; description: string };
  subjectId: string;
  onDone: () => void;
  onCancel: () => void;
};

/** Title and one-line summary of a key point. Save is off until something changed. */
export function EditKeyPointForm({ keyPoint, subjectId, onDone, onCancel }: EditKeyPointFormProps) {
  const [title, setTitle] = useState(keyPoint.title);
  const [description, setDescription] = useState(keyPoint.description);
  const update = useUpdateKeyPoint(subjectId);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);

  const trimmedTitle = title.trim();
  const trimmedDescription = description.trim();
  const unchanged = trimmedTitle === keyPoint.title && trimmedDescription === keyPoint.description;
  const disabled = !trimmedTitle || unchanged || update.isPending;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (disabled) return;
    try {
      await update.mutateAsync({
        id: keyPoint.id,
        input: { title: trimmedTitle, description: trimmedDescription },
      });
      onDone();
    } catch {
      // The mutation's onError already shows a toast.
    }
  };

  const field = "w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring/50";
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <input
        ref={input}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && onCancel()}
        maxLength={200}
        aria-label="Key point title"
        className={`h-9 ${field}`}
      />
      <textarea
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        maxLength={2000}
        rows={2}
        placeholder="One-line summary (optional)"
        aria-label="Key point summary"
        className={`resize-none ${field}`}
      />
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
          {update.isPending ? "Saving..." : "Save"}
        </button>
      </div>
    </form>
  );
}
