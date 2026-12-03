import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { KpCoverItem, KpPriority } from "@/lib/api/key-points";
import { useUpdateKeyPoint } from "../../hooks/use-key-points";

type EditKeyPointFormProps = {
  keyPoint: { id: string; title: string; description: string; covers?: KpCoverItem[]; priority?: KpPriority };
  subjectId: string;
  onDone: () => void;
  onCancel: () => void;
};

/** Title, summary, priority, and cover items of a key point. Save is off until something changed. */
export function EditKeyPointForm({ keyPoint, subjectId, onDone, onCancel }: EditKeyPointFormProps) {
  const [title, setTitle] = useState(keyPoint.title);
  const [description, setDescription] = useState(keyPoint.description);
  const [priority, setPriority] = useState<KpPriority>(keyPoint.priority ?? "standard");
  const [covers, setCovers] = useState<KpCoverItem[]>(() => keyPoint.covers ?? []);
  const update = useUpdateKeyPoint(subjectId);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);

  const trimmedTitle = title.trim();
  const trimmedDescription = description.trim();
  const cleanCovers = covers
    .map((c) => ({ ...c, title: c.title.trim(), description: c.description.trim() }))
    .filter((c) => c.title.length > 0);
  const unchanged =
    trimmedTitle === keyPoint.title &&
    trimmedDescription === keyPoint.description &&
    priority === (keyPoint.priority ?? "standard") &&
    JSON.stringify(cleanCovers) === JSON.stringify(keyPoint.covers ?? []);
  const disabled = !trimmedTitle || unchanged || update.isPending;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (disabled) return;
    try {
      await update.mutateAsync({
        id: keyPoint.id,
        input: { title: trimmedTitle, description: trimmedDescription, priority, covers: cleanCovers },
      });
      onDone();
    } catch {
      // The mutation's onError already shows a toast.
    }
  };

  const addCover = () => {
    setCovers((c) => [...c, { id: crypto.randomUUID(), title: "", description: "" }]);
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
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="kp-priority" className="text-xs font-medium text-muted-foreground">
          Priority
        </label>
        <select
          id="kp-priority"
          value={priority}
          onChange={(e) => setPriority(e.target.value as KpPriority)}
          className="h-8 rounded-md border bg-background px-2 text-xs outline-none focus:ring-2 focus:ring-ring/50"
        >
          <option value="core">Core (foundational)</option>
          <option value="standard">Standard</option>
          <option value="deep">Deep (advanced/optional)</option>
        </select>
      </div>

      <div className="flex flex-col gap-2 border-t pt-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground">KP covers ({covers.length})</span>
          <button
            type="button"
            onClick={addCover}
            className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Plus className="size-3.5" aria-hidden />
            Add item
          </button>
        </div>
        {covers.length > 0 && (
          <ul className="flex max-h-48 flex-col gap-2 overflow-y-auto pr-0.5">
            {covers.map((c, idx) => (
              <li key={c.id} className="flex flex-col gap-1.5 rounded-lg border bg-muted/20 p-2">
                <div className="flex items-center gap-1.5">
                  <input
                    value={c.title}
                    onChange={(e) =>
                      setCovers((prev) => prev.map((x, j) => (j === idx ? { ...x, title: e.target.value } : x)))
                    }
                    placeholder="Cover item title"
                    maxLength={200}
                    className="h-7 min-w-0 flex-1 rounded border bg-background px-2 text-xs outline-none focus:ring-2 focus:ring-ring/50"
                  />
                  <button
                    type="button"
                    aria-label="Remove cover item"
                    onClick={() => setCovers((prev) => prev.filter((_, j) => j !== idx))}
                    className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                  </button>
                </div>
                <input
                  value={c.description}
                  onChange={(e) =>
                    setCovers((prev) => prev.map((x, j) => (j === idx ? { ...x, description: e.target.value } : x)))
                  }
                  placeholder="Short description (optional)"
                  maxLength={2000}
                  className="h-7 rounded border bg-background px-2 text-xs text-muted-foreground outline-none focus:ring-2 focus:ring-ring/50"
                />
              </li>
            ))}
          </ul>
        )}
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
          {update.isPending ? "Saving..." : "Save"}
        </button>
      </div>
    </form>
  );
}
