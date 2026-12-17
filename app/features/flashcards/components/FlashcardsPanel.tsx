import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Download, Layers, Plus, Search, Sparkles, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/EmptyState";
import { Button, buttonVariants } from "@/components/ui/button";
import { errorMessage, flashcardsApi, type Flashcard, type FlashcardExportFormat } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useKpFlashcards, useReorderFlashcards, useSubjectFlashcardCounts } from "../hooks/use-flashcards";
import { flashcardSearchText } from "../utility/flashcard-types";
import { BulkDeleteFlashcardsDialog, DeleteFlashcardDialog } from "./DeleteFlashcardDialog";
import { FlashcardEditor } from "./FlashcardEditor";
import { FlashcardGenerator } from "./FlashcardGenerator";
import { FlashcardRow } from "./FlashcardRow";

type Props = { subjectId: string; kpId: string };

type View =
  | { kind: "list" }
  | { kind: "editor"; flashcard: Flashcard | null }
  | { kind: "generator" };

/** Which header button opened the current view, so focus can return to it. */
type Opener = "new" | "generate";

/** Flashcards for one key point: list, create, generate, edit, suspend, delete, and a link into review. */
export function FlashcardsPanel({ subjectId, kpId }: Props) {
  const { data, isPending, isError, refetch } = useKpFlashcards(kpId);
  const { data: counts } = useSubjectFlashcardCounts(subjectId);
  const [view, setView] = useState<View>({ kind: "list" });
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [bulkDeletingIds, setBulkDeletingIds] = useState<string[] | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [exporting, setExporting] = useState<FlashcardExportFormat | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const newButtonRef = useRef<HTMLButtonElement>(null);
  const generateButtonRef = useRef<HTMLButtonElement>(null);
  const opener = useRef<Opener | null>(null);
  const due = counts?.byKp[kpId]?.due ?? 0;
  const reviewHref = `/review?subject=${encodeURIComponent(subjectId)}&kp=${encodeURIComponent(kpId)}`;
  const reviseHref = `${reviewHref}&mode=revise&order=sorted`;
  const reorder = useReorderFlashcards(kpId);

  /** Swap a flashcard with its neighbour in the full deck order (search filtering does not affect positions). */
  const moveFlashcard = (id: string, direction: "up" | "down") => {
    if (!data || reorder.isPending) return;
    const ids = data.map((f) => f.id);
    const i = ids.indexOf(id);
    const j = direction === "up" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    reorder.mutate(ids);
  };

  const filtered = useMemo(() => {
    const list = data ?? [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((f) => flashcardSearchText(f.type, f.content).includes(q));
  }, [data, searchQuery]);

  // Drop selections that no longer exist after deletions or KP switches.
  useEffect(() => {
    if (!data) return;
    const valid = new Set(data.map((f) => f.id));
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const next = new Set([...prev].filter((id) => valid.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [data]);

  // Close export dropdown on outside click or Escape.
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

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allFilteredSelected = filtered.length > 0 && filtered.every((f) => selectedIds.has(f.id));
  const toggleSelectAllFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        filtered.forEach((f) => next.delete(f.id));
      } else {
        filtered.forEach((f) => next.add(f.id));
      }
      return next;
    });
  };

  const handleExport = async (format: FlashcardExportFormat, ids?: string[]) => {
    setExportMenuOpen(false);
    setExporting(format);
    try {
      const { blob, filename } = await flashcardsApi.exportFile(kpId, format, ids);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(await errorMessage(err, "Could not export flashcards"));
    } finally {
      setExporting(null);
    }
  };

  // After a sub-view closes, its opener button is back in the DOM; return focus to it.
  useEffect(() => {
    if (view.kind !== "list" || !opener.current) return;
    (opener.current === "generate" ? generateButtonRef : newButtonRef).current?.focus();
    opener.current = null;
  }, [view.kind]);

  const openEditor = (flashcard: Flashcard | null, from: Opener) => {
    opener.current = from;
    setView({ kind: "editor", flashcard });
  };

  const openGenerator = (from: Opener) => {
    opener.current = from;
    setView({ kind: "generator" });
  };

  const backToList = () => setView({ kind: "list" });

  if (view.kind === "editor") {
    return <FlashcardEditor kpId={kpId} flashcard={view.flashcard} onClose={backToList} />;
  }

  if (view.kind === "generator") {
    return <FlashcardGenerator kpId={kpId} onClose={backToList} />;
  }

  return (
    <section aria-labelledby={`fc-heading-${kpId}`} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`fc-heading-${kpId}`} className="text-sm font-medium">
          Flashcards
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          {data && data.length > 0 && (
            <a
              href={reviseHref}
              title="Go through this key point's scheduled cards without changing due dates"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-1.5")}
            >
              <BookOpen className="size-4" aria-hidden />
              Revise
            </a>
          )}
          {due > 0 && (
            <a href={reviewHref} className={buttonVariants({ variant: "outline", size: "sm" })}>
              Review {due} due
            </a>
          )}
          {data && data.length > 0 && (
            <div ref={exportMenuRef} className="relative">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={exporting !== null}
                aria-haspopup="menu"
                aria-expanded={exportMenuOpen}
                onClick={() => setExportMenuOpen((v) => !v)}
                className="gap-1.5"
              >
                <Download className="size-4" aria-hidden />
                Export
              </Button>
              {exportMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 z-50 mt-1 flex w-44 flex-col gap-0.5 rounded-md border bg-background p-1 shadow-md"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleExport("anki")}
                    className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-muted"
                  >
                    Export Anki (.txt)
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleExport("json")}
                    className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-muted"
                  >
                    Export JSON
                  </button>
                </div>
              )}
            </div>
          )}
          <button
            ref={generateButtonRef}
            type="button"
            onClick={() => openGenerator("generate")}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-1.5")}
          >
            <Sparkles className="size-4" aria-hidden />
            Generate
          </button>
          <button
            ref={newButtonRef}
            type="button"
            onClick={() => openEditor(null, "new")}
            className={cn(buttonVariants({ size: "sm" }), "gap-1.5")}
          >
            <Plus className="size-4" aria-hidden />
            New flashcard
          </button>
        </div>
      </div>

      {isPending ? (
        <div className="flex flex-col gap-2" aria-label="Loading flashcards" aria-busy="true">
          <div className="h-16 w-full animate-pulse rounded-xl bg-muted" />
          <div className="h-16 w-full animate-pulse rounded-xl bg-muted" />
        </div>
      ) : isError ? (
        <p className="text-sm">
          Couldn't load flashcards.{" "}
          <button type="button" className="underline" onClick={() => void refetch()}>
            Try again
          </button>
        </p>
      ) : data.length === 0 ? (
        <EmptyState
          icon={Layers}
          headline="No flashcards yet"
          body="Turn what you're learning into cards you review on a schedule."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => openGenerator("generate")}
                className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-1.5")}
              >
                <Sparkles className="size-4" aria-hidden />
                Generate
              </button>
              <button
                type="button"
                onClick={() => openEditor(null, "new")}
                className={buttonVariants({ size: "sm" })}
              >
                New flashcard
              </button>
            </div>
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[180px] flex-1">
              <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search flashcards…"
                aria-label="Search flashcards"
                className="h-9 w-full rounded-md border bg-background pr-8 pl-8 text-sm outline-none focus:ring-2 focus:ring-ring/50"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery("")}
                  className="absolute top-2 right-2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                >
                  <X className="size-4" aria-hidden />
                </button>
              )}
            </div>
            {filtered.length > 0 && (
              <Button type="button" variant="outline" size="sm" onClick={toggleSelectAllFiltered}>
                {allFilteredSelected ? "Deselect all" : "Select all"}
              </Button>
            )}
          </div>

          {selectedIds.size > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/50 px-3 py-2 text-sm">
              <span className="font-medium">{selectedIds.size} selected</span>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={exporting !== null}
                  onClick={() => void handleExport("anki", [...selectedIds])}
                >
                  Export Anki
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={exporting !== null}
                  onClick={() => void handleExport("json", [...selectedIds])}
                >
                  Export JSON
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => setBulkDeletingIds([...selectedIds])}
                  className="gap-1"
                >
                  <Trash2 className="size-3.5" aria-hidden />
                  Delete
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => setSelectedIds(new Set())}>
                  Clear
                </Button>
              </div>
            </div>
          )}

          {filtered.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No flashcards match "{searchQuery}".
            </p>
          ) : (
            <ul className="flex flex-col gap-2" aria-label="Flashcards">
              {filtered.map((f) => {
                const deckIndex = data.findIndex((x) => x.id === f.id);
                return (
                  <FlashcardRow
                    key={f.id}
                    flashcard={f}
                    selected={selectedIds.has(f.id)}
                    onToggleSelect={() => toggleSelect(f.id)}
                    onEdit={() => openEditor(f, "new")}
                    onDelete={() => setDeletingId(f.id)}
                    onMoveUp={deckIndex > 0 && !reorder.isPending ? () => moveFlashcard(f.id, "up") : undefined}
                    onMoveDown={deckIndex >= 0 && deckIndex < data.length - 1 && !reorder.isPending ? () => moveFlashcard(f.id, "down") : undefined}
                  />
                );
              })}
            </ul>
          )}
        </div>
      )}

      <DeleteFlashcardDialog flashcardId={deletingId} onClose={() => setDeletingId(null)} />
      <BulkDeleteFlashcardsDialog
        ids={bulkDeletingIds}
        onClose={() => setBulkDeletingIds(null)}
        onDeleted={() => setSelectedIds(new Set())}
      />
    </section>
  );
}
