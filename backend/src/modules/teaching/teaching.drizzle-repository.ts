import { and, asc, desc, eq } from "drizzle-orm";
import type { Cradle } from "@/container/cradle";
import type { Database } from "@/database/client";
import { keyPoints } from "../key-points/key-points.schema";
import type {
  BloomLevel,
  Citation,
  LatestRecordRow,
  TeachingCheckpoint,
  TeachingMessage,
  TeachingRecord,
  TeachingStage,
} from "./teaching.dto";
import type { AssistantUsage, FinishInput, ProgressInput, StoredSession, TeachingRepository } from "./teaching.repository";
import { teachingCheckpoints, teachingMessages, teachingRecords, teachingSessions } from "./teaching.schema";

const sessionColumns = {
  id: teachingSessions.id,
  kpId: teachingSessions.kpId,
  status: teachingSessions.status,
  level: teachingSessions.level,
  citations: teachingSessions.citations,
  context: teachingSessions.context,
  createdAt: teachingSessions.createdAt,
  updatedAt: teachingSessions.updatedAt,
};

const messageColumns = {
  id: teachingMessages.id,
  role: teachingMessages.role,
  text: teachingMessages.text,
  level: teachingMessages.level,
  createdAt: teachingMessages.createdAt,
};

const checkpointColumns = {
  stage: teachingCheckpoints.stage,
  summary: teachingCheckpoints.summary,
  misconceptions: teachingCheckpoints.misconceptions,
  gaps: teachingCheckpoints.gaps,
  verdicts: teachingCheckpoints.verdicts,
  coversUntil: teachingCheckpoints.coversUntil,
  updatedAt: teachingCheckpoints.updatedAt,
};

const recordColumns = {
  id: teachingRecords.id,
  kpId: teachingRecords.kpId,
  sessionId: teachingRecords.sessionId,
  summary: teachingRecords.summary,
  bloomLevel: teachingRecords.bloomLevel,
  misconceptions: teachingRecords.misconceptions,
  gaps: teachingRecords.gaps,
  verifiedLevel: teachingRecords.verifiedLevel,
  levels: teachingRecords.levels,
  noteId: teachingRecords.noteId,
  createdAt: teachingRecords.createdAt,
};

export class DrizzleTeachingRepository implements TeachingRepository {
  private readonly db: Database;

  constructor({ db }: Pick<Cradle, "db">) {
    this.db = db;
  }

  async findActiveSession(userId: string, kpId: string): Promise<StoredSession | null> {
    const [row] = await this.db
      .select(sessionColumns)
      .from(teachingSessions)
      .where(and(eq(teachingSessions.userId, userId), eq(teachingSessions.kpId, kpId), eq(teachingSessions.status, "active")))
      .limit(1);
    return row ?? null;
  }

  async findSessionForUser(userId: string, id: string): Promise<StoredSession | null> {
    const [row] = await this.db
      .select(sessionColumns)
      .from(teachingSessions)
      .where(and(eq(teachingSessions.userId, userId), eq(teachingSessions.id, id)))
      .limit(1);
    return row ?? null;
  }

  async createSession(userId: string, kpId: string): Promise<StoredSession | null> {
    const [row] = await this.db
      .insert(teachingSessions)
      .values({ userId, kpId })
      .onConflictDoNothing()
      .returning(sessionColumns);
    return row ?? null;
  }

  async saveContext(sessionId: string, context: string, citations: Citation[]): Promise<void> {
    await this.db
      .update(teachingSessions)
      .set({ context, citations, updatedAt: new Date() })
      .where(eq(teachingSessions.id, sessionId));
  }

  async updateProgress(sessionId: string, progress: ProgressInput): Promise<void> {
    const patch: { level?: TeachingStage; updatedAt: Date } = { updatedAt: new Date() };
    if (progress.level) patch.level = progress.level;
    await this.db.update(teachingSessions).set(patch).where(eq(teachingSessions.id, sessionId));
  }

  listMessages(sessionId: string, level?: TeachingStage): Promise<TeachingMessage[]> {
    return this.db
      .select(messageColumns)
      .from(teachingMessages)
      .where(
        level
          ? and(eq(teachingMessages.sessionId, sessionId), eq(teachingMessages.level, level))
          : eq(teachingMessages.sessionId, sessionId),
      )
      .orderBy(asc(teachingMessages.createdAt));
  }

