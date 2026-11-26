import { and, desc, eq, sql } from "drizzle-orm";
import type { Cradle } from "@/container/cradle";
import type { Database } from "@/database/client";
import { keyPoints } from "../key-points/key-points.schema";
import type { Note, NoteSearchRow } from "./notes.dto";
import type { NotesRepository } from "./notes.repository";
import { notes } from "./notes.schema";

export class DrizzleNotesRepository implements NotesRepository {
  private readonly db: Database;

  constructor({ db }: Pick<Cradle, "db">) {
    this.db = db;
  }

  listByKp(userId: string, kpId: string, q?: string): Promise<Note[]> {
    const filter = q === undefined ? sql`true` : this.matchesText(q);
    return this.db
      .select()
      .from(notes)
      .where(and(eq(notes.userId, userId), eq(notes.kpId, kpId), filter))
      .orderBy(desc(notes.updatedAt));
  }

  search(userId: string, subjectId: string, q: string, limit: number): Promise<NoteSearchRow[]> {
    return this.db
      .select({
        id: notes.id,
        kpId: notes.kpId,
        kpTitle: keyPoints.title,
        title: notes.title,
        contentText: notes.contentText,
        updatedAt: notes.updatedAt,
      })
      .from(notes)
      .innerJoin(keyPoints, eq(keyPoints.id, notes.kpId))
      .where(and(eq(notes.userId, userId), eq(keyPoints.subjectId, subjectId), this.matchesText(q)))
      .orderBy(desc(notes.updatedAt))
      .limit(limit);
  }

  /** Title or text contains `q`, case-insensitively. LIKE wildcards in `q` match literally. */
  private matchesText(q: string) {
    const pattern = `%${q.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
    return sql`(${notes.title} ILIKE ${pattern} ESCAPE '\\' OR ${notes.contentText} ILIKE ${pattern} ESCAPE '\\')`;
  }

  async countByKp(userId: string, subjectId: string): Promise<Record<string, number>> {
    const rows = await this.db
      .select({ kpId: notes.kpId, n: sql<number>`count(*)::int` })
      .from(notes)
      .innerJoin(keyPoints, eq(keyPoints.id, notes.kpId))
      .where(and(eq(notes.userId, userId), eq(keyPoints.subjectId, subjectId)))
      .groupBy(notes.kpId);
    return Object.fromEntries(rows.map((r) => [r.kpId, r.n]));
  }

  async findForUser(userId: string, id: string): Promise<Note | null> {
    const [row] = await this.db.select().from(notes).where(and(eq(notes.id, id), eq(notes.userId, userId)));
    return row ?? null;
  }

  async create(input: {
    userId: string;
    kpId: string;
    title: string;
    content: Record<string, unknown> | null;
    contentText: string;
  }): Promise<Note> {
    const [row] = await this.db.insert(notes).values(input).returning();
    return row!;
  }

  async updateIfVersion(
    userId: string,
    id: string,
    expectedVersion: number,
    patch: { title: string; content: Record<string, unknown>; contentText: string },
  ): Promise<Note | null> {
    const [row] = await this.db
      .update(notes)
      .set({ ...patch, version: sql`${notes.version} + 1`, updatedAt: new Date() })
      .where(and(eq(notes.id, id), eq(notes.userId, userId), eq(notes.version, expectedVersion)))
      .returning();
    return row ?? null;
  }

  async delete(userId: string, id: string): Promise<boolean> {
    const rows = await this.db
      .delete(notes)
      .where(and(eq(notes.id, id), eq(notes.userId, userId)))
      .returning({ id: notes.id });
    return rows.length > 0;
  }
}
