import { useState } from "react";
import { X } from "lucide-react";
import { KeyPointForm } from "./forms/KeyPointForm";

type Props = {
  /** Title of the parent the new key point goes under (the subject title for the root). */
  parentTitle: string;
  placeholder: string;
  /** Saves the key point; resolves true on success. */
  onAdd: (title: string) => Promise<boolean> | boolean;
  onClose: () => void;
  pending: boolean;
};

/**
 * Floating panel over the graph for adding several key points under one parent.
 * Enter adds and keeps the panel open; Esc or the close button dismisses it.
 * Remount (via `key`) to reset the running count for a new parent.
 */
export function AddKeyPointPanel({ parentTitle, placeholder, onAdd, onClose, pending }: Props) {
  const [added, setAdded] = useState(0);

  const handleAdd = async (title: string) => {
    const saved = await onAdd(title);
    if (saved) setAdded((n) => n + 1);
    return saved;
  };

  return (
    <div
      role="dialog"
      aria-label={`Add to ${parentTitle}`}
      className="canvas-overlay pointer-events-auto absolute left-1/2 top-14 w-[min(calc(100%-1rem),24rem)] -translate-x-1/2 rounded-xl border bg-popover p-3 text-popover-foreground shadow-md"
    >
      <div className="mb-2 flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-sm font-medium">Add to {parentTitle}</p>
        {added > 0 && <span className="shrink-0 text-xs text-muted-foreground">Added {added}</span>}
        <button
          type="button"
          aria-label="Close add key point"
          onClick={onClose}
          className="shrink-0 rounded-md p-1 text-muted-foreground hover:bg-muted"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <KeyPointForm placeholder={placeholder} onSubmit={handleAdd} onCancel={onClose} pending={pending} />
    </div>
  );
}
