import type { SubjectSummary } from "@/lib/domain/types";
import { SubjectIcon } from "./SubjectIcon";
import { SubjectMenu } from "./SubjectMenu";

export function SubjectCard({ subject }: { subject: SubjectSummary }) {
  return (
    <div className="relative">
      <a
        href={`/subjects/${subject.id}`}
        className="flex h-full flex-col gap-3 rounded-xl border bg-card p-4 transition-colors hover:border-primary/40 hover:shadow-sm"
      >
        <div className="flex items-center gap-3">
          <SubjectIcon emoji={subject.emoji} color={subject.color} />
          <div className="min-w-0 pr-6">
            <p className="truncate text-[15px] font-medium leading-tight" title={subject.title}>
              {subject.title}
            </p>
            <p className="text-xs text-muted-foreground">{subject.lastOpenedAt}</p>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          {subject.keyPointCount} {subject.keyPointCount === 1 ? "key point" : "key points"} · {subject.noteCount}{" "}
          {subject.noteCount === 1 ? "note" : "notes"}
        </p>
        <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground" title={subject.topTopics.join(", ")}>
          {subject.topTopics.join(", ")}
        </p>
      </a>
      <SubjectMenu subject={subject} className="absolute right-2 top-2" />
    </div>
  );
}
