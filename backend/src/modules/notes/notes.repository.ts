import type { Note, NoteSearchRow } from "./notes.dto";

export interface NotesRepository {
  /** Notes of a key point, newest first. With `q`, only those whose title or text contains it (case-insensitive). */
  listByKp(userId: string, kpId: string, q?: string): Promise<Note[]>;
  /** Notes in a subject whose title or text contains `q` (case-insensitive), newest first. */
  search(userId: string, subjectId: string, q: string, limit: number): Promise<NoteSearchRow[]>;
  /** Number of notes per key point, for every key point in a subject that has any. */
  countByKp(userId: string, subjectId: string): Promise<Record<string, number>>;
  findForUser(userId: string, id: string): Promise<Note | null>;
  create(input: {
    userId: string;
    kpId: string;
    title: string;
    content: Record<string, unknown> | null;
    contentText: string;
  }): Promise<Note>;
  /** Saves only if the stored version equals `expectedVersion`; returns null otherwise. Bumps the version. */
  updateIfVersion(
    userId: string,
    id: string,
    expectedVersion: number,
    patch: { title: string; content: Record<string, unknown>; contentText: string },
  ): Promise<Note | null>;
  delete(userId: string, id: string): Promise<boolean>;
}
