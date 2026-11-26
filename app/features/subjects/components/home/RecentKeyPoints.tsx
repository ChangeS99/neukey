import { Circle, Link2, StickyNote } from "lucide-react";
import type { RecentKeyPoint, SubjectColor } from "@/lib/domain/types";
import { kpHref } from "@/lib/stores/tabs";
import { subjectColorClasses, subjectColorFor } from "../../utility/subject-colors";

export function RecentKeyPoints({
  items,
  colors,
}: {
  items: RecentKeyPoint[];
  colors: Record<string, SubjectColor>;
}) {
  return (
    <ul className="divide-y rounded-xl border bg-card">
      {items.map((kp) => {
        const color = colors[kp.subjectId] ?? subjectColorFor(kp.subjectId);
        return (
        <li key={kp.id}>
          <a
            href={kpHref(kp.subjectId, kp.id, "notes")}
            className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-accent/60"
          >
            <Circle className={`size-2 fill-current shrink-0 ${subjectColorClasses[color].dot}`} aria-hidden />
            <span className="min-w-0 flex-1 text-sm">
              {kp.title}
              <span className="text-xs text-muted-foreground"> in {kp.path.join(" / ")}</span>
            </span>
            <span
              className={`hidden shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium md:inline-flex ${subjectColorClasses[color].pill}`}
            >
              {kp.subjectTitle}
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs text-muted-foreground">
              {kp.linkCount > 0 ? (
                <>
                  <Link2 className="size-3.5" aria-hidden />
                  {kp.linkCount} {kp.linkCount === 1 ? "link" : "links"}
                </>
              ) : (
                <>
                  <StickyNote className="size-3.5" aria-hidden />
                  {kp.noteCount} {kp.noteCount === 1 ? "note" : "notes"}
                </>
              )}
            </span>
            <span className="hidden w-20 text-right sm:block text-xs text-muted-foreground">{kp.editedAt}</span>
          </a>
        </li>
        );
      })}
    </ul>
  );
}
