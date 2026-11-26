import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { Attachment, AttachmentKind } from "@/lib/api";
import { useCreateAttachment, useUpdateAttachment } from "../../hooks/use-attachments";

type AttachmentFormProps = {
  kind: AttachmentKind;
  kpId: string;
  /** Set when editing; the form is prefilled and saves with update. */
  attachment?: Attachment;
  onDone: () => void;
  onCancel: () => void;
};

/** True for an absolute http or https URL. */
function isHttpUrl(value: string) {
  try {
    const { protocol } = new URL(value);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

/** Title, URL and note for a source or link. A link needs a URL; a source may leave it empty. */
export function AttachmentForm({ kind, kpId, attachment, onDone, onCancel }: AttachmentFormProps) {
  const [title, setTitle] = useState(attachment?.title ?? "");
  const [url, setUrl] = useState(attachment?.url ?? "");
  const [note, setNote] = useState(attachment?.note ?? "");
  const [errors, setErrors] = useState<{ title?: string; url?: string }>({});
  const create = useCreateAttachment(kpId, kind);
  const update = useUpdateAttachment(kpId, kind);
  const input = useRef<HTMLInputElement>(null);
  const pending = create.isPending || update.isPending;

  useEffect(() => {
    input.current?.focus();
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (pending) return;

    const trimmedTitle = title.trim();
    const trimmedUrl = url.trim();
    const next: { title?: string; url?: string } = {};
    if (!trimmedTitle) next.title = "Enter a title.";
    else if (trimmedTitle.length > 300) next.title = "Keep the title to 300 characters.";
    if (kind === "link" && !trimmedUrl) next.url = "Enter a URL.";
    else if (trimmedUrl && !isHttpUrl(trimmedUrl)) next.url = "Use a full http:// or https:// address.";
    setErrors(next);
    if (next.title || next.url) return;

    try {
      if (attachment) {
        await update.mutateAsync({
          id: attachment.id,
          input: { title: trimmedTitle, url: trimmedUrl || null, note },
        });
      } else {
        await create.mutateAsync({ title: trimmedTitle, url: trimmedUrl || undefined, note: note || undefined });
      }
      onDone();
    } catch {
      // The mutation's onError already shows a toast.
    }
  };

  const field = "w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring/50";
  const invalid = "border-destructive focus:ring-destructive/40";
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <input
          ref={input}
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            setErrors((prev) => ({ ...prev, title: undefined }));
          }}
          onKeyDown={(e) => e.key === "Escape" && onCancel()}
          maxLength={300}
          placeholder="Title"
          aria-label="Title"
          aria-invalid={!!errors.title}
          className={`h-9 ${field} ${errors.title ? invalid : ""}`}
        />
        {errors.title && <p className="text-xs text-destructive">{errors.title}</p>}
      </div>
      <div className="flex flex-col gap-1">
        <input
          type="url"
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            setErrors((prev) => ({ ...prev, url: undefined }));
          }}
          onKeyDown={(e) => e.key === "Escape" && onCancel()}
          placeholder={kind === "link" ? "https://" : "https:// (optional)"}
          aria-label="URL"
          aria-invalid={!!errors.url}
          className={`h-9 ${field} ${errors.url ? invalid : ""}`}
        />
        {errors.url && <p className="text-xs text-destructive">{errors.url}</p>}
      </div>
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={5000}
        rows={3}
        placeholder="Note (optional)"
        aria-label="Note"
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
          disabled={pending}
          className="h-9 rounded-md bg-primary px-3 text-sm text-primary-foreground disabled:opacity-60"
        >
          {pending ? "Saving..." : "Save"}
        </button>
      </div>
    </form>
  );
}
