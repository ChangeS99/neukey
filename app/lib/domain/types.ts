import type { ApiKeyPoint, ApiRecentKeyPoint, ApiSubjectSummary } from "@/lib/api";

export type KeyPoint = ApiKeyPoint;

export type KeyPointNode = KeyPoint & { children: KeyPointNode[] };

export type SubjectColor = "blue" | "green" | "amber" | "purple" | "rose" | "slate" | "teal" | "orange";

/** A subject card: the API summary plus display-only fields. */
export type SubjectSummary = ApiSubjectSummary & {
  color: SubjectColor;
  lastOpenedAt: string;
};

/** A recent key point with `editedAt` turned into "2h ago" text. */
export type RecentKeyPoint = Omit<ApiRecentKeyPoint, "editedAt"> & { editedAt: string };
