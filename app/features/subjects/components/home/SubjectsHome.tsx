import { withFallback } from "vike-react-query";
import { useUiStore } from "@/lib/stores/ui";
import { useRecentKeyPoints } from "../../hooks/use-recent-key-points";
import { useSubjects } from "../../hooks/use-subjects";
import { NewSubjectCard } from "./NewSubjectCard";
import { RecentKeyPoints } from "./RecentKeyPoints";
import { ResumeCard } from "./ResumeCard";
import { SubjectCard } from "../SubjectCard";

function SubjectsHomeContent() {
  const search = useUiStore((s) => s.search)
    .trim()
    .toLowerCase();
  const { data: allSubjects } = useSubjects();
  const { data: recent } = useRecentKeyPoints();
  const resume = recent[0];
  const colors = Object.fromEntries(allSubjects.map((s) => [s.id, s.color]));

  const subjects = search
    ? allSubjects.filter(
        (s) => s.title.toLowerCase().includes(search) || s.topTopics.some((t) => t.toLowerCase().includes(search)),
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
        <h2 className="text-base font-medium">Subjects</h2>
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
          <p className="text-sm text-muted-foreground">No subjects match your search.</p>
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
