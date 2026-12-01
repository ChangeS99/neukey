import { z } from "zod";

const content = z.record(z.string(), z.unknown());

export const createNoteDto = z.object({
  title: z.string().trim().max(200).optional(),
  content: content.nullable().optional(),
});
export type CreateNoteDto = z.infer<typeof createNoteDto>;

export const updateNoteDto = z.object({
  title: z.string().trim().min(1).max(200),
  content,
  /** The version the client last loaded. A stale version is rejected with 409. */
  version: z.number().int().min(1),
});
export type UpdateNoteDto = z.infer<typeof updateNoteDto>;

/** Optional search text for a key point's notes. Blank means no filter. */
export const listNotesQuery = z.object({
  q: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((v) => (v ? v : undefined)),
});
export type ListNotesQuery = z.infer<typeof listNotesQuery>;

export const searchNotesQuery = z.object({
  q: z.string().trim().min(2).max(100),
  /** Missing or non-numeric means the default; out-of-range values are clamped. */
  limit: z
    .string()
    .optional()
    .transform((v) => {
      const n = Number.parseInt(v ?? "", 10);
      return Number.isNaN(n) ? 20 : Math.min(50, Math.max(1, n));
    }),
});
export type SearchNotesQuery = z.infer<typeof searchNotesQuery>;

/** A matching row as the repository returns it, with the full text for the service to cut a snippet from. */
export type NoteSearchRow = {
  id: string;
  kpId: string;
  kpTitle: string;
  title: string;
  contentText: string;
  updatedAt: Date;
};

export type NoteSearchResult = Omit<NoteSearchRow, "contentText"> & { snippet: string };

export type Note = {
  id: string;
  userId: string;
  kpId: string;
  title: string;
  content: Record<string, unknown> | null;
  contentText: string;
  version: number;
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
};

/** A note as the API returns it: the full text is replaced by a short preview. */
export type NoteView = Omit<Note, "contentText"> & { preview: string };

const uuidListSchema = z.array(z.string().uuid()).max(200);

export const exportNotesQueryDto = z.object({
  format: z
    .enum(["markdown", "md", "json"])
    .default("markdown")
    .transform((f): "markdown" | "json" => (f === "md" ? "markdown" : f)),
  ids: z
    .string()
    .optional()
    .transform((raw) => {
      if (!raw || raw.trim() === "") return undefined;
      return uuidListSchema.parse(raw.split(",").map((s) => s.trim()).filter(Boolean));
    }),
});
export type NoteExportFormat = z.infer<typeof exportNotesQueryDto>["format"];
