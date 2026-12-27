import { ArrowLeft, CalendarClock } from "lucide-react";
import { usePageContext } from "vike-react/usePageContext";
import { withFallback } from "vike-react-query";
import { SubjectIcon } from "@/features/subjects/components/SubjectIcon";
import { useSubjects } from "@/features/subjects/hooks/use-subjects";
import { ReviseSession } from "@/features/flashcards/components/review/ReviseSession";
import { ReviewSession } from "@/features/flashcards/components/review/ReviewSession";
import { ReviewSubjectList } from "@/features/flashcards/components/review/ReviewSubjectList";
import type { QueueMode, QueueOrder } from "@/lib/api/flashcards";
import { cn } from "@/lib/utils";
import { kpHref } from "@/lib/stores/tabs";

function ReviewSubjectContent({ subjectId }: { subjectId: string }) {
  const { data: subjects } = useSubjects();
  const subject = subjects.find((s) => s.id === subjectId);
  if (!subject) return <>This subject</>;
  return (
    <>
      <SubjectIcon emoji={subject.emoji} color={subject.color} className="size-6" />
      <span className="min-w-0 truncate">{subject.title}</span>
    </>
  );
}

const ReviewSubject = withFallback(
  ReviewSubjectContent,
  () => <>Loading subject…</>,
  () => <>This subject</>,
);

const MODE_TEXT: Record<QueueMode, string | null> = {
  all: null,
  due: "Due now",
  new: "New cards",
  ahead: "Studying ahead",
  revise: "Revising",
};

function parseMode(value: string | undefined): QueueMode {
  return value === "due" || value === "new" || value === "ahead" || value === "revise" ? value : "all";
}

/** Cards arrive in due-date order unless sorted/shuffled is picked; revise defaults to sorted deck order. */
function parseOrder(value: string | undefined, mode: QueueMode): QueueOrder {
  if (value === "sorted" || value === "random") return value;
  if (value === "due") return mode === "revise" ? "sorted" : "due";
  return mode === "revise" ? "sorted" : "due";
}

const ORDER_OPTIONS: { value: QueueOrder; label: string }[] = [
  { value: "due", label: "Due order" },
  { value: "sorted", label: "Sorted" },
  { value: "random", label: "Shuffled" },
];

/** Review at /review?subject=…&kp=…&mode=…&order=…; without a subject it lists subjects to pick from instead of mixing them. */
export default function Page() {
  const { urlParsed } = usePageContext();
  const subjectId = urlParsed.search.subject || undefined;
  const kpId = urlParsed.search.kp || undefined;
  const mode = parseMode(urlParsed.search.mode);
  const order = parseOrder(urlParsed.search.order, mode);
  const inSession = Boolean(subjectId || kpId);

  const back =
    subjectId && kpId
      ? { href: kpHref(subjectId, kpId, "flashcards"), label: "Back to key point" }
      : subjectId && mode === "revise"
        ? { href: `/subjects/${encodeURIComponent(subjectId)}/reviews`, label: "Back to schedule" }
        : subjectId
          ? { href: `/subjects/${encodeURIComponent(subjectId)}`, label: "Back to subject" }
          : { href: "/", label: "Back to subjects" };

  const orderHref = (next: QueueOrder) => {
    const params = new URLSearchParams();
    if (subjectId) params.set("subject", subjectId);
    if (kpId) params.set("kp", kpId);
    params.set("mode", mode);
    params.set("order", next);
    return `/review?${params.toString()}`;
  };

  const orderOptions = mode === "revise" ? ORDER_OPTIONS.filter((o) => o.value !== "due") : ORDER_OPTIONS;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4">
      <a
        href={back.href}
        className="-ml-1.5 inline-flex w-fit items-center gap-1.5 rounded-md px-1.5 py-1 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {back.label}
      </a>
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h1 className="text-xl font-semibold">{mode === "revise" ? "Revise" : "Review"}</h1>
        <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm text-muted-foreground">
          {subjectId ? <ReviewSubject subjectId={subjectId} /> : <span>{kpId ? "This key point" : "Pick a subject"}</span>}
          {subjectId && kpId && <span>· This key point</span>}
          {inSession && MODE_TEXT[mode] && <span>· {MODE_TEXT[mode]}</span>}
        </div>
        {subjectId && (
          <a
            href={`/subjects/${encodeURIComponent(subjectId)}/reviews`}
            className="ml-auto inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <CalendarClock className="size-4" aria-hidden />
            Schedule
          </a>
        )}
      </header>
      {inSession && (
        <div role="group" aria-label="Card order" className="flex w-fit max-w-full rounded-md border p-0.5 text-sm">
          {orderOptions.map((o) => (
            <a
              key={o.value}
              href={orderHref(o.value)}
              aria-pressed={order === o.value}
              className={cn("rounded px-3 py-1", order === o.value ? "bg-muted font-medium" : "text-muted-foreground hover:text-foreground")}
            >
              {o.label}
            </a>
          ))}
        </div>
      )}
      {!inSession ? (
        <ReviewSubjectList />
      ) : mode === "revise" ? (
        <ReviseSession key={`revise-${order}`} subjectId={subjectId} kpId={kpId} order={order} />
      ) : (
        <ReviewSession key={`${mode}-${order}`} subjectId={subjectId} kpId={kpId} mode={mode} order={order} />
      )}
    </div>
  );
}
