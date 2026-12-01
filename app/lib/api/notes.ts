import { api } from "./client";
import { unwrap } from "./envelope";

/** Tiptap/ProseMirror document JSON. Kept opaque so this file stays DOM-free. */
export type NoteContent = Record<string, unknown>;

export type Note = {
  id: string;
  kpId: string;
  title: string;
  content: NoteContent | null;
  /** About 160 characters of plain text from the body; empty when the note has no text. */
  preview: string;
  /** Bumped by the server on every save; sent back to detect edits made elsewhere. */
  version: number;
  createdAt: string;
  updatedAt: string;
};

export type SaveNoteInput = { title: string; content: NoteContent; version: number };
export type NoteExportFormat = "markdown" | "json";

function parseDownloadFilename(header: string | null, fallback: string): string {
  const match = header?.match(/filename="([^"]+)"/);
  return match?.[1] || fallback;
}

async function fetchNoteExport(
  path: string,
  format: NoteExportFormat,
  ids?: string[],
): Promise<{ blob: Blob; filename: string }> {
  const searchParams: Record<string, string> = { format };
  if (ids && ids.length > 0) searchParams.ids = ids.join(",");
  const res = await api.get(path, { searchParams });
  const fallback = format === "json" ? "notes.json" : "notes.md";
  const filename = parseDownloadFilename(res.headers.get("content-disposition"), fallback);
  return { blob: await res.blob(), filename };
}

export const notesApi = {
  /** All notes of a key point, or only those whose title or body contains `q` (case-insensitive). */
  listByKp: (kpId: string, q?: string) =>
    unwrap<Note[]>(api.get(`key-points/${kpId}/notes`, q ? { searchParams: { q } } : {})),
  create: (kpId: string, title = "Untitled note") =>
    unwrap<Note>(api.post(`key-points/${kpId}/notes`, { json: { title } })),
  save: (id: string, input: SaveNoteInput) => unwrap<Note>(api.put(`notes/${id}`, { json: input })),
  remove: (id: string) => api.delete(`notes/${id}`),
  exportByKp: (kpId: string, format: NoteExportFormat, ids?: string[]) =>
    fetchNoteExport(`key-points/${kpId}/notes/export`, format, ids),
  exportOne: (id: string, format: NoteExportFormat) => fetchNoteExport(`notes/${id}/export`, format),
};
