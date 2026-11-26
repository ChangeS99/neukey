import { useMemo, useState } from "react";
import { GraduationCap } from "lucide-react";
import type { FlashcardStats } from "@/lib/api/flashcards";
import { kpHref } from "@/lib/stores/tabs";
import { useSubjectFlashcardStats } from "../../hooks/use-flashcards";

const DAY_MS = 86_400_000;

/** YYYY-MM-DD read and shifted as a UTC date, so local DST never moves a day. */
function shiftDay(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

function weekday(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay();
}

const dayLabel = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const monthLabel = new Intl.DateTimeFormat(undefined, { month: "short", timeZone: "UTC" });

function formatDay(day: string): string {
  return dayLabel.format(new Date(`${day}T00:00:00Z`));
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString()} ${n === 1 ? one : many}`;
}

function formatSeconds(ms: number): string {
  const s = ms / 1000;
  return s < 10 ? `${s.toFixed(1)}s` : `${Math.round(s)}s`;
}

function formatMinutes(ms: number): string {
  const min = Math.round(ms / 60_000);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${min % 60} min`;
}

function percent(x: number): string {
  return `${Math.round(x * 100)}%`;
}

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-md border bg-background px-3 py-2.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-xl font-semibold tabular-nums">{value}</span>
      {note && <span className="text-xs text-muted-foreground">{note}</span>}
    </div>
  );
}

function Section({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="flex items-baseline gap-2 text-sm font-semibold">
        {title}
        {aside && <span className="text-xs font-normal text-muted-foreground">{aside}</span>}
      </h2>
      {children}
    </section>
  );
}

/** Opacity steps of the primary color; 0 is the empty cell. */
const LEVEL_CLASS = ["bg-muted", "bg-primary/25", "bg-primary/50", "bg-primary/75", "bg-primary"];

function level(reviews: number, max: number): number {
  if (reviews <= 0 || max <= 0) return 0;
  return Math.min(4, Math.max(1, Math.ceil((reviews / max) * 4)));
}

/** Starts the heatmap scrolled to the latest week, so today is visible on narrow screens. */
function scrollToEnd(el: HTMLDivElement | null) {
  if (el) el.scrollLeft = el.scrollWidth;
}

