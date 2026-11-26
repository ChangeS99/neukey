import { useEffect, useRef, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import type { QueueItem, QueueMode, Rating, ReviewResult } from "@/lib/api/flashcards";
import { cn } from "@/lib/utils";
import { useFlashcardQueue, useUndoReview } from "../../hooks/use-flashcards";
import { ReviewCard } from "./ReviewCard";

type Props = { subjectId?: string; kpId?: string; mode?: QueueMode };

type Done = { item: QueueItem; reviewId: string; rating: Rating };

const RATING_NAMES: Record<Rating, string> = { 1: "Again", 2: "Hard", 3: "Good", 4: "Easy" };

/** Runs one review sitting: a queue of cards, one at a time, with progress, undo and a summary. */
export function ReviewSession({ subjectId, kpId, mode = "all" }: Props) {
  const queue = useFlashcardQueue({ subjectId, kpId, limit: 50, mode });
  const undo = useUndoReview();
  // Null until the first queue arrives; then the local list the session works through.
  const [pending, setPending] = useState<QueueItem[] | null>(null);
  const [done, setDone] = useState<Done[]>([]);
  const [cycle, setCycle] = useState(0);
  const [announce, setAnnounce] = useState("");
  const retried = useRef(false);
  const { data, isFetching, refetch } = queue;

  // Start from the server's queue. An empty first answer is refetched once before showing the summary.
  useEffect(() => {
    if (!data || isFetching || pending !== null) return;
    if (data.items.length === 0 && !retried.current) {
      retried.current = true;
      void refetch();
      return;
    }
    setPending(data.items);
  }, [data, isFetching, pending, refetch]);

  const onAnswered = (item: QueueItem, result: ReviewResult) => {
    setDone((d) => [...d, { item, reviewId: result.review.id, rating: result.review.rating }]);
    setPending((p) => (p ? p.filter((x) => x.cardId !== item.cardId) : p));
    setAnnounce(`Saved: ${RATING_NAMES[result.review.rating]}.`);
  };

  const onUndo = async () => {
    const last = done[done.length - 1];
    if (!last || undo.isPending) return;
    try {
      await undo.mutateAsync(last.reviewId);
      setDone((d) => d.slice(0, -1));
      setPending((p) => [last.item, ...(p ?? [])]);
      setCycle((c) => c + 1);
      setAnnounce("Undid the last review.");
    } catch {
      /* toast shown by the hook */
    }
  };

  if (queue.isError) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm">
          Couldn't load your review queue.{" "}
          <button type="button" className="underline" onClick={() => void refetch()}>
            Try again
          </button>
        </p>
      </div>
    );
  }

  if (pending === null) {
    return <p className="text-sm text-muted-foreground" role="status">Loading your cards…</p>;
  }

  const total = done.length + pending.length;
  const current = pending[0];

  if (!current) return <Summary done={done} empty={done.length === 0} mode={mode} />;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <p className="text-sm text-muted-foreground tabular-nums">
            {done.length} of {total} done · {pending.length} left
          </p>
          <div
            role="progressbar"
            aria-label="Review progress"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={done.length}
            className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
          >
            <div className="h-full bg-primary transition-[width]" style={{ width: `${total ? (done.length / total) * 100 : 0}%` }} />
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={() => void onUndo()} disabled={done.length === 0 || undo.isPending}>
          {undo.isPending ? "Undoing…" : "Undo"}
        </Button>
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {announce}
      </p>

      <ReviewCard key={`${current.cardId}-${cycle}`} item={current} onAnswered={onAnswered} />
    </div>
  );
}

const EMPTY_COPY: Record<QueueMode, { title: string; body: string }> = {
  all: { title: "Nothing due right now", body: "New cards will appear here when they are due, or when you add more." },
  due: { title: "Nothing due right now", body: "Every card here is up to date. You can still review early from the schedule." },
  new: { title: "No new cards to study", body: "Either they are all started, or today's limit of new cards is used up." },
  ahead: { title: "Nothing scheduled ahead", body: "There are no upcoming cards to review early." },
};

function Summary({ done, empty, mode }: { done: Done[]; empty: boolean; mode: QueueMode }) {
  const counts = [1, 2, 3, 4].map((r) => ({
    rating: r as Rating,
    count: done.filter((d) => d.rating === r).length,
  }));
  return (
    <section aria-labelledby="review-summary" className="flex flex-col items-center gap-4 rounded-xl border p-6 text-center sm:p-10">
      <h2 id="review-summary" className="text-lg font-semibold">
        {empty ? EMPTY_COPY[mode].title : "All caught up"}
      </h2>
      <p className="text-sm text-muted-foreground">
        {empty
          ? EMPTY_COPY[mode].body
          : `You reviewed ${done.length} ${done.length === 1 ? "card" : "cards"}.`}
      </p>
      {!empty && (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
          {counts.map((c) => (
            <div key={c.rating} className="flex items-baseline justify-center gap-1.5">
              <dt className="text-muted-foreground">{RATING_NAMES[c.rating]}</dt>
              <dd className="font-medium tabular-nums">{c.count}</dd>
            </div>
          ))}
        </dl>
      )}
      <a href="/" className={cn(buttonVariants({ variant: "outline" }), "mt-2")}>
        Back to subjects
      </a>
    </section>
  );
}
