import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { navigate } from "vike/client/router";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import type { SubjectColor } from "@/lib/domain/types";
import { useCreateSubject } from "../../hooks/use-subjects";
import { AppearancePicker } from "./AppearancePicker";

type CreateSubjectFormProps = {
  onDone: () => void;
  onCancel: () => void;
};

/** One-field form that creates a subject and opens it. */
export function CreateSubjectForm({ onDone, onCancel }: CreateSubjectFormProps) {
  const [title, setTitle] = useState("");
  const [emoji, setEmoji] = useState<string | null>(null);
  const [color, setColor] = useState<SubjectColor | null>(null);
  const create = useCreateSubject();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      const subject = await create.mutateAsync({ title: title.trim(), emoji, color });
      setTitle("");
      onDone();
      void navigate(`/subjects/${subject.id}`);
    } catch (err) {
      toast.error(await errorMessage(err, "Could not create the subject"));
    }
  };

  return (
    <form onSubmit={submit} className="flex min-h-30 flex-col justify-center gap-2 rounded-xl border p-4">
      <div className="flex items-center gap-2">
        <AppearancePicker
          emoji={emoji}
          color={color}
          fallbackColor="blue"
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
          placeholder="Subject name"
          aria-label="Subject name"
          className="h-8 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm outline-none focus:ring-2 focus:ring-ring/50"
        />
      </div>
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={!title.trim() || create.isPending}
          className="rounded-md bg-primary px-2.5 py-1 text-sm text-primary-foreground disabled:opacity-50"
        >
          Create
        </button>
        <button type="button" onClick={onCancel} className="rounded-md px-2.5 py-1 text-sm hover:bg-muted">
          Cancel
        </button>
      </div>
    </form>
  );
}
