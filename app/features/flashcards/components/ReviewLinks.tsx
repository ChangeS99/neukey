import { CalendarClock, GraduationCap } from "lucide-react";
import { cn } from "@/lib/utils";
import { useFlashcardQueue, useSubjectFlashcardCounts } from "../hooks/use-flashcards";

const badge = (n: number) => (n > 99 ? "99+" : String(n));

/** TopBar link to review everything that is due, with the total as a badge. */
export function TopBarReviewLink() {
  // limit 1 keeps the payload small; only dueCount is needed here.
  const { data } = useFlashcardQueue({ limit: 1 });
  const due = data?.dueCount ?? 0;
  return (
    <a
      href="/review"
      aria-label={due > 0 ? `Review, ${due} due` : "Review"}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-md border bg-background px-2.5 py-1.5 text-sm whitespace-nowrap hover:bg-accent sm:px-3"
    >
      <GraduationCap className="size-4" aria-hidden />
      <span className="hidden sm:inline">Review</span>
      {due > 0 && (
        <span
          aria-hidden
          className={cn("rounded-full bg-primary px-1.5 text-[11px] leading-4 tabular-nums text-primary-foreground")}
        >
          {badge(due)}
        </span>
      )}
    </a>
  );
}

/** Subject header button: review this subject's due cards. */
export function SubjectReviewButton({ subjectId }: { subjectId: string }) {
  const { data } = useSubjectFlashcardCounts(subjectId);
  const due = data?.due ?? 0;
  return (
    <a
      href={`/review?subject=${encodeURIComponent(subjectId)}`}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-md border bg-background px-2.5 py-1.5 text-sm whitespace-nowrap hover:bg-accent"
    >
      <GraduationCap className="size-4" aria-hidden />
      Review
      {due > 0 && (
        <span className="rounded-full bg-primary px-1.5 text-[11px] leading-4 tabular-nums text-primary-foreground">
          {badge(due)}
        </span>
      )}
    </a>
  );
}

/** Subject header link to the subject's review schedule. */
export function SubjectScheduleLink({ subjectId }: { subjectId: string }) {
  return (
    <a
      href={`/subjects/${encodeURIComponent(subjectId)}/reviews`}
      aria-label="Review schedule"
      title="Review schedule"
      className="inline-flex shrink-0 items-center gap-1.5 rounded-md border bg-background px-2.5 py-1.5 text-sm whitespace-nowrap hover:bg-accent"
    >
      <CalendarClock className="size-4" aria-hidden />
      <span className="hidden sm:inline">Schedule</span>
    </a>
  );
}
