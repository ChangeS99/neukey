import { and, desc, eq, inArray, type SQL, sql } from "drizzle-orm";
import type { Cradle } from "@/container/cradle";
import type { Database } from "@/database/client";
import { keyPoints } from "../key-points/key-points.schema";
import type { Attachment, AttachmentKind, KindCounts } from "./attachments.dto";
import type { AttachmentsRepository } from "./attachments.repository";
import { attachments } from "./attachments.schema";

/** Every column except userId, which is never returned to clients. */
const publicColumns = {
  id: attachments.id,
  kpId: attachments.kpId,
  kind: attachments.kind,
  title: attachments.title,
  url: attachments.url,
  note: attachments.note,
  createdAt: attachments.createdAt,
  updatedAt: attachments.updatedAt,
};

export class DrizzleAttachmentsRepository implements AttachmentsRepository {
  private readonly db: Database;

  constructor({ db }: Pick<Cradle, "db">) {
    this.db = db;
  }

  listByKp(userId: string, kpId: string, kind?: AttachmentKind): Promise<Attachment[]> {
    return this.db
      .select(publicColumns)
      .from(attachments)
      .where(
        and(
          eq(attachments.userId, userId),
          eq(attachments.kpId, kpId),
          kind ? eq(attachments.kind, kind) : undefined,
        ),
      )
      .orderBy(desc(attachments.createdAt));
  }

  countByKp(userId: string, subjectId: string): Promise<Record<string, KindCounts>> {
    return this.countWhere(and(eq(attachments.userId, userId), eq(keyPoints.subjectId, subjectId)));
  }

  async countForKps(userId: string, kpIds: string[]): Promise<Record<string, KindCounts>> {
    if (kpIds.length === 0) return {};
    return this.countWhere(and(eq(attachments.userId, userId), inArray(attachments.kpId, kpIds)));
  }

  async findForUser(userId: string, id: string): Promise<Attachment | null> {
    const [row] = await this.db
      .select(publicColumns)
      .from(attachments)
      .where(and(eq(attachments.id, id), eq(attachments.userId, userId)));
    return row ?? null;
  }

  async create(input: {
    userId: string;
    kpId: string;
    kind: AttachmentKind;
    title: string;
    url: string | null;
    note: string;
  }): Promise<Attachment> {
    const [row] = await this.db.insert(attachments).values(input).returning(publicColumns);
    return row!;
  }

  async update(
    userId: string,
    id: string,
    patch: { title?: string; url?: string | null; note?: string },
  ): Promise<Attachment | null> {
    const [row] = await this.db
      .update(attachments)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(attachments.id, id), eq(attachments.userId, userId)))
      .returning(publicColumns);
    return row ?? null;
  }

  async delete(userId: string, id: string): Promise<boolean> {
    const rows = await this.db
      .delete(attachments)
      .where(and(eq(attachments.id, id), eq(attachments.userId, userId)))
      .returning({ id: attachments.id });
    return rows.length > 0;
  }

  /** Groups attachment counts by key point and kind. */
  private async countWhere(where: SQL | undefined): Promise<Record<string, KindCounts>> {
    const rows = await this.db
      .select({ kpId: attachments.kpId, kind: attachments.kind, n: sql<number>`count(*)::int` })
      .from(attachments)
      .innerJoin(keyPoints, eq(keyPoints.id, attachments.kpId))
      .where(where)
      .groupBy(attachments.kpId, attachments.kind);
    const counts: Record<string, KindCounts> = {};
    for (const r of rows) {
      const entry = (counts[r.kpId] ??= { source: 0, link: 0 });
      entry[r.kind] = r.n;
    }
    return counts;
  }
}
