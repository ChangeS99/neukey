import { useMemo, useState } from "react";
import { ArrowLeft, BookOpen, ChevronRight, GraduationCap } from "lucide-react";
import { withFallback } from "vike-react-query";
import { useSubjects } from "@/features/subjects/hooks/use-subjects";
import { SubjectIcon } from "@/features/subjects/components/SubjectIcon";
import { useKeyPoints } from "@/features/tree/hooks/use-key-points";
import { SUBJECT_ROOT_ID } from "@/features/tree/utility/expansion";
import type { FlashcardSchedule, QueueMode, ScheduleCard } from "@/lib/api/flashcards";
import { getDescendantIds } from "@/lib/domain/tree";
import type { KeyPoint } from "@/lib/domain/types";
import { kpHref } from "@/lib/stores/tabs";
import { cn } from "@/lib/utils";
import { FlashcardRichText } from "../FlashcardRichText";
import { useSubjectFlashcardSchedule } from "../../hooks/use-flashcards";
import { formatInterval } from "../../utility/interval";
import { computeReviewMetrics, type KpReviewMetrics } from "../../utility/review-metrics";
import { SubjectStats } from "../stats/SubjectStats";
import { ReviewGraph } from "./ReviewGraph";

type BucketId = "now" | "today" | "tomorrow" | "week" | "later";

const BUCKETS: { id: BucketId; title: string }[] = [
  { id: "now", title: "Due now" },
  { id: "today", title: "Later today" },
  { id: "tomorrow", title: "Tomorrow" },
  { id: "week", title: "This week" },
  { id: "later", title: "Later" },
];

type KpGroup = { kpId: string; kpTitle: string; cards: ScheduleCard[] };
type Bucket = { id: BucketId; title: string; count: number; groups: KpGroup[] };
type NewKp = FlashcardSchedule["newByKp"][number];

/** Start of the learner's local day `offset` days from `now`. */
function dayStart(now: Date, offset: number): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset).getTime();
}

function bucketOf(dueMs: number, now: Date): BucketId {
  if (dueMs <= now.getTime()) return "now";
  if (dueMs < dayStart(now, 1)) return "today";
  if (dueMs < dayStart(now, 2)) return "tomorrow";
  if (dueMs < dayStart(now, 7)) return "week";
  return "later";
}

/** Splits cards (ordered by dueAt) into local-day buckets, then by key point in order of next due. */
export function groupSchedule(cards: ScheduleCard[], now: Date): Bucket[] {
  const byBucket = new Map<BucketId, Map<string, KpGroup>>();
  for (const card of cards) {
    const id = bucketOf(new Date(card.dueAt).getTime(), now);
    let groups = byBucket.get(id);
    if (!groups) byBucket.set(id, (groups = new Map()));
    let group = groups.get(card.kpId);
    if (!group) groups.set(card.kpId, (group = { kpId: card.kpId, kpTitle: card.kpTitle, cards: [] }));
    group.cards.push(card);
  }
  return BUCKETS.flatMap(({ id, title }) => {
    const groups = [...(byBucket.get(id)?.values() ?? [])];
    if (groups.length === 0) return [];
    return [{ id, title, groups, count: groups.reduce((n, g) => n + g.cards.length, 0) }];
  });
}

const time = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const weekday = new Intl.DateTimeFormat(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" });
const date = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });

/** When a card is due, worded for its bucket. */
function whenLabel(iso: string, bucket: BucketId, now: Date): string {
  const d = new Date(iso);
  switch (bucket) {
    case "now": {
      const late = now.getTime() - d.getTime();
      return late < 60_000
        ? "now"
        : `${formatInterval(new Date(now.getTime() + late).toISOString(), now.getTime())} overdue`;
    }
    case "today":
    case "tomorrow":
      return time.format(d);
    case "week":
      return weekday.format(d);
    case "later":
      return `${date.format(d)} · in ${formatInterval(iso, now.getTime())}`;
  }
}

const STATE_TEXT: Record<ScheduleCard["state"], string> = {
  new: "New",
  learning: "Learning",
  review: "Review",
  relearning: "Relearning",
};

