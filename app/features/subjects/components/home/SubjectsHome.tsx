import { Search, X } from "lucide-react";
import { withFallback } from "vike-react-query";
import { useUiStore } from "@/lib/stores/ui";
import { useRecentKeyPoints } from "../../hooks/use-recent-key-points";
import { useSubjects } from "../../hooks/use-subjects";
import { NewSubjectCard } from "./NewSubjectCard";
import { RecentKeyPoints } from "./RecentKeyPoints";
import { ResumeCard } from "./ResumeCard";
import { SubjectCard } from "../SubjectCard";

function SubjectsHomeContent() {
  const search = useUiStore((s) => s.search);
  const setSearch = useUiStore((s) => s.setSearch);
  const query = search.trim();
  const q = query.toLowerCase();
  const { data: allSubjects } = useSubjects();
  const { data: recent } = useRecentKeyPoints();
  const resume = recent[0];
  const colors = Object.fromEntries(allSubjects.map((s) => [s.id, s.color]));

  const subjects = q
    ? allSubjects.filter(
        (s) => s.title.toLowerCase().includes(q) || s.topTopics.some((t) => t.toLowerCase().includes(q)),
      )
    : allSubjects;

  const keyPointTotal = allSubjects.reduce((n, s) => n + s.keyPointCount, 0);
  const noteTotal = allSubjects.reduce((n, s) => n + s.noteCount, 0);

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-semibold">Your knowledge map</h1>
        <p className="text-sm text-muted-foreground">
          {allSubjects.length} {allSubjects.length === 1 ? "subject" : "subjects"}, {keyPointTotal}{" "}
          {keyPointTotal === 1 ? "key point" : "key points"}, {noteTotal} {noteTotal === 1 ? "note" : "notes"}
        </p>
      </header>

      {resume && <ResumeCard subjectId={resume.subjectId} kpId={resume.id} path={[...resume.path, resume.title]} />}

      <section className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-medium">Subjects</h2>
          {allSubjects.length > 0 && (
            <div className="relative w-full max-w-sm">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setSearch("");
                }}
                placeholder="Search subjects…"
                aria-label="Search subjects by name"
                className="w-full rounded-md border bg-background py-1.5 pr-8 pl-8 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-search-cancel-button]:hidden"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                >
                  <X className="size-4" aria-hidden />
                </button>
              )}
            </div>
          )}
        </div>
        {allSubjects.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No subjects yet. Create your first one to start mapping what you know.
          </p>
        )}
        <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3">
          {subjects.map((subject) => (
            <SubjectCard key={subject.id} subject={subject} />
          ))}
          <NewSubjectCard />
        </div>
        {allSubjects.length > 0 && subjects.length === 0 && (
          <p className="text-sm text-muted-foreground">No subjects match &quot;{query}&quot;.</p>
        )}
      </section>

      <section className="flex flex-col gap-2.5">
        <h2 className="text-base font-medium">Recently edited key points</h2>
        {recent.length > 0 ? (
          <RecentKeyPoints items={recent} colors={colors} />
        ) : (
          <p className="text-sm text-muted-foreground">Key points you add notes to show up here.</p>
        )}
      </section>
    </div>
  );
}

export const SubjectsHome = withFallback(
  SubjectsHomeContent,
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
