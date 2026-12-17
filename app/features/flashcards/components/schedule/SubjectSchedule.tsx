import { useMemo, useState } from "react";
import { ArrowLeft, BookOpen, ChevronRight, GraduationCap } from "lucide-react";
import { withFallback } from "vike-react-query";
import { useSubjects } from "@/features/subjects/hooks/use-subjects";
import { SubjectIcon } from "@/features/subjects/components/SubjectIcon";
import type { FlashcardSchedule, QueueMode, ScheduleCard } from "@/lib/api/flashcards";
import { kpHref } from "@/lib/stores/tabs";
import { FlashcardRichText } from "../FlashcardRichText";
import { useSubjectFlashcardSchedule } from "../../hooks/use-flashcards";
import { formatInterval } from "../../utility/interval";
import { SubjectStats } from "../stats/SubjectStats";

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
      return late < 60_000 ? "now" : `${formatInterval(new Date(now.getTime() + late).toISOString(), now.getTime())} overdue`;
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
function KpReviewLink({ subjectId, kpId, mode }: { subjectId: string; kpId: string; mode: Exclude<QueueMode, "all" | "revise"> }) {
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

function KpRow({
  subjectId,
  group,
  bucket,
  now,
}: {
  subjectId: string;
  group: KpGroup;
  bucket: BucketId;
  now: Date;
}) {
  const next = group.cards[0];
  return (
    <details className="group rounded-md border bg-background">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-1.5 px-3 py-2 text-sm hover:bg-muted/50 sm:flex-nowrap [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />
        <span className="min-w-0 flex-1 truncate font-medium">{group.kpTitle}</span>
        <div className="flex w-full items-center justify-between gap-2 pl-6 text-xs sm:w-auto sm:justify-end sm:pl-0 sm:text-sm">
          <span className="shrink-0 tabular-nums text-muted-foreground">
            {group.cards.length} {group.cards.length === 1 ? "card" : "cards"}
          </span>
          {next && (
            <span className="shrink-0 text-right text-xs tabular-nums text-muted-foreground sm:w-32">
              {bucket === "now" ? "" : "next "}
              {whenLabel(next.dueAt, bucket, now)}
            </span>
          )}
          <KpReviewLink subjectId={subjectId} kpId={group.kpId} mode={bucket === "now" ? "due" : "ahead"} />
          <a
            href={kpReviseHref(subjectId, group.kpId)}
            title="Revise this key point's scheduled cards without changing due dates"
            onClick={(e) => e.stopPropagation()}
            className="inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-normal hover:bg-muted"
          >
            <BookOpen className="size-3.5" aria-hidden />
            Revise
          </a>
        </div>
      </summary>
      <div className="flex flex-col gap-1 border-t px-3 py-2">
        <ul className="flex flex-col divide-y">
          {group.cards.map((card) => (
            <li key={card.cardId} className="flex items-start gap-3 py-1.5 text-sm">
              <div className="min-w-0 flex-1" title={card.label || undefined}>
                {card.label ? (
                  <FlashcardRichText text={card.labelHtml || card.label} />
                ) : (
                  <span className="text-muted-foreground">(empty card)</span>
                )}
              </div>
              <span className="shrink-0 text-xs text-muted-foreground">{STATE_TEXT[card.state]}</span>
              <span className="w-28 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                {whenLabel(card.dueAt, bucket, now)}
              </span>
            </li>
          ))}
        </ul>
        <a href={kpHref(subjectId, group.kpId, "flashcards")} className="w-fit text-xs underline text-muted-foreground hover:text-foreground">
          Open key point
        </a>
      </div>
    </details>
  );
}

function ScheduleBody({ subjectId, schedule }: { subjectId: string; schedule: FlashcardSchedule }) {
  // Fixed per render of the data so every label agrees on "now".
  const now = useMemo(() => new Date(), [schedule]);
  const buckets = useMemo(() => groupSchedule(schedule.cards, now), [schedule, now]);
  const newTotal = schedule.newByKp.reduce((n, k) => n + k.count, 0);

  if (schedule.cards.length === 0 && newTotal === 0) {
    return (
      <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
        This subject has no flashcards yet. Add some from a key point's Flashcards tab.
      </p>
    );
  }

  const dueNow = buckets.find((b) => b.id === "now")?.count ?? 0;
  const firstLater = schedule.cards.find((c) => new Date(c.dueAt).getTime() > now.getTime());

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border bg-muted/30 px-4 py-3 text-sm">
        <span>
          <span className="font-semibold tabular-nums">{dueNow}</span> due now
        </span>
        <span>
          <span className="font-semibold tabular-nums">{schedule.newToday}</span> new available today
        </span>
        {dueNow === 0 && firstLater && (
          <span className="text-muted-foreground">Next review in {formatInterval(firstLater.dueAt, now.getTime())}</span>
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

      {buckets.map((bucket) => (
        <section key={bucket.id} className="flex flex-col gap-2">
          <h2 className="flex items-baseline gap-2 text-sm font-semibold">
            {bucket.title}
            <span className="font-normal tabular-nums text-muted-foreground">{bucket.count}</span>
          </h2>
          <div className="flex flex-col gap-1.5">
            {bucket.groups.map((group) => (
              <KpRow key={group.kpId} subjectId={subjectId} group={group} bucket={bucket.id} now={now} />
            ))}
          </div>
        </section>
      ))}

      {newTotal > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="flex items-baseline gap-2 text-sm font-semibold">
            New cards
            <span className="font-normal tabular-nums text-muted-foreground">{newTotal}</span>
          </h2>
          <p className="text-xs text-muted-foreground">
            Not studied yet.{" "}
            {schedule.newToday >= newTotal
              ? "All of them can start today."
              : schedule.newToday === 0
                ? "Today's limit of new cards is used up; more unlock tomorrow."
                : `${schedule.newToday} can start today; the rest unlock over the coming days.`}{" "}
            <a href="/settings#study-goals" className="underline hover:text-foreground">
              Adjust daily goal
            </a>
          </p>
          <ul className="flex flex-col gap-1.5">
            {schedule.newByKp.map((k) => (
              <li key={k.kpId} className="flex items-center gap-2 rounded-md border bg-background px-3 py-2 text-sm">
                <a href={kpHref(subjectId, k.kpId, "flashcards")} className="min-w-0 flex-1 truncate font-medium hover:underline">
                  {k.kpTitle}
                </a>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  {k.count} {k.count === 1 ? "card" : "cards"}
                </span>
                {schedule.newToday > 0 && <KpReviewLink subjectId={subjectId} kpId={k.kpId} mode="new" />}
              </li>
            ))}
          </ul>
        </section>
      )}

      {schedule.truncated && (
        <p className="text-xs text-muted-foreground">Only the first 2,000 cards are shown.</p>
      )}
    </div>
  );
}

function ScheduleData({ subjectId }: { subjectId: string }) {
  const { data, isPending, isError, refetch } = useSubjectFlashcardSchedule(subjectId);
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
  return <ScheduleBody subjectId={subjectId} schedule={data} />;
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
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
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
      {view === "schedule" ? <ScheduleData subjectId={subjectId} /> : <SubjectStats subjectId={subjectId} />}
    </div>
  );
}

/** What is due in a subject and when the rest comes up, grouped by day and key point. */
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