function reviewHref(subjectId: string, kpId: string, mode: QueueMode): string {
  return `/review?subject=${encodeURIComponent(subjectId)}&kp=${encodeURIComponent(kpId)}&mode=${mode}`;
}

/** Read-only revise pass over one key point's scheduled cards, in deck order. */
function kpReviseHref(subjectId: string, kpId: string): string {
  return `/review?subject=${encodeURIComponent(subjectId)}&kp=${encodeURIComponent(kpId)}&mode=revise&order=sorted`;
}

const REVIEW_LINK_TEXT: Record<Exclude<QueueMode, "all" | "revise">, { label: string; title: string }> = {
  due: { label: "Review", title: "Review the cards of this key point that are due now" },
  ahead: { label: "Review early", title: "Review the upcoming cards of this key point before they are due" },
  new: { label: "Study new", title: "Study the new cards of this key point" },
};

/** Starts a review of one key point, limited to due, upcoming or new cards. */
function KpReviewLink({
  subjectId,
  kpId,
  mode,
}: {
  subjectId: string;
  kpId: string;
  mode: Exclude<QueueMode, "all" | "revise">;
}) {
  return (
    <a
      href={reviewHref(subjectId, kpId, mode)}
      title={REVIEW_LINK_TEXT[mode].title}
      onClick={(e) => e.stopPropagation()}
      className="inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-normal hover:bg-muted"
    >
      <GraduationCap className="size-3.5" aria-hidden />
      {REVIEW_LINK_TEXT[mode].label}
    </a>
  );
}

/** Read-only revise pass over one key point's scheduled cards. */
function KpReviseLink({ subjectId, kpId }: { subjectId: string; kpId: string }) {
  return (
    <a
      href={kpReviseHref(subjectId, kpId)}
      title="Revise this key point's scheduled cards without changing due dates"
      onClick={(e) => e.stopPropagation()}
      className="inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-normal hover:bg-muted"
    >
      <BookOpen className="size-3.5" aria-hidden />
      Revise
    </a>
  );
}

function KpRow({ subjectId, group, bucket, now }: { subjectId: string; group: KpGroup; bucket: BucketId; now: Date }) {
  const next = group.cards[0];
  return (
    <details className="group rounded-md border bg-background">
      <summary className="flex cursor-pointer list-none flex-col gap-1.5 px-3 py-2 text-sm hover:bg-muted/50 [&::-webkit-details-marker]:hidden">
        <div className="flex items-center gap-2">
          <ChevronRight
            className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
            aria-hidden
          />
          <span className="min-w-0 flex-1 truncate font-medium" title={group.kpTitle}>
            {group.kpTitle}
          </span>
          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
            {group.cards.length} {group.cards.length === 1 ? "card" : "cards"}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 pl-6 text-xs">
          {next && (
            <span className="shrink-0 text-right tabular-nums text-muted-foreground">
              {bucket === "now" ? "" : "next "}
              {whenLabel(next.dueAt, bucket, now)}
            </span>
          )}
          <span className="ml-auto flex flex-wrap items-center gap-1.5">
            <KpReviewLink subjectId={subjectId} kpId={group.kpId} mode={bucket === "now" ? "due" : "ahead"} />
            <KpReviseLink subjectId={subjectId} kpId={group.kpId} />
          </span>
        </div>
      </summary>
      <div className="flex flex-col gap-1 border-t px-3 py-2">
        <ul className="flex flex-col divide-y">
          {group.cards.map((card) => (
            <li key={card.cardId} className="flex flex-col gap-0.5 py-1.5 text-sm">
              <div className="min-w-0" title={card.label || undefined}>
                {card.label ? (
                  <FlashcardRichText text={card.labelHtml || card.label} />
                ) : (
                  <span className="text-muted-foreground">(empty card)</span>
                )}
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>{STATE_TEXT[card.state]}</span>
                <span className="tabular-nums">{whenLabel(card.dueAt, bucket, now)}</span>
              </div>
            </li>
          ))}
        </ul>
        <a
          href={kpHref(subjectId, group.kpId, "flashcards")}
          className="w-fit text-xs underline text-muted-foreground hover:text-foreground"
        >
          Open key point
        </a>
      </div>
    </details>
  );
}

