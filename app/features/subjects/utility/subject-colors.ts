import type { SubjectColor } from "@/lib/domain/types";

export const subjectColorClasses: Record<SubjectColor, { icon: string; dot: string; pill: string }> = {
  blue: {
    icon: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
    dot: "text-blue-600 dark:text-blue-400",
    pill: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  },
  green: {
    icon: "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300",
    dot: "text-green-600 dark:text-green-400",
    pill: "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300",
  },
  amber: {
    icon: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
    dot: "text-amber-600 dark:text-amber-400",
    pill: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  },
  purple: {
    icon: "bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300",
    dot: "text-purple-600 dark:text-purple-400",
    pill: "bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300",
  },
  rose: {
    icon: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
    dot: "text-rose-600 dark:text-rose-400",
    pill: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
  },
  slate: {
    icon: "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
    dot: "text-slate-600 dark:text-slate-400",
    pill: "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  },
  teal: {
    icon: "bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300",
    dot: "text-teal-600 dark:text-teal-400",
    pill: "bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300",
  },
  orange: {
    icon: "bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300",
    dot: "text-orange-600 dark:text-orange-400",
    pill: "bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300",
  },
};

/** Swatch fill for the colour picker. */
export const subjectColorSwatch: Record<SubjectColor, string> = {
  blue: "bg-blue-500",
  green: "bg-green-500",
  amber: "bg-amber-500",
  purple: "bg-purple-500",
  rose: "bg-rose-500",
  slate: "bg-slate-500",
  teal: "bg-teal-500",
  orange: "bg-orange-500",
};

export const SUBJECT_COLORS = Object.keys(subjectColorClasses) as SubjectColor[];

export const asSubjectColor = (value: string | null): SubjectColor | null =>
  value && value in subjectColorClasses ? (value as SubjectColor) : null;

/** A stable colour per subject, so a subject keeps its colour without storing one. */
export function subjectColorFor(id: string): SubjectColor {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return SUBJECT_COLORS.slice(0, 5)[h % 5]!;
}
