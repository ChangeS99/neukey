import { and, asc, desc, eq, isNull, ne, sql } from "drizzle-orm";
import { notes } from "../notes/notes.schema";
import type { Cradle } from "@/container/cradle";
import type { Database } from "@/database/client";
import { subjects } from "../subjects/subjects.schema";
import type { GeneratedKeyPoint, KeyPoint, RecentRow, UpdateKeyPointDto } from "./key-points.dto";
import type { KeyPointsRepository } from "./key-points.repository";
import { keyPoints } from "./key-points.schema";

export class DrizzleKeyPointsRepository implements KeyPointsRepository {
  private readonly db: Database;

  constructor({ db }: Pick<Cradle, "db">) {
    this.db = db;
  }

  listBySubject(subjectId: string): Promise<KeyPoint[]> {
    return this.db
      .select()
      .from(keyPoints)
      .where(eq(keyPoints.subjectId, subjectId))
      .orderBy(asc(keyPoints.position), asc(keyPoints.createdAt));
  }

  async listRecent(userId: string, limit: number): Promise<RecentRow[]> {
    const editedAt = sql<Date>`max(${notes.updatedAt})`.mapWith(notes.updatedAt);
    const rows = await this.db
      .select({
        kp: keyPoints,
        subjectTitle: subjects.title,
        noteCount: sql<number>`count(${notes.id})::int`,
        editedAt,
      })
      .from(notes)
      .innerJoin(keyPoints, eq(keyPoints.id, notes.kpId))
      .innerJoin(subjects, eq(subjects.id, keyPoints.subjectId))
      .where(eq(notes.userId, userId))
      .groupBy(keyPoints.id, subjects.title)
      .orderBy(desc(editedAt))
      .limit(limit);
    return rows;
  }

  async findForUser(userId: string, id: string): Promise<KeyPoint | null> {
    const [row] = await this.db
      .select({ kp: keyPoints })
      .from(keyPoints)
      .innerJoin(subjects, eq(subjects.id, keyPoints.subjectId))
      .where(and(eq(keyPoints.id, id), eq(subjects.userId, userId)));
    return row?.kp ?? null;
  }

  async create(input: {
    subjectId: string;
    parentId: string | null;
    title: string;
    description: string;
    position: number;
  }): Promise<KeyPoint> {
    const [row] = await this.db.insert(keyPoints).values(input).returning();
    return row!;
  }

  async update(id: string, patch: UpdateKeyPointDto): Promise<KeyPoint | null> {
    const [row] = await this.db.update(keyPoints).set(patch).where(eq(keyPoints.id, id)).returning();
    return row ?? null;
  }

  async move(id: string, parentId: string | null, position: number): Promise<KeyPoint | null> {
    return this.db.transaction(async (tx) => {
      const [kp] = await tx.select().from(keyPoints).where(eq(keyPoints.id, id));
      if (!kp) return null;
      const siblings = await siblingsOf(tx, kp.subjectId, parentId, id);
      const at = Math.min(Math.max(position, 0), siblings.length);
      const [row] = await tx.update(keyPoints).set({ parentId, position: at }).where(eq(keyPoints.id, id)).returning();
      await writePositions(tx, [...siblings.slice(0, at), { id, position: at }, ...siblings.slice(at)]);
      // The old parent lost a child, so close the gap there too.
      if (kp.parentId !== parentId) await writePositions(tx, await siblingsOf(tx, kp.subjectId, kp.parentId, id));
      return row ?? null;
    });
  }

  createTree(subjectId: string, parentId: string | null, items: GeneratedKeyPoint[], startPosition: number): Promise<KeyPoint[]> {
    return this.db.transaction(async (tx) => {
      const rows: KeyPoint[] = [];
      const insert = async (nodes: GeneratedKeyPoint[], parent: string | null, start: number) => {
        for (const [i, n] of nodes.entries()) {
          const [row] = await tx
            .insert(keyPoints)
            .values({ subjectId, parentId: parent, title: n.title, description: n.description, position: start + i })
            .returning();
          rows.push(row!);
          await insert(n.children, row!.id, 0);
        }
      };
      await insert(items, parentId, startPosition);
      return rows;
    });
  }

  /** Deletes the key point (children cascade) and returns how many descendants were removed. */
  deleteWithCount(id: string): Promise<number | null> {
    return this.db.transaction(async (tx) => {
      const [kp] = await tx.select().from(keyPoints).where(eq(keyPoints.id, id));
      if (!kp) return null;
      const rows = await tx.execute<{ n: number }>(sql`
        WITH RECURSIVE sub AS (
          SELECT kp.id FROM key_points kp WHERE kp.parent_id = ${id}
          UNION ALL
          SELECT c.id FROM key_points c JOIN sub s ON c.parent_id = s.id
        )
        SELECT count(*)::int AS n FROM sub`);
      await tx.delete(keyPoints).where(eq(keyPoints.id, id));
      await writePositions(tx, await siblingsOf(tx, kp.subjectId, kp.parentId, id));
      return rows[0]?.n ?? 0;
    });
  }
}

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

/** Siblings under `parentId` (null = top level) in display order, without `excludeId`. */
function siblingsOf(tx: Tx, subjectId: string, parentId: string | null, excludeId: string) {
  return tx
    .select({ id: keyPoints.id, position: keyPoints.position })
    .from(keyPoints)
    .where(
      and(
        eq(keyPoints.subjectId, subjectId),
        parentId === null ? isNull(keyPoints.parentId) : eq(keyPoints.parentId, parentId),
        ne(keyPoints.id, excludeId),
      ),
    )
    .orderBy(asc(keyPoints.position), asc(keyPoints.createdAt));
}

/** Sets each row's position to its index in `rows`, touching only rows that changed. */
async function writePositions(tx: Tx, rows: { id: string; position: number }[]) {
  for (const [i, r] of rows.entries()) {
    if (r.position !== i) await tx.update(keyPoints).set({ position: i }).where(eq(keyPoints.id, r.id));
  }
}
