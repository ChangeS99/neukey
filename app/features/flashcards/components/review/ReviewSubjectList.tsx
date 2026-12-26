import { useState } from "react";
import { Search, X } from "lucide-react";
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
  const [query, setQuery] = useState("");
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
  const q = query.trim().toLowerCase();
  const filtered = q ? subjects.filter((s) => s.title.toLowerCase().includes(q)) : subjects;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted-foreground">Pick a subject to review only its cards — no mixed queue across subjects.</p>
      <div className="relative w-full max-w-sm">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setQuery("");
          }}
          placeholder="Search subjects…"
          aria-label="Search subjects by name"
          className="w-full rounded-md border bg-background py-1.5 pr-8 pl-8 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Clear search"
            className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
          >
            <X className="size-4" aria-hidden />
          </button>
        )}
      </div>
      {filtered.length === 0 ? (
        <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
          No subjects match &quot;{query.trim()}&quot;.
        </p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {filtered.map((subject) => (
            <SubjectReviewRow key={subject.id} subject={subject} />
          ))}
        </ul>
      )}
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