/** A year of review days as weeks (columns) of Sunday..Saturday cells, ending with today's week. */
function Heatmap({ stats }: { stats: FlashcardStats }) {
  const [hover, setHover] = useState<string | null>(null);
  const byDay = useMemo(() => new Map(stats.days.map((d) => [d.date, d])), [stats.days]);
  const weeks = useMemo(() => {
    const lastSunday = shiftDay(stats.today, -weekday(stats.today));
    const first = shiftDay(lastSunday, -52 * 7);
    return Array.from({ length: 53 }, (_, w) => Array.from({ length: 7 }, (_, d) => shiftDay(first, w * 7 + d)));
  }, [stats.today]);
  const max = useMemo(() => {
    // The 95th percentile keeps one huge day from washing out the rest.
    const sorted = stats.days.map((d) => d.reviews).sort((a, b) => a - b);
    return sorted[Math.floor((sorted.length - 1) * 0.95)] ?? 0;
  }, [stats.days]);

  const shown = hover ? byDay.get(hover) : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <div ref={scrollToEnd} className="overflow-x-auto pb-1">
        <div className="flex w-max gap-[3px]" onMouseLeave={() => setHover(null)}>
          {weeks.map((week, w) => {
            const firstOfMonth = week.find((d) => d.endsWith("-01"));
            return (
              <div key={week[0]} className="flex flex-col gap-[3px]">
                <span className="h-3 text-[10px] leading-3 text-muted-foreground">
                  {firstOfMonth && w < 52 ? monthLabel.format(new Date(`${firstOfMonth}T00:00:00Z`)) : ""}
                </span>
                {week.map((day) => {
                  const future = day > stats.today;
                  const reviews = byDay.get(day)?.reviews ?? 0;
                  return (
                    <div
                      key={day}
                      aria-label={future ? undefined : `${formatDay(day)}: ${plural(reviews, "review")}`}
                      onMouseEnter={() => setHover(future ? null : day)}
                      className={`size-[11px] rounded-[2px] ${future ? "bg-transparent" : LEVEL_CLASS[level(reviews, max)]} ${
                        day === hover ? "ring-1 ring-foreground" : ""
                      }`}
                    />
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="min-h-4 flex-1 tabular-nums">
          {hover
            ? `${formatDay(hover)}: ${plural(shown?.reviews ?? 0, "review")}${
                shown && shown.reviews > 0 ? `, ${shown.again} again, ${formatMinutes(shown.timeMs)}` : ""
              }`
            : `${plural(stats.days.length, "day")} with reviews in the last year`}
        </span>
        <span className="flex items-center gap-1">
          Less
          {LEVEL_CLASS.map((c) => (
            <span key={c} className={`size-[11px] rounded-[2px] ${c}`} />
          ))}
          More
        </span>
      </div>
    </div>
  );
}

/** Horizontal bars for parts of a whole, one row per part, all in one color so the labels carry identity. */
function BarRows({ rows }: { rows: { label: string; value: number; note?: string }[] }) {
  const total = rows.reduce((n, r) => n + r.value, 0);
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="flex flex-col gap-1.5">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[7rem_1fr_5.5rem] items-center gap-3 text-sm">
          <span className="truncate" title={r.note}>
            {r.label}
          </span>
          <span className="h-2 rounded-full bg-muted">
            <span
              className="block h-full rounded-full bg-primary"
              style={{ width: r.value > 0 ? `max(4px, ${(r.value / max) * 100}%)` : 0 }}
            />
          </span>
          <span className="text-right tabular-nums text-muted-foreground">
            {r.value.toLocaleString()}
            {total > 0 && <span className="ml-1.5 text-xs">{percent(r.value / total)}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Forecast({ stats }: { stats: FlashcardStats }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...stats.forecast.map((d) => d.due));
  const total = stats.forecast.reduce((n, d) => n + d.due, 0);
  const week = stats.forecast.slice(0, 7).reduce((n, d) => n + d.due, 0);
  const shown = hover === null ? null : stats.forecast[hover];

  if (total === 0) {
    return <p className="text-sm text-muted-foreground">Nothing scheduled in the next 30 days.</p>;
  }
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex gap-2">
        <div className="flex h-28 flex-col justify-between text-right text-[10px] tabular-nums text-muted-foreground">
          <span>{max}</span>
          <span>0</span>
        </div>
        <div className="relative flex h-28 flex-1 items-end gap-[2px] border-b" onMouseLeave={() => setHover(null)}>
          {stats.forecast.map((d, i) => (
            <div
              key={d.date}
              className="flex h-full flex-1 items-end"
              onMouseEnter={() => setHover(i)}
              aria-label={`${formatDay(d.date)}: ${plural(d.due, "card")} due`}
            >
              <div
                className={`w-full rounded-t-[3px] ${i === hover ? "bg-foreground" : "bg-primary"}`}
                style={{ height: d.due > 0 ? `max(2px, ${(d.due / max) * 100}%)` : 0 }}
              />
            </div>
          ))}
        </div>
      </div>
      <div className="flex justify-between pl-6 text-[10px] text-muted-foreground">
        <span>Today</span>
        <span>{formatDay(stats.forecast[stats.forecast.length - 1]!.date)}</span>
      </div>
      <p className="min-h-4 text-xs tabular-nums text-muted-foreground">
        {shown
          ? `${forecastDay(shown.date, stats.today)}: ${plural(shown.due, "card")} due`
          : `${plural(week, "card")} due in the next 7 days, ${total.toLocaleString()} in 30`}
      </p>
    </div>
  );
}

function forecastDay(day: string, today: string): string {
  if (day === today) return "Today (with overdue)";
  if (day === shiftDay(today, 1)) return "Tomorrow";
  return formatDay(day);
}

function StatsBody({ subjectId, stats }: { subjectId: string; stats: FlashcardStats }) {
  const { recent, cards, streak } = stats;
  const todayRow = stats.days.find((d) => d.date === stats.today);
  const totalCards = cards.new + cards.learning + cards.review + cards.relearning + cards.suspended;

  if (totalCards === 0) {
    return (
      <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
        This subject has no flashcards yet. Add some from a key point's Flashcards tab.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Tile
          label="Today"
          value={(todayRow?.reviews ?? 0).toLocaleString()}
          note={todayRow ? formatMinutes(todayRow.timeMs) : "No reviews yet"}
        />
        <Tile label="Streak" value={plural(streak.current, "day")} note={`Longest ${plural(streak.longest, "day")}`} />
        <Tile
          label="Retention, 30 days"
          value={recent.retention === null ? "–" : percent(recent.retention)}
          note={recent.retention === null ? "No review cards answered" : `Of ${plural(recent.retentionSample, "answer")}`}
        />
        <Tile
          label="Time per card"
          value={recent.reviews > 0 ? formatSeconds(recent.timeMs / recent.reviews) : "–"}
          note={`${plural(recent.reviews, "review")} in 30 days`}
        />
      </div>

      <Section title="Activity" aside="Reviews per day">
        <Heatmap stats={stats} />
      </Section>

      <Section title="Due forecast" aside="Next 30 days">
        <Forecast stats={stats} />
      </Section>

      <div className="grid gap-6 sm:grid-cols-2">
        <Section title="Answers" aside="Last 30 days">
          {recent.reviews === 0 ? (
            <p className="text-sm text-muted-foreground">No reviews in the last 30 days.</p>
          ) : (
            <BarRows
              rows={[
                { label: "Again", value: recent.ratings["1"] },
                { label: "Hard", value: recent.ratings["2"] },
                { label: "Good", value: recent.ratings["3"] },
                { label: "Easy", value: recent.ratings["4"] },
              ]}
            />
          )}
        </Section>
        <Section title="Cards" aside={plural(totalCards, "card")}>
          <BarRows
            rows={[
              { label: "New", value: cards.new },
              { label: "Learning", value: cards.learning + cards.relearning, note: `${cards.relearning} relearning` },
              { label: "Young", value: cards.review - cards.mature, note: "In review, interval under 21 days" },
              { label: "Mature", value: cards.mature, note: "Interval of 21 days or more" },
              { label: "Suspended", value: cards.suspended },
            ]}
          />
        </Section>
      </div>

      <Section title="Weakest key points" aside="Lowest pass rate, last 90 days">
        {stats.weakKps.length === 0 ? (
          <p className="text-sm text-muted-foreground">Not enough reviews yet. Key points show here after 5 answers.</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {stats.weakKps.map((k) => (
              <li key={k.kpId} className="flex items-center gap-3 rounded-md border bg-background px-3 py-2 text-sm">
                <a href={kpHref(subjectId, k.kpId, "flashcards")} className="min-w-0 flex-1 truncate font-medium hover:underline">
                  {k.kpTitle}
                </a>
                <span className="shrink-0 tabular-nums">{percent(k.passRate)}</span>
                <span className="w-24 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                  of {plural(k.reviews, "answer")}
                </span>
                <a
                  href={`/review?subject=${encodeURIComponent(subjectId)}&kp=${encodeURIComponent(k.kpId)}`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                  title="Review this key point's due and new cards"
                >
                  <GraduationCap className="size-3.5" aria-hidden />
                  Review
                </a>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

/** Review statistics for a subject: activity, forecast, answers, card maturity and weak spots. */
export function SubjectStats({ subjectId }: { subjectId: string }) {
  const { data, isPending, isError, refetch } = useSubjectFlashcardStats(subjectId);
  if (isPending) return <p className="text-sm text-muted-foreground">Loading stats…</p>;
  if (isError)
    return (
      <p className="text-sm">
        Couldn't load the stats.{" "}
        <button type="button" className="underline" onClick={() => void refetch()}>
          Try again
        </button>
      </p>
    );
  return <StatsBody subjectId={subjectId} stats={data} />;
}
