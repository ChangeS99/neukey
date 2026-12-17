import { useEffect, useRef, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { QueueItem, QueueOrder } from "@/lib/api/flashcards";
import { useFlashcardQueue } from "../../hooks/use-flashcards";
import { ExplainSidebar } from "./ExplainSidebar";
import { ReviewCard } from "./ReviewCard";

type Props = { subjectId?: string; kpId?: string; order: QueueOrder };

const ORDER_LABEL: Record<QueueOrder, string> = { due: "Due order", sorted: "Sorted", random: "Shuffled" };

function shuffled(items: QueueItem[]): QueueItem[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}

/** Read-only pass through a subject's/key point's scheduled cards: reveal and move on, nothing is rated or rescheduled. */
export function ReviseSession({ subjectId, kpId, order }: Props) {
  const queue = useFlashcardQueue({ subjectId, kpId, limit: 200, mode: "revise", order });
  const [items, setItems] = useState<QueueItem[] | null>(null);
  const [index, setIndex] = useState(0);
  const [finished, setFinished] = useState(false);
  const [explainOpen, setExplainOpen] = useState(false);
  const retried = useRef(false);
  const { data, isFetching, refetch } = queue;

  useEffect(() => {
    if (!data || isFetching || items !== null) return;
    if (data.items.length === 0 && !retried.current) {
      retried.current = true;
      void refetch();
      return;
    }
    setItems(data.items);
  }, [data, isFetching, items, refetch]);

  useEffect(() => setExplainOpen(false), [index]);

  if (queue.isError) {
    return (
      <p className="text-sm">
        Couldn't load your cards to revise.{" "}
        <button type="button" className="underline" onClick={() => void refetch()}>
          Try again
        </button>
      </p>
    );
  }

  if (items === null) {
    return (
      <p className="text-sm text-muted-foreground" role="status">
        Loading your cards…
      </p>
    );
  }

  const scheduleHref = subjectId ? `/subjects/${encodeURIComponent(subjectId)}/reviews` : null;

  if (items.length === 0) {
    return (
      <section className="flex flex-col items-center gap-4 rounded-xl border p-6 text-center sm:p-10">
        <h2 className="text-lg font-semibold">No scheduled cards to revise</h2>
        <p className="text-sm text-muted-foreground">Revise covers cards you have already started studying. New cards appear here once you review them.</p>
        {scheduleHref && (
          <a href={scheduleHref} className={cn(buttonVariants({ variant: "outline" }), "mt-2")}>
            Back to schedule
          </a>
        )}
      </section>
    );
  }

  const restart = () => {
    if (order === "random") setItems((prev) => (prev ? shuffled(prev) : prev));
    setIndex(0);
    setFinished(false);
  };

  if (finished) {
    return (
      <section className="flex flex-col items-center gap-4 rounded-xl border p-6 text-center sm:p-10">
        <h2 className="text-lg font-semibold">Finished revising</h2>
        <p className="text-sm text-muted-foreground">
          You went through {items.length} {items.length === 1 ? "card" : "cards"}. Nothing was rated, so due dates are unchanged.
        </p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <Button variant="outline" onClick={restart}>
            Revise again
          </Button>
          {scheduleHref && <a href={scheduleHref} className={cn(buttonVariants({ variant: "outline" }))}>Back to schedule</a>}
          <a href="/" className={cn(buttonVariants())}>
            Back to subjects
          </a>
        </div>
      </section>
    );
  }

  const current = items[index]!;

  return (
    <div className={cn("mx-auto flex w-full flex-col gap-4", explainOpen ? "max-w-6xl" : "max-w-2xl")}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground tabular-nums">
          Card {index + 1} of {items.length} · {ORDER_LABEL[order]}
        </p>
        <Button variant="outline" size="sm" onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0}>
          Previous
        </Button>
      </div>
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <div className="min-w-0 flex-1">
          <ReviewCard
            key={`${current.cardId}-${index}`}
            item={current}
            readOnly
            onNext={() => {
              if (index < items.length - 1) setIndex(index + 1);
              else setFinished(true);
            }}
            nextLabel={index === items.length - 1 ? "Finish" : "Next card"}
            onExplain={() => setExplainOpen((v) => !v)}
            explaining={explainOpen}
          />
        </div>
        <ExplainSidebar
          item={current}
          open={explainOpen}
          onClose={() => setExplainOpen(false)}
          onNotesSaved={(flashcardId, notes) =>
            setItems((prev) => (prev ? prev.map((x) => (x.flashcardId === flashcardId ? { ...x, notes } : x)) : prev))
          }
        />
      </div>
    </div>
  );
}
