import { ArrowLeft, CalendarClock } from "lucide-react";
import { usePageContext } from "vike-react/usePageContext";
import { ReviewSession } from "@/features/flashcards/components/review/ReviewSession";
import { ReviewSubjectList } from "@/features/flashcards/components/review/ReviewSubjectList";
import type { QueueMode } from "@/lib/api/flashcards";
import { kpHref } from "@/lib/stores/tabs";

const MODE_TEXT: Record<QueueMode, string | null> = {
  all: null,
  due: "Due now",
  new: "New cards",
  ahead: "Studying ahead",
};

function parseMode(value: string | undefined): QueueMode {
  return value === "due" || value === "new" || value === "ahead" ? value : "all";
}

/** Review at /review?subject=…&kp=…&mode=…; without a subject it lists subjects to pick from instead of mixing them. */
export default function Page() {
  const { urlParsed } = usePageContext();
  const subjectId = urlParsed.search.subject || undefined;
  const kpId = urlParsed.search.kp || undefined;
  const mode = parseMode(urlParsed.search.mode);

  const back =
    subjectId && kpId
      ? { href: kpHref(subjectId, kpId, "flashcards"), label: "Back to key point" }
      : subjectId
        ? { href: `/subjects/${encodeURIComponent(subjectId)}`, label: "Back to subject" }
        : { href: "/", label: "Back to subjects" };

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4">
      <a
        href={back.href}
        className="-ml-1.5 inline-flex w-fit items-center gap-1.5 rounded-md px-1.5 py-1 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {back.label}
      </a>
      <header className="flex items-center gap-3">
        <h1 className="text-xl font-semibold">Review</h1>
        <p className="text-sm text-muted-foreground">
          {kpId ? "This key point" : subjectId ? "This subject" : "Pick a subject"}
          {(subjectId || kpId) && MODE_TEXT[mode] && ` · ${MODE_TEXT[mode]}`}
        </p>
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
      {subjectId || kpId ? (
        <ReviewSession key={mode} subjectId={subjectId} kpId={kpId} mode={mode} />
      ) : (
        <ReviewSubjectList />
      )}
    </div>
  );
}
