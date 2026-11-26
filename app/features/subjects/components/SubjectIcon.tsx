import { BookOpen } from "lucide-react";
import type { SubjectColor } from "@/lib/domain/types";
import { subjectColorClasses } from "../utility/subject-colors";

type SubjectIconProps = {
  emoji: string | null;
  color: SubjectColor;
  /** Tile size in Tailwind units, e.g. "size-8". */
  className?: string;
};

/** Coloured tile showing the subject's emoji, or a book when it has none. */
export function SubjectIcon({ emoji, color, className = "size-8" }: SubjectIconProps) {
  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-lg ${subjectColorClasses[color].icon} ${className}`}
      aria-hidden
    >
      {emoji ? <span className="text-base leading-none">{emoji}</span> : <BookOpen className="size-4" />}
    </div>
  );
}
