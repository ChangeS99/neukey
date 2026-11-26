import { and, asc, eq } from "drizzle-orm";
import type { Cradle } from "@/container/cradle";
import type { Database } from "@/database/client";
import type { AiOperation } from "@/shared/llm/llm-client";
import type { AiProviderKind } from "@/shared/llm/provider-models";
import type { AiSlot } from "./ai.dto";
import type { WebProviderKind } from "@/shared/web/web-providers";
import type { AiProviderRecord, AiRepository, WebProviderRecord } from "./ai.repository";
import { aiProviders, aiSlots, webSearchProviders } from "./ai.schema";

export class DrizzleAiRepository implements AiRepository {
  private readonly db: Database;

  constructor({ db }: Pick<Cradle, "db">) {
    this.db = db;
  }

  async listProviders(userId: string): Promise<AiProviderRecord[]> {
    const rows = await this.db.select().from(aiProviders).where(eq(aiProviders.userId, userId)).orderBy(asc(aiProviders.createdAt));
    return rows.map((row) => this.toRecord(row));
  }

  async findProvider(userId: string, id: string): Promise<AiProviderRecord | null> {
    const [row] = await this.db.select().from(aiProviders).where(and(eq(aiProviders.id, id), eq(aiProviders.userId, userId)));
    return row ? this.toRecord(row) : null;
  }

  async insertProvider(input: Omit<AiProviderRecord, "id" | "createdAt" | "updatedAt">): Promise<AiProviderRecord> {
    const [row] = await this.db.insert(aiProviders).values(input).returning();
    return this.toRecord(row!);
  }

  async updateProvider(
    userId: string,
    id: string,
    patch: Pick<AiProviderRecord, "label" | "baseUrl" | "keyCiphertext" | "keyHint">,
  ): Promise<AiProviderRecord | null> {
    const [row] = await this.db
      .update(aiProviders)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(aiProviders.id, id), eq(aiProviders.userId, userId)))
      .returning();
    return row ? this.toRecord(row) : null;
  }

  async deleteProvider(userId: string, id: string): Promise<boolean> {
    const rows = await this.db
      .delete(aiProviders)
      .where(and(eq(aiProviders.id, id), eq(aiProviders.userId, userId)))
      .returning({ id: aiProviders.id });
    return rows.length > 0;
  }

  listSlots(userId: string): Promise<AiSlot[]> {
    return this.db
      .select({ operation: aiSlots.operation, providerId: aiSlots.providerId, model: aiSlots.model })
      .from(aiSlots)
      .where(eq(aiSlots.userId, userId))
      .then((rows) => rows.map((row) => ({ ...row, operation: row.operation as AiOperation })));
  }

  async findSlot(userId: string, operation: AiOperation): Promise<{ model: string; provider: AiProviderRecord } | null> {
    const [row] = await this.db
      .select({ model: aiSlots.model, provider: aiProviders })
      .from(aiSlots)
      .innerJoin(aiProviders, eq(aiProviders.id, aiSlots.providerId))
      .where(and(eq(aiSlots.userId, userId), eq(aiSlots.operation, operation)));
    return row ? { model: row.model, provider: this.toRecord(row.provider) } : null;
  }

  replaceSlots(userId: string, slots: AiSlot[]): Promise<void> {
    return this.db.transaction(async (tx) => {
      await tx.delete(aiSlots).where(eq(aiSlots.userId, userId));
      if (slots.length > 0) await tx.insert(aiSlots).values(slots.map((slot) => ({ userId, ...slot })));
    });
  }

  async getWebProvider(userId: string): Promise<WebProviderRecord | null> {
    const [row] = await this.db.select().from(webSearchProviders).where(eq(webSearchProviders.userId, userId));
    return row ? { ...row, kind: row.kind as WebProviderKind } : null;
  }

  async upsertWebProvider(
    userId: string,
    input: Pick<WebProviderRecord, "kind" | "keyCiphertext" | "keyHint">,
  ): Promise<WebProviderRecord> {
    const now = new Date();
    const [row] = await this.db
      .insert(webSearchProviders)
      .values({ userId, ...input, updatedAt: now })
      .onConflictDoUpdate({ target: webSearchProviders.userId, set: { ...input, updatedAt: now } })
      .returning();
    return { ...row!, kind: row!.kind as WebProviderKind };
  }

  async deleteWebProvider(userId: string): Promise<boolean> {
    const rows = await this.db.delete(webSearchProviders).where(eq(webSearchProviders.userId, userId)).returning({ userId: webSearchProviders.userId });
    return rows.length > 0;
  }

  private toRecord(row: typeof aiProviders.$inferSelect): AiProviderRecord {
    return { ...row, kind: row.kind as AiProviderKind };
  }
}
