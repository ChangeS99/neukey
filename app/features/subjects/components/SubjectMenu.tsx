import { useEffect, useRef, useState } from "react";
import { FileJson, FileText, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { errorMessage, subjectsApi, type SubjectExportFormat } from "@/lib/api";
import { DeleteSubjectDialog } from "./dialog/DeleteSubjectDialog";
import { RenameSubjectDialog } from "./dialog/RenameSubjectDialog";

type SubjectMenuProps = {
  subject: {
    id: string;
    title: string;
    emoji: string | null;
    color: string | null;
    keyPointCount: number;
    noteCount: number;
  };
  onDeleted?: () => void;
  className?: string;
};

/** Subject actions: a ⋯ button with Edit, Export, and Delete. Owns both dialogs. */
export function SubjectMenu({ subject, onDeleted, className }: SubjectMenuProps) {
  const [open, setOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState<SubjectExportFormat | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  const handleExport = async (format: SubjectExportFormat) => {
    setOpen(false);
    setExporting(format);
    try {
      const { blob, filename } = await subjectsApi.exportFile(subject.id, format);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(await errorMessage(err, "Could not export subject"));
    } finally {
      setExporting(null);
    }
  };

  // Close on a click outside the menu or on Esc.
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const item = "flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-muted";

  return (
    <>
      <div ref={ref} className={className ?? "relative"}>
        <button
          type="button"
          aria-label="Subject actions"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="rounded-md p-1.5 text-muted-foreground hover:bg-muted"
        >
          <MoreHorizontal className="size-4" aria-hidden />
        </button>
        {open && (
          <div
            role="menu"
            className="absolute right-0 z-50 mt-1 flex w-44 flex-col gap-0.5 rounded-md border bg-background p-1 shadow-md"
          >
            <button
              type="button"
              role="menuitem"
              className={item}
              onClick={() => {
                setOpen(false);
                setRenaming(true);
              }}
            >
              <Pencil className="size-4" aria-hidden />
              Edit
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={exporting !== null}
              className={item}
              onClick={() => void handleExport("json")}
            >
              <FileJson className="size-4" aria-hidden />
              Export JSON
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={exporting !== null}
              className={item}
              onClick={() => void handleExport("markdown")}
            >
              <FileText className="size-4" aria-hidden />
              Export Markdown
            </button>
            <div className="my-0.5 h-px bg-border" />
            <button
              type="button"
              role="menuitem"
              className={`${item} text-destructive`}
              onClick={() => {
                setOpen(false);
                setDeleting(true);
              }}
            >
              <Trash2 className="size-4" aria-hidden />
              Delete
            </button>
          </div>
        )}
      </div>
      <RenameSubjectDialog subject={subject} open={renaming} onClose={() => setRenaming(false)} />
      <DeleteSubjectDialog subject={subject} open={deleting} onClose={() => setDeleting(false)} onDeleted={onDeleted} />
    </>
  );
}
