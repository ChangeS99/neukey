import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { keyPoints } from "../key-points/key-points.schema";
import { notes } from "../notes/notes.schema";
import type { Cradle } from "@/container/cradle";
import type { Database } from "@/database/client";
import type { CreateSubjectDto, Subject, SubjectSummary, UpdateSubjectDto } from "./subjects.dto";
import type { SubjectsRepository } from "./subjects.repository";
import { subjects } from "./subjects.schema";

export class DrizzleSubjectsRepository implements SubjectsRepository {
  private readonly db: Database;

  constructor({ db }: Pick<Cradle, "db">) {
    this.db = db;
  }

  listByUser(userId: string): Promise<Subject[]> {
    return this.db.select().from(subjects).where(eq(subjects.userId, userId)).orderBy(desc(subjects.createdAt));
  }

  async listSummaries(userId: string): Promise<SubjectSummary[]> {
    const rows = await this.db
      .select({
        id: subjects.id,
        userId: subjects.userId,
        title: subjects.title,
        emoji: subjects.emoji,
        color: subjects.color,
        createdAt: subjects.createdAt,
        keyPointCount: sql<number>`(select count(*)::int from key_points kp0 where kp0.subject_id = ${sql.raw('"subjects"."id"')})`,
        noteCount: sql<number>`(select count(*)::int from notes inner join key_points kp on kp.id = notes.kp_id where kp.subject_id = ${sql.raw('"subjects"."id"')})`,
      })
      .from(subjects)
      .where(eq(subjects.userId, userId))
      .orderBy(desc(subjects.createdAt));
    if (rows.length === 0) return [];

    const tops = await this.db
      .select({ subjectId: keyPoints.subjectId, title: keyPoints.title })
      .from(keyPoints)
      .where(and(inArray(keyPoints.subjectId, rows.map((r) => r.id)), sql`${keyPoints.parentId} is null`))
      .orderBy(asc(keyPoints.position), asc(keyPoints.createdAt));
    return rows.map((r) => ({
      ...r,
      topTopics: tops.filter((t) => t.subjectId === r.id).slice(0, 4).map((t) => t.title),
    }));
  }

  async findForUser(userId: string, id: string): Promise<Subject | null> {
    const [row] = await this.db.select().from(subjects).where(and(eq(subjects.id, id), eq(subjects.userId, userId)));
    return row ?? null;
  }

  async create(userId: string, input: CreateSubjectDto): Promise<Subject> {
    const [row] = await this.db
      .insert(subjects)
      .values({ userId, title: input.title, emoji: input.emoji ?? null, color: input.color ?? null })
      .returning();
    return row!;
  }

  async update(userId: string, id: string, patch: UpdateSubjectDto): Promise<Subject | null> {
    const [row] = await this.db
      .update(subjects)
      .set({ title: patch.title, emoji: patch.emoji, color: patch.color })
      .where(and(eq(subjects.id, id), eq(subjects.userId, userId)))
      .returning();
    return row ?? null;
  }

  async delete(userId: string, id: string): Promise<boolean> {
    const rows = await this.db
      .delete(subjects)
      .where(and(eq(subjects.id, id), eq(subjects.userId, userId)))
      .returning({ id: subjects.id });
    return rows.length > 0;
  }
}
