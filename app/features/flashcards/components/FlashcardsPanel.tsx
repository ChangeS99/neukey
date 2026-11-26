import { useEffect, useRef, useState } from "react";
import { Layers, Plus, Sparkles } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { buttonVariants } from "@/components/ui/button";
import type { Draft, Flashcard } from "@/lib/api/flashcards";
import { cn } from "@/lib/utils";
import { useKpFlashcards, useSubjectFlashcardCounts } from "../hooks/use-flashcards";
import { DeleteFlashcardDialog } from "./DeleteFlashcardDialog";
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
  const newButtonRef = useRef<HTMLButtonElement>(null);
  const generateButtonRef = useRef<HTMLButtonElement>(null);
  const opener = useRef<Opener | null>(null);
  const due = counts?.byKp[kpId]?.due ?? 0;
  const reviewHref = `/review?subject=${encodeURIComponent(subjectId)}&kp=${encodeURIComponent(kpId)}`;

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
          {due > 0 && (
            <a href={reviewHref} className={buttonVariants({ variant: "outline", size: "sm" })}>
              Review {due} due
            </a>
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
        <ul className="flex flex-col gap-2" aria-label="Flashcards">
          {data.map((f) => (
            <FlashcardRow
              key={f.id}
              flashcard={f}
              onEdit={() => openEditor(f, "new")}
              onDelete={() => setDeletingId(f.id)}
            />
          ))}
        </ul>
      )}

      <DeleteFlashcardDialog flashcardId={deletingId} onClose={() => setDeletingId(null)} />
    </section>
  );
}