function ScheduleDetail({
  subjectId,
  selectedKp,
  metrics,
  buckets,
  newByKp,
  newToday,
  newTotal,
  now,
  truncated,
}: {
  subjectId: string;
  selectedKp?: KeyPoint;
  metrics?: KpReviewMetrics;
  buckets: Bucket[];
  newByKp: NewKp[];
  newToday: number;
  newTotal: number;
  now: Date;
  truncated: boolean;
}) {
  return (
    <aside className="flex min-w-0 flex-col gap-4 rounded-xl border bg-background p-4">
      {selectedKp && metrics ? (
        <header className="flex flex-col gap-2 border-b pb-3">
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Key point</p>
            <h2 className="truncate text-base font-semibold" title={selectedKp.title}>
              {selectedKp.title}
            </h2>
          </div>
          <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
            <span>
              <span className="font-medium tabular-nums text-foreground">{metrics.scheduled}</span> scheduled
            </span>
            <span aria-hidden>·</span>
            <span>
              <span className="font-medium tabular-nums text-foreground">{metrics.newCount}</span> new
            </span>
            {metrics.dueNow > 0 && (
              <>
                <span aria-hidden>·</span>
                <span>
                  <span className="font-medium tabular-nums text-primary">{metrics.dueNow}</span> due now
                </span>
              </>
            )}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            {metrics.dueNow > 0 && <KpReviewLink subjectId={subjectId} kpId={selectedKp.id} mode="due" />}
            {metrics.scheduled > metrics.dueNow && (
              <KpReviewLink subjectId={subjectId} kpId={selectedKp.id} mode="ahead" />
            )}
            {metrics.scheduled > 0 && <KpReviseLink subjectId={subjectId} kpId={selectedKp.id} />}
            {metrics.newCount > 0 && newToday > 0 && (
              <KpReviewLink subjectId={subjectId} kpId={selectedKp.id} mode="new" />
            )}
          </div>
        </header>
      ) : (
        <header className="flex flex-col gap-1 border-b pb-3">
          <h2 className="text-base font-semibold">All key points</h2>
          <p className="text-xs text-muted-foreground">Select a key point in the graph to see only its cards.</p>
        </header>
      )}

      {buckets.length === 0 && newTotal === 0 ? (
        <p className="rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground">
          {selectedKp
            ? "This key point has no flashcards yet. Add some from its Flashcards tab."
            : "This subject has no flashcards yet. Add some from a key point's Flashcards tab."}
        </p>
      ) : (
        <>
          {newTotal > 0 && (
            <section className="flex flex-col gap-2">
              <h3 className="flex items-baseline gap-2 text-sm font-semibold">
                New cards
                <span className="font-normal tabular-nums text-muted-foreground">{newTotal}</span>
              </h3>
              <p className="text-xs text-muted-foreground">
                Not studied yet.{" "}
                {newToday >= newTotal
                  ? "All of them can start today."
                  : newToday === 0
                    ? "Today's limit of new cards is used up; more unlock tomorrow."
                    : `${newToday} can start today; the rest unlock over the coming days.`}{" "}
                <a href="/settings#study-goals" className="underline hover:text-foreground">
                  Adjust daily goal
                </a>
              </p>
              <ul className="flex flex-col gap-1.5">
                {newByKp.map((k) => (
                  <li
                    key={k.kpId}
                    className="flex flex-wrap items-center gap-2 rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    <a
                      href={kpHref(subjectId, k.kpId, "flashcards")}
                      title={k.kpTitle}
                      className="min-w-0 flex-1 truncate font-medium hover:underline"
                    >
                      {k.kpTitle}
                    </a>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {k.count} {k.count === 1 ? "card" : "cards"}
                    </span>
                    {newToday > 0 && <KpReviewLink subjectId={subjectId} kpId={k.kpId} mode="new" />}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {buckets.map((bucket) => (
            <section key={bucket.id} className="flex flex-col gap-2">
              <h3 className="flex items-baseline gap-2 text-sm font-semibold">
                {bucket.title}
                <span className="font-normal tabular-nums text-muted-foreground">{bucket.count}</span>
              </h3>
              <div className="flex flex-col gap-1.5">
                {bucket.groups.map((group) => (
                  <KpRow key={group.kpId} subjectId={subjectId} group={group} bucket={bucket.id} now={now} />
                ))}
              </div>
            </section>
          ))}
        </>
      )}

      {selectedKp && (
        <a
          href={kpHref(subjectId, selectedKp.id, "flashcards")}
          className="w-fit text-xs underline text-muted-foreground hover:text-foreground"
        >
          Open key point
        </a>
      )}

      {truncated && <p className="text-xs text-muted-foreground">Only the first 2,000 cards are shown.</p>}
    </aside>
  );
}

function ScheduleBody({
  subjectId,
  subjectTitle,
  schedule,
  keyPoints,
}: {
  subjectId: string;
  subjectTitle: string;
  schedule: FlashcardSchedule;
  keyPoints: readonly KeyPoint[];
}) {
  // Fixed per render of the data so every label agrees on "now".
  const now = useMemo(() => new Date(), [schedule]);
  const metrics = useMemo(() => computeReviewMetrics(keyPoints, schedule, now), [keyPoints, schedule, now]);
  const [selectedId, setSelectedId] = useState<string>(SUBJECT_ROOT_ID);

  const selectedKp = selectedId === SUBJECT_ROOT_ID ? undefined : keyPoints.find((kp) => kp.id === selectedId);
  const activeId = selectedKp ? selectedKp.id : SUBJECT_ROOT_ID;

  const scopeIds = useMemo(
    () => (selectedKp ? new Set([selectedKp.id, ...getDescendantIds(keyPoints, selectedKp.id)]) : null),
    [selectedKp, keyPoints],
  );
  const scopedCards = useMemo(
    () => (scopeIds ? schedule.cards.filter((card) => scopeIds.has(card.kpId)) : schedule.cards),
    [schedule.cards, scopeIds],
  );
  const scopedNewByKp = useMemo(
    () => (scopeIds ? schedule.newByKp.filter((k) => scopeIds.has(k.kpId)) : schedule.newByKp),
    [schedule.newByKp, scopeIds],
  );
  const buckets = useMemo(() => groupSchedule(scopedCards, now), [scopedCards, now]);
  const newTotal = scopedNewByKp.reduce((n, k) => n + k.count, 0);

  const rootMetrics = metrics[SUBJECT_ROOT_ID];
  const globalNewTotal = schedule.newByKp.reduce((n, k) => n + k.count, 0);
  const hasAnyCards = schedule.cards.length > 0 || globalNewTotal > 0;
  const dueNow = rootMetrics.dueNow;
  const firstLater = schedule.cards.find((c) => new Date(c.dueAt).getTime() > now.getTime());

  const graph =
    keyPoints.length === 0 ? (
      <div className="flex h-[440px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground lg:h-[520px]">
        <p>This subject has no key points yet.</p>
        <a href={`/subjects/${encodeURIComponent(subjectId)}`} className="underline hover:text-foreground">
          Add key points
        </a>
      </div>
    ) : (
      <ReviewGraph
        subjectTitle={subjectTitle}
        keyPoints={keyPoints}
        metrics={metrics}
        now={now}
        selectedId={activeId}
        onSelect={setSelectedId}
      />
    );

  return (
    <div className="flex flex-col gap-4">
      {hasAnyCards && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border bg-muted/30 px-4 py-3 text-sm">
          <span>
            <span className="font-semibold tabular-nums">{dueNow}</span> due now
          </span>
          <span>
            <span className="font-semibold tabular-nums">{schedule.newToday}</span> new available today
          </span>
          {dueNow === 0 && firstLater && (
            <span className="text-muted-foreground">
              Next review in {formatInterval(firstLater.dueAt, now.getTime())}
            </span>
          )}
          <span className="ml-auto flex items-center gap-2">
            {schedule.cards.length > 0 && (
              <a
                href={`/review?subject=${encodeURIComponent(subjectId)}&mode=revise&order=sorted`}
                title="Go through this subject's scheduled cards without changing due dates"
                className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm hover:bg-muted"
              >
                <BookOpen className="size-4" aria-hidden />
                Revise
              </a>
            )}
            {(dueNow > 0 || schedule.newToday > 0) && (
              <a
                href={`/review?subject=${encodeURIComponent(subjectId)}`}
                className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground hover:bg-primary/90"
              >
                <GraduationCap className="size-4" aria-hidden />
                Start review
              </a>
            )}
          </span>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        <div className="min-w-0 lg:sticky lg:top-4">{graph}</div>
        <ScheduleDetail
          subjectId={subjectId}
          selectedKp={selectedKp}
          metrics={selectedKp ? metrics[selectedKp.id] : undefined}
          buckets={buckets}
          newByKp={scopedNewByKp}
          newToday={schedule.newToday}
          newTotal={newTotal}
          now={now}
          truncated={schedule.truncated}
        />
      </div>
    </div>
  );
}

function ScheduleData({ subjectId, subjectTitle }: { subjectId: string; subjectTitle: string }) {
  const { data, isPending, isError, refetch } = useSubjectFlashcardSchedule(subjectId);
  const { data: keyPoints } = useKeyPoints(subjectId);
  if (isPending) return <p className="text-sm text-muted-foreground">Loading the schedule…</p>;
  if (isError)
    return (
      <p className="text-sm">
        Couldn't load the schedule.{" "}
        <button type="button" className="underline" onClick={() => void refetch()}>
          Try again
        </button>
      </p>
    );
  return <ScheduleBody subjectId={subjectId} subjectTitle={subjectTitle} schedule={data} keyPoints={keyPoints} />;
}

function SubjectScheduleContent({ subjectId }: { subjectId: string }) {
  const { data: subjects } = useSubjects();
  const [view, setView] = useState<"schedule" | "stats">("schedule");
  const subject = subjects.find((s) => s.id === subjectId);
  if (!subject) {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="text-xl font-semibold">Subject not found</h1>
        <a href="/" className="text-sm underline">
          Back to your subjects
        </a>
      </div>
    );
  }
  return (
    <div className={cn("mx-auto flex w-full flex-col gap-4", view === "schedule" ? "max-w-5xl" : "max-w-3xl")}>
      <a
        href={`/subjects/${encodeURIComponent(subjectId)}`}
        className="-ml-1.5 inline-flex w-fit items-center gap-1.5 rounded-md px-1.5 py-1 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Back to subject
      </a>
      <header className="flex items-center gap-3">
        <SubjectIcon emoji={subject.emoji} color={subject.color} className="size-7" />
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">{subject.title}</h1>
          <p className="text-sm text-muted-foreground">Reviews</p>
        </div>
        <div role="tablist" aria-label="View" className="ml-auto flex shrink-0 rounded-md border p-0.5 text-sm">
          {(["schedule", "stats"] as const).map((v) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              onClick={() => setView(v)}
              className={`rounded px-3 py-1 ${view === v ? "bg-muted font-medium" : "text-muted-foreground hover:text-foreground"}`}
            >
              {v === "schedule" ? "Schedule" : "Stats"}
            </button>
          ))}
        </div>
      </header>
      {view === "schedule" ? (
        <ScheduleData subjectId={subjectId} subjectTitle={subject.title} />
      ) : (
        <SubjectStats subjectId={subjectId} />
      )}
    </div>
  );
}

/** What is due in a subject and when the rest comes up, mapped on the key-point graph and grouped by day. */
export const SubjectSchedule = withFallback(
  SubjectScheduleContent,
  () => <p className="text-sm text-muted-foreground">Loading subject…</p>,
  ({ retry }) => (
    <p className="text-sm">
      Couldn't load this subject.{" "}
      <button type="button" className="underline" onClick={() => retry()}>
        Try again
      </button>
    </p>
  ),
);
