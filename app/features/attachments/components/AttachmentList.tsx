import { useState } from "react";
import { BookOpen, ExternalLink, Link2, Pencil, Plus, Trash2, type LucideIcon } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { timeAgo } from "@/features/subjects/utility/time";
import type { Attachment, AttachmentKind } from "@/lib/api";
import { useAttachments } from "../hooks/use-attachments";
import { AttachmentDialog } from "./dialog/AttachmentDialog";
import { DeleteAttachmentDialog } from "./dialog/DeleteAttachmentDialog";

/** Host of a URL for display, or the raw value if it does not parse. */
function hostOf(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

const EMPTY_COPY: Record<AttachmentKind, { icon: LucideIcon; headline: string; body: string; cta: string }> = {
  source: {
    icon: BookOpen,
    headline: "No sources yet",
    body: "Keep reference material for this key point, such as videos, articles and books, to open and study yourself.",
    cta: "Add your first source",
  },
  link: {
    icon: Link2,
    headline: "No links yet",
    body: "Save pages and videos that go with this key point, to visit when you study it.",
    cta: "Add your first link",
  },
};

/** Sources and links of one key point. Add, edit and delete run through the dialogs. */
export function AttachmentList({ kpId, kind }: { kpId: string; kind: AttachmentKind }) {
  const { data: items = [], isPending, isError } = useAttachments(kpId, kind);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Attachment | null>(null);
  const [deleting, setDeleting] = useState<Attachment | null>(null);
  const noun = kind === "source" ? "source" : "link";
  const copy = EMPTY_COPY[kind];
  const addButton = (
    <button
      type="button"
      onClick={() => setAdding(true)}
      className="inline-flex w-fit items-center gap-1 rounded-md border px-2.5 py-1.5 hover:bg-muted"
    >
      <Plus className="size-4" aria-hidden />
      {items.length === 0 ? copy.cta : `Add ${noun}`}
    </button>
  );

  return (
    <div className="flex flex-col gap-3 text-sm">
      {isPending ? (
        <p className="text-muted-foreground">{`Loading ${noun}s…`}</p>
      ) : isError ? (
        <p className="text-destructive">{`Couldn't load ${noun}s.`}</p>
      ) : items.length === 0 ? (
        <EmptyState icon={copy.icon} headline={copy.headline} body={copy.body} action={addButton} />
      ) : (
        <>
          {addButton}
          <ul className="flex flex-col gap-1.5">
            {items.map((item) => (
              <li key={item.id} className="flex items-start gap-3 rounded-lg border px-3 py-2">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate font-medium">{item.title}</span>
                  {item.url && (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex w-fit max-w-full items-center gap-1 truncate text-xs text-muted-foreground hover:text-foreground hover:underline"
                    >
                      <ExternalLink className="size-3 shrink-0" aria-hidden />
                      <span className="truncate">{hostOf(item.url)}</span>
                    </a>
                  )}
                  {item.note && <p className="whitespace-pre-wrap text-muted-foreground">{item.note}</p>}
                </div>
                <span className="shrink-0 pt-0.5 text-xs text-muted-foreground">{timeAgo(item.updatedAt)}</span>
                <button
                  type="button"
                  onClick={() => setEditing(item)}
                  aria-label={`Edit ${item.title}`}
                  className="shrink-0 rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <Pencil className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleting(item)}
                  aria-label={`Delete ${item.title}`}
                  className="shrink-0 rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {adding && <AttachmentDialog kind={kind} kpId={kpId} open onClose={() => setAdding(false)} />}
      {editing && (
        <AttachmentDialog kind={kind} kpId={kpId} attachment={editing} open onClose={() => setEditing(null)} />
      )}
      {deleting && (
        <DeleteAttachmentDialog kind={kind} kpId={kpId} attachment={deleting} open onClose={() => setDeleting(null)} />
      )}
    </div>
  );
}
