import { withFallback } from "vike-react-query";
import { SubjectIcon } from "@/features/subjects/components/SubjectIcon";
import { useSubjects } from "@/features/subjects/hooks/use-subjects";
import type { SubjectSummary } from "@/lib/domain/types";
import { useSubjectFlashcardCounts } from "../../hooks/use-flashcards";
import { SubjectReviewButton, SubjectScheduleLink } from "../ReviewLinks";

/** One subject on the review landing page: open the subject, or review/schedule just its cards. */
function SubjectReviewRow({ subject }: { subject: SubjectSummary }) {
  const { data } = useSubjectFlashcardCounts(subject.id);
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-md border bg-background px-3 py-2 text-sm">
      <SubjectIcon emoji={subject.emoji} color={subject.color} className="size-7" />
      <a
        href={`/subjects/${encodeURIComponent(subject.id)}`}
        className="min-w-0 flex-1 truncate font-medium hover:underline"
        title={subject.title}
      >
        {subject.title}
      </a>
      <span className="shrink-0 text-xs tabular-nums text-muted-foreground sm:text-sm">
        {data ? `${data.due} due · ${data.new} new · ${data.total} total` : "Loading counts…"}
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        <SubjectScheduleLink subjectId={subject.id} />
        <SubjectReviewButton subjectId={subject.id} />
      </span>
    </li>
  );
}

function ReviewSubjectListContent() {
  const { data: subjects } = useSubjects();
  if (subjects.length === 0) {
    return (
      <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
        No subjects yet.{" "}
        <a href="/" className="underline hover:text-foreground">
          Create one from your subjects
        </a>{" "}
        to start reviewing.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted-foreground">Pick a subject to review only its cards — no mixed queue across subjects.</p>
      <ul className="flex flex-col gap-1.5">
        {subjects.map((subject) => (
          <SubjectReviewRow key={subject.id} subject={subject} />
        ))}
      </ul>
    </div>
  );
}

/** Subject-wise landing for bare /review: choose a subject, then review it from its row or its own page. */
export const ReviewSubjectList = withFallback(
  ReviewSubjectListContent,
  () => <p className="text-sm text-muted-foreground">Loading your subjects…</p>,
  ({ retry }) => (
    <p className="text-sm">
      Couldn't load your subjects.{" "}
      <button type="button" className="underline" onClick={() => retry()}>
        Try again
      </button>
    </p>
  ),
);
