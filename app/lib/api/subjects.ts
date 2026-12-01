import { api } from "./client";
import { unwrap } from "./envelope";

export type ApiSubject = {
  id: string;
  userId: string;
  title: string;
  emoji: string | null;
  color: string | null;
  createdAt: string;
};

/** Optional look of a subject. On update, null clears the value. */
export type SubjectAppearance = { emoji?: string | null; color?: string | null };

/** What the list endpoint returns: the subject plus counts for its card. */
export type ApiSubjectSummary = ApiSubject & { keyPointCount: number; noteCount: number; topTopics: string[] };

export type SubjectExportFormat = "json" | "markdown";

function parseDownloadFilename(header: string | null, fallback: string): string {
  const match = header?.match(/filename="([^"]+)"/);
  return match?.[1] || fallback;
}

export const subjectsApi = {
  list: () => unwrap<ApiSubjectSummary[]>(api.get("subjects")),
  get: (id: string) => unwrap<ApiSubject>(api.get(`subjects/${id}`)),
  create: (input: { title: string } & SubjectAppearance) => unwrap<ApiSubject>(api.post("subjects", { json: input })),
  update: (id: string, patch: { title?: string } & SubjectAppearance) => unwrap<ApiSubject>(api.patch(`subjects/${id}`, { json: patch })),
  remove: (id: string) => api.delete(`subjects/${id}`),
  exportFile: async (id: string, format: SubjectExportFormat): Promise<{ blob: Blob; filename: string }> => {
    const res = await api.get(`subjects/${id}/export`, { searchParams: { format } });
    const fallback = format === "json" ? "subject.json" : "subject.md";
    const filename = parseDownloadFilename(res.headers.get("content-disposition"), fallback);
    return { blob: await res.blob(), filename };
  },
};