  async addMessage(
    sessionId: string,
    role: "user" | "assistant",
    text: string,
    level: TeachingStage,
    usage?: AssistantUsage,
  ): Promise<TeachingMessage> {
    const [row] = await this.db
      .insert(teachingMessages)
      .values({
        sessionId,
        role,
        text,
        level,
        inputTokens: usage?.inputTokens ?? null,
        outputTokens: usage?.outputTokens ?? null,
      })
      .returning(messageColumns);
    if (!row) throw new Error("Insert returned no row");
    return row;
  }

  listCheckpoints(sessionId: string): Promise<TeachingCheckpoint[]> {
    return this.db
      .select(checkpointColumns)
      .from(teachingCheckpoints)
      .where(eq(teachingCheckpoints.sessionId, sessionId))
      .orderBy(asc(teachingCheckpoints.updatedAt));
  }

  async upsertCheckpoint(sessionId: string, checkpoint: Omit<TeachingCheckpoint, "updatedAt">): Promise<TeachingCheckpoint> {
    const updatedAt = new Date();
    const values = { ...checkpoint, sessionId, updatedAt };
    const [row] = await this.db
      .insert(teachingCheckpoints)
      .values(values)
      .onConflictDoUpdate({
        target: [teachingCheckpoints.sessionId, teachingCheckpoints.stage],
        set: {
          summary: checkpoint.summary,
          misconceptions: checkpoint.misconceptions,
          gaps: checkpoint.gaps,
          verdicts: checkpoint.verdicts,
          coversUntil: checkpoint.coversUntil,
          updatedAt,
        },
      })
      .returning(checkpointColumns);
    if (!row) throw new Error("Upsert returned no row");
    return row;
  }

  finishSession(input: FinishInput): Promise<TeachingRecord | null> {
    return this.db.transaction(async (tx) => {
      const [session] = await tx
        .update(teachingSessions)
        .set({ status: "finished", updatedAt: new Date() })
        .where(and(eq(teachingSessions.id, input.sessionId), eq(teachingSessions.status, "active")))
        .returning({ id: teachingSessions.id });
      if (!session) return null;
      const [record] = await tx
        .insert(teachingRecords)
        .values({
          userId: input.userId,
          kpId: input.kpId,
          sessionId: input.sessionId,
          summary: input.summary,
          bloomLevel: input.bloomLevel,
          misconceptions: input.misconceptions,
          gaps: input.gaps,
          verifiedLevel: input.verifiedLevel ?? null,
          levels: input.levels ?? [],
          noteId: input.noteId,
        })
        .returning(recordColumns);
      await tx.delete(teachingMessages).where(eq(teachingMessages.sessionId, input.sessionId));
      await tx.delete(teachingCheckpoints).where(eq(teachingCheckpoints.sessionId, input.sessionId));
      return record ?? null;
    });
  }

  async deleteSession(id: string): Promise<void> {
    await this.db.delete(teachingSessions).where(eq(teachingSessions.id, id));
  }

  listRecords(userId: string, kpId: string): Promise<TeachingRecord[]> {
    return this.db
      .select(recordColumns)
      .from(teachingRecords)
      .where(and(eq(teachingRecords.userId, userId), eq(teachingRecords.kpId, kpId)))
      .orderBy(desc(teachingRecords.createdAt));
  }

  latestRecordsForSubject(userId: string, subjectId: string): Promise<LatestRecordRow[]> {
    return this.db
      .selectDistinctOn([teachingRecords.kpId], {
        kpId: teachingRecords.kpId,
        title: keyPoints.title,
        summary: teachingRecords.summary,
        bloomLevel: teachingRecords.bloomLevel,
        gaps: teachingRecords.gaps,
      })
      .from(teachingRecords)
      .innerJoin(keyPoints, eq(keyPoints.id, teachingRecords.kpId))
      .where(and(eq(teachingRecords.userId, userId), eq(keyPoints.subjectId, subjectId)))
      .orderBy(teachingRecords.kpId, desc(teachingRecords.createdAt));
  }
}
