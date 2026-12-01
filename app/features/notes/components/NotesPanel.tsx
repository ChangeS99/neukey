import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { usePageContext } from "vike-react/usePageContext";
import { ArrowLeft, Download, FileText, Plus, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/EmptyState";
import { errorMessage, notesApi, type Note, type NoteExportFormat } from "@/lib/api";
import { cn, shortDate } from "@/lib/utils";
import { useCreateNote, useKpNoteSearch, useNotes, useSaveNote } from "../hooks/use-notes";
import { useNoteConflict } from "../hooks/use-note-conflict";
import { DeleteNoteDialog } from "./dialog/DeleteNoteDialog";
import { NoteConflictDialog } from "./dialog/NoteConflictDialog";
// Loaded on demand: Tiptap, highlight.js and KaTeX are heavy and only needed when a note is open.
const NoteEditor = lazy(() => import("./NoteEditor"));

const SEARCH_DEBOUNCE_MS = 300;

/** Notes tab of a key point: searchable card grid of notes, each opened in a Tiptap editor. */
export function NotesPanel({ kpId }: { kpId: string }) {
  const { data: notes = [], isPending, isError } = useNotes(kpId);
  const createNote = useCreateNote(kpId);
  const updateNote = useSaveNote(kpId);
  const [openId, setOpenId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Note | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [exporting, setExporting] = useState<NoteExportFormat | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const conflict = useNoteConflict((s) => s.conflict);

  useEffect(() => {
    const valid = new Set(notes.map((n) => n.id));
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const next = new Set([...prev].filter((id) => valid.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [notes]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  useEffect(() => {
    if (!exportMenuOpen) return;
    const onPointer = (e: MouseEvent) => {
      if (!exportMenuRef.current?.contains(e.target as Node)) setExportMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExportMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [exportMenuOpen]);

  const handleExport = async (format: NoteExportFormat, opts?: { noteId?: string; ids?: string[] }) => {
    setExportMenuOpen(false);
    setExporting(format);
    try {
      const { blob, filename } = opts?.noteId
        ? await notesApi.exportOne(opts.noteId, format)
        : await notesApi.exportByKp(kpId, format, opts?.ids);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(await errorMessage(err, "Could not export notes"));
    } finally {
      setExporting(null);
    }
  };
  // `?note=<id>` (from a teaching record or the "Note saved" toast) opens that note once the list has it.
  const linkedId = usePageContext().urlParsed.search.note ?? null;
  const openedLink = useRef<string | null>(null);
  useEffect(() => {
    if (!linkedId || openedLink.current === linkedId || !notes.some((n) => n.id === linkedId)) return;
    openedLink.current = linkedId;
    setOpenId(linkedId);
  }, [linkedId, notes]);
  const revision = useNoteConflict((s) => (openId ? (s.revisions[openId] ?? 0) : 0));

  // `text` is what the box shows; `q` is the trimmed value that is searched, set after typing pauses.
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text]);
  const search = useKpNoteSearch(kpId, q);
  const searching = q.length > 0;
  const searchPending = searching && search.isPending;
  const searchFailed = searching && search.isError;
  const shown: Note[] = searching ? (search.data ?? []) : notes;

  const clearSearch = () => {
    setText("");
    setQ("");
    inputRef.current?.focus();
  };

  const open = notes.find((n) => n.id === openId);
  // A conflict belongs to this panel only when its note is in this key point.
  const conflictHere = conflict && conflict.kpId === kpId ? conflict : null;
  const total = notes.length;
  const countText =
    searching && !searchPending && !searchFailed
      ? `${shown.length} of ${total} ${total === 1 ? "note" : "notes"}`
      : `${total} ${total === 1 ? "note" : "notes"}`;

  const addNote = (
    <button
      type="button"
      disabled={createNote.isPending}
      onClick={() => createNote.mutate(undefined, { onSuccess: (n) => setOpenId(n.id) })}
      className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-sm hover:bg-muted disabled:opacity-50"
    >
      <Plus className="size-4" aria-hidden />
      Add note
    </button>
  );

  const renderExportMenu = (noteId?: string) => (
    <div ref={exportMenuRef} className="relative">
      <button
        type="button"
        disabled={exporting !== null}
        aria-haspopup="menu"
        aria-expanded={exportMenuOpen}
        onClick={() => setExportMenuOpen((v) => !v)}
        className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-sm hover:bg-muted disabled:opacity-50"
      >
        <Download className="size-4" aria-hidden />
        Export
      </button>
      {exportMenuOpen && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-1 flex w-44 flex-col gap-0.5 rounded-md border bg-background p-1 shadow-md"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => void handleExport("markdown", noteId ? { noteId } : undefined)}
            className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-muted"
          >
            Export Markdown
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => void handleExport("json", noteId ? { noteId } : undefined)}
            className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-muted"
          >
            Export JSON
          </button>
        </div>
      )}
    </div>
  );

  return (
    <>
      {open ? (
        <div className="flex max-w-3xl flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setOpenId(null)}
              className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="size-4" aria-hidden />
              All notes
            </button>
            <div className="flex items-center gap-2">
              {renderExportMenu(open.id)}
              <button
                type="button"
                onClick={() => setDeleteTarget(open)}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm text-muted-foreground hover:bg-muted hover:text-destructive"
              >
                <Trash2 className="size-4" aria-hidden />
                Delete
              </button>
            </div>
          </div>
          <Suspense fallback={<div className="h-48 rounded-lg border" />}>
            <NoteEditor key={`${open.id}-${revision}`} note={open} onSave={updateNote} />
          </Suspense>
        </div>
      ) : isPending ? (
        <p className="text-sm text-muted-foreground">Loading notes…</p>
      ) : isError ? (
        <p className="text-sm text-destructive">Couldn't load notes.</p>
      ) : total === 0 ? (
        <EmptyState
          icon={FileText}
          headline="Add your first note"
          body="Write down what you learn here."
          action={addNote}
        />
      ) : (
        <div className="flex flex-col gap-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-0 flex-1 sm:max-w-sm">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <input
                ref={inputRef}
                type="search"
                value={text}
                maxLength={100}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") clearSearch();
                }}
                placeholder="Search notes in this key point"
                aria-label="Search notes in this key point"
                className="w-full rounded-md border bg-background py-1.5 pl-8 pr-8 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-search-cancel-button]:hidden"
              />
              {text && (
                <button
                  type="button"
                  onClick={clearSearch}
                  aria-label="Clear search"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                >
                  <X className="size-4" aria-hidden />
                </button>
              )}
            </div>
            <div className="ml-auto flex items-center gap-2">
              {shown.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const allSelected = shown.every((n) => selectedIds.has(n.id));
                    setSelectedIds((prev) => {
                      const next = new Set(prev);
                      if (allSelected) shown.forEach((n) => next.delete(n.id));
                      else shown.forEach((n) => next.add(n.id));
                      return next;
                    });
                  }}
                  className="inline-flex items-center rounded-md border px-2.5 py-1.5 text-sm hover:bg-muted"
                >
                  {shown.every((n) => selectedIds.has(n.id)) ? "Deselect all" : "Select all"}
                </button>
              )}
              {renderExportMenu()}
              {addNote}
            </div>
          </div>

          {selectedIds.size > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/50 px-3 py-2 text-sm">
              <span className="font-medium">{selectedIds.size} selected</span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={exporting !== null}
                  onClick={() => void handleExport("markdown", { ids: [...selectedIds] })}
                  className="rounded-md border bg-background px-2.5 py-1 text-sm hover:bg-muted disabled:opacity-50"
                >
                  Export Markdown
                </button>
                <button
                  type="button"
                  disabled={exporting !== null}
                  onClick={() => void handleExport("json", { ids: [...selectedIds] })}
                  className="rounded-md border bg-background px-2.5 py-1 text-sm hover:bg-muted disabled:opacity-50"
                >
                  Export JSON
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="rounded-md px-2.5 py-1 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          <p className="text-xs text-muted-foreground" aria-live="polite">
            {countText}
          </p>

          {searchPending ? (
            <p className="text-muted-foreground">Searching…</p>
          ) : searchFailed ? (
            <p className="text-destructive">Couldn't search notes.</p>
          ) : shown.length === 0 ? (
            <div className="flex flex-col items-start gap-2 text-muted-foreground">
              <p>{`No notes match “${q}”.`}</p>
              <button
                type="button"
                onClick={clearSearch}
                className="rounded-md border px-2.5 py-1 text-sm text-foreground hover:bg-muted"
              >
                Clear search
              </button>
            </div>
          ) : (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-3">
              {shown.map((n) => {
                const selected = selectedIds.has(n.id);
                return (
                  <li
                    key={n.id}
                    className={cn(
                      "relative flex flex-col gap-2 rounded-lg border p-3 hover:bg-muted/50 has-focus-visible:ring-2 has-focus-visible:ring-ring",
                      selected && "border-primary/50 bg-accent/30",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setOpenId(n.id)}
                      className="flex min-w-0 flex-1 flex-col gap-1.5 text-left outline-none before:absolute before:inset-0 before:rounded-lg before:content-['']"
                    >
                      <span className="block truncate font-medium">{n.title}</span>
                      <span
                        className={cn(
                          "line-clamp-2 block min-h-[2.5rem] text-sm",
                          n.preview ? "text-muted-foreground" : "text-muted-foreground/70",
                        )}
                      >
                        {n.preview || "Empty note"}
                      </span>
                    </button>
                    <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                      <label className="relative z-10 inline-flex cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => toggleSelect(n.id)}
                          aria-label={`Select ${n.title || "note"}`}
                          className="size-4 cursor-pointer rounded border-input accent-primary"
                        />
                        <span>{shortDate(n.updatedAt)}</span>
                      </label>
                      <button
                        type="button"
                        aria-label={`Delete ${n.title || "note"}`}
                        onClick={() => setDeleteTarget(n)}
                        className="relative z-10 rounded-md p-1.5 hover:bg-muted hover:text-destructive"
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {deleteTarget && <DeleteNoteDialog kpId={kpId} note={deleteTarget} open onClose={() => setDeleteTarget(null)} />}
      {conflictHere && <NoteConflictDialog conflict={conflictHere} />}
    </>
  );
}
