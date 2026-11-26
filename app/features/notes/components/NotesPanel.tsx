import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { usePageContext } from "vike-react/usePageContext";
import { ArrowLeft, FileText, Plus, Search, Trash2, X } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import type { Note } from "@/lib/api";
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
  const conflict = useNoteConflict((s) => s.conflict);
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

  return (
    <>
      {open ? (
        <div className="flex max-w-3xl flex-col gap-3">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setOpenId(null)}
              className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="size-4" aria-hidden />
              All notes
            </button>
            <button
              type="button"
              onClick={() => setDeleteTarget(open)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm text-muted-foreground hover:bg-muted hover:text-destructive"
            >
              <Trash2 className="size-4" aria-hidden />
              Delete
            </button>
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
            <div className="ml-auto">{addNote}</div>
          </div>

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
              {shown.map((n) => (
                <li
                  key={n.id}
                  className="relative flex flex-col gap-2 rounded-lg border p-3 hover:bg-muted/50 has-focus-visible:ring-2 has-focus-visible:ring-ring"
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
                    <span>{shortDate(n.updatedAt)}</span>
                    <button
                      type="button"
                      aria-label={`Delete ${n.title || "note"}`}
                      onClick={() => setDeleteTarget(n)}
                      className="relative rounded-md p-1.5 hover:bg-muted hover:text-destructive"
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {deleteTarget && <DeleteNoteDialog kpId={kpId} note={deleteTarget} open onClose={() => setDeleteTarget(null)} />}
      {conflictHere && <NoteConflictDialog conflict={conflictHere} />}
    </>
  );
}
