import { and, asc, desc, eq, gt, gte, inArray, lte, ne, sql, type SQL } from "drizzle-orm";
import type { Cradle } from "@/container/cradle";
import type { Database } from "@/database/client";
import { keyPoints } from "../key-points/key-points.schema";
import { subjects } from "../subjects/subjects.schema";
import type { FsrsCard } from "./fsrs";
import { flashcardCards, flashcardReviews, flashcards, type FlashcardCardRow, type FlashcardReviewRow, type FlashcardRow } from "./flashcards.schema";
import type {
  FlashcardsRepository,
  KpCountRow,
  NewCardRow,
  NewReviewRow,
  NumericState,
  QueueRow,
  QueueScope,
  ScheduleRow,
  StatsCardRow,
  StatsDayRow,
  StatsForecastRow,
  StatsKpRow,
  StatsWindowRow,
} from "./flashcards.repository";
import type { QueueOrder } from "./flashcards.dto";
import type { FlashcardType } from "./types/plugin";

export class DrizzleFlashcardsRepository implements FlashcardsRepository {
  private readonly db: Database;

  constructor({ db }: Pick<Cradle, "db">) {
    this.db = db;
  }

  runInTransaction<T>(fn: (repo: FlashcardsRepository) => Promise<T>): Promise<T> {
    return this.db.transaction((tx) => fn(new DrizzleFlashcardsRepository({ db: tx as unknown as Database })));
  }

  async findFlashcard(userId: string, id: string): Promise<FlashcardRow | null> {
    const [row] = await this.db
      .select()
      .from(flashcards)
      .where(and(eq(flashcards.id, id), eq(flashcards.userId, userId)));
    return row ?? null;
  }

  listFlashcardsByKp(userId: string, kpId: string): Promise<FlashcardRow[]> {
    return this.db
      .select()
      .from(flashcards)
      .where(and(eq(flashcards.userId, userId), eq(flashcards.kpId, kpId)))
      .orderBy(asc(flashcards.sortOrder), asc(flashcards.createdAt), asc(flashcards.id));
  }

  async insertFlashcard(input: {
    userId: string;
    kpId: string;
    type: FlashcardType;
    content: Record<string, unknown>;
    notes: string;
    sortOrder: number;
  }): Promise<FlashcardRow> {
    const [row] = await this.db.insert(flashcards).values(input).returning();
    if (!row) throw new Error("Insert returned no flashcard");
    return row;
  }

  async nextSortOrder(kpId: string): Promise<number> {
    const [row] = await this.db
      .select({ next: sql<number>`coalesce(max(${flashcards.sortOrder}), 0) + 1` })
      .from(flashcards)
      .where(eq(flashcards.kpId, kpId));
    return Number(row?.next ?? 1);
  }

  async reorderFlashcards(kpId: string, orderedIds: string[]): Promise<void> {
    for (const [i, id] of orderedIds.entries()) {
      await this.db.update(flashcards).set({ sortOrder: i + 1 }).where(and(eq(flashcards.id, id), eq(flashcards.kpId, kpId)));
    }
  }

  async updateFlashcard(id: string, input: { type: FlashcardType; content: Record<string, unknown>; notes: string }): Promise<FlashcardRow> {
    const [row] = await this.db
      .update(flashcards)
      .set({ type: input.type, content: input.content, notes: input.notes, updatedAt: new Date() })
      .where(eq(flashcards.id, id))
      .returning();
    if (!row) throw new Error("Update returned no flashcard");
    return row;
  }

  async updateFlashcardNotes(userId: string, id: string, notes: string): Promise<FlashcardRow | null> {
    const [row] = await this.db
      .update(flashcards)
      .set({ notes, updatedAt: new Date() })
      .where(and(eq(flashcards.id, id), eq(flashcards.userId, userId)))
      .returning();
    return row ?? null;
  }

  async deleteFlashcard(userId: string, id: string): Promise<boolean> {
    const rows = await this.db
      .delete(flashcards)
      .where(and(eq(flashcards.id, id), eq(flashcards.userId, userId)))
      .returning({ id: flashcards.id });
    return rows.length > 0;
  }

  async deleteFlashcards(userId: string, ids: string[]): Promise<number> {
    if (ids.length === 0) return 0;
    const rows = await this.db
      .delete(flashcards)
      .where(and(inArray(flashcards.id, ids), eq(flashcards.userId, userId)))
      .returning({ id: flashcards.id });
    return rows.length;
  }

  listCards(flashcardIds: string[]): Promise<FlashcardCardRow[]> {
    if (flashcardIds.length === 0) return Promise.resolve([]);
    return this.db
      .select()
      .from(flashcardCards)
      .where(inArray(flashcardCards.flashcardId, flashcardIds))
      .orderBy(asc(flashcardCards.createdAt), asc(flashcardCards.key));
  }

  async findCardWithFlashcard(userId: string, cardId: string): Promise<{ card: FlashcardCardRow; flashcard: FlashcardRow } | null> {
    const [row] = await this.db
      .select({ card: flashcardCards, flashcard: flashcards })
      .from(flashcardCards)
      .innerJoin(flashcards, eq(flashcards.id, flashcardCards.flashcardId))
      .where(and(eq(flashcardCards.id, cardId), eq(flashcardCards.userId, userId)));
    return row ?? null;
  }

  async insertCards(flashcardId: string, userId: string, cards: NewCardRow[]): Promise<FlashcardCardRow[]> {
    if (cards.length === 0) return [];
    return this.db
      .insert(flashcardCards)
      .values(cards.map((c) => ({ flashcardId, userId, key: c.key, fsrs: c.fsrs, state: c.state, dueAt: c.dueAt })))
      .returning();
  }

  async deleteCards(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.db.delete(flashcardCards).where(inArray(flashcardCards.id, ids));
  }

  async updateCardSchedule(id: string, input: { fsrs: FsrsCard; state: NumericState; dueAt: Date }): Promise<void> {
    await this.db.update(flashcardCards).set({ fsrs: input.fsrs, state: input.state, dueAt: input.dueAt }).where(eq(flashcardCards.id, id));
  }

  async setSuspended(userId: string, id: string, suspended: boolean): Promise<FlashcardCardRow | null> {
    const [row] = await this.db
      .update(flashcardCards)
      .set({ suspended })
      .where(and(eq(flashcardCards.id, id), eq(flashcardCards.userId, userId)))
      .returning();
    return row ?? null;
  }

  async insertReview(input: NewReviewRow): Promise<FlashcardReviewRow> {
    const [row] = await this.db.insert(flashcardReviews).values(input).returning();
    if (!row) throw new Error("Insert returned no review");
    return row;
  }

  async findReview(userId: string, id: string): Promise<FlashcardReviewRow | null> {
    const [row] = await this.db
      .select()
      .from(flashcardReviews)
      .where(and(eq(flashcardReviews.id, id), eq(flashcardReviews.userId, userId)));
    return row ?? null;
  }

  async latestReviewId(cardId: string): Promise<string | null> {
    const [row] = await this.db
      .select({ id: flashcardReviews.id })
      .from(flashcardReviews)
      .where(eq(flashcardReviews.cardId, cardId))
      .orderBy(desc(flashcardReviews.reviewedAt))
      .limit(1);
    return row?.id ?? null;
  }

  async deleteReview(id: string): Promise<void> {
    await this.db.delete(flashcardReviews).where(eq(flashcardReviews.id, id));
  }

  async countNewIntroducedSince(userId: string, since: Date): Promise<number> {
    const [row] = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(flashcardReviews)
      .where(and(eq(flashcardReviews.userId, userId), eq(flashcardReviews.stateBefore, 0), gte(flashcardReviews.reviewedAt, since)));
    return row?.n ?? 0;
  }

  async descendantKpIds(kpId: string): Promise<string[]> {
    const rows = (await this.db.execute(sql`
      WITH RECURSIVE tree AS (
        SELECT id FROM key_points WHERE id = ${kpId}
        UNION ALL
        SELECT k.id FROM key_points k JOIN tree t ON k.parent_id = t.id
      )
      SELECT id FROM tree
    `)) as unknown as { id: string }[];
    return rows.map((r) => r.id);
  }

  queueDue(scope: QueueScope, now: Date, limit: number, order: QueueOrder): Promise<QueueRow[]> {
    return this.db
      .select({
        card: flashcardCards,
        flashcard: flashcards,
        subjectId: keyPoints.subjectId,
        subjectTitle: subjects.title,
        kpTitle: keyPoints.title,
      })
      .from(flashcardCards)
      .innerJoin(flashcards, eq(flashcards.id, flashcardCards.flashcardId))
      .innerJoin(keyPoints, eq(keyPoints.id, flashcards.kpId))
      .innerJoin(subjects, eq(subjects.id, keyPoints.subjectId))
      .where(and(...this.scopeConditions(scope), ne(flashcardCards.state, 0), lte(flashcardCards.dueAt, now)))
      .orderBy(...this.queueOrderBy(order, [asc(flashcardCards.dueAt), asc(flashcardCards.id)]))
      .limit(limit);
  }

  queueNew(scope: QueueScope, limit: number, order: QueueOrder): Promise<QueueRow[]> {
    return this.db
      .select({
        card: flashcardCards,
        flashcard: flashcards,
        subjectId: keyPoints.subjectId,
        subjectTitle: subjects.title,
        kpTitle: keyPoints.title,
      })
      .from(flashcardCards)
      .innerJoin(flashcards, eq(flashcards.id, flashcardCards.flashcardId))
      .innerJoin(keyPoints, eq(keyPoints.id, flashcards.kpId))
      .innerJoin(subjects, eq(subjects.id, keyPoints.subjectId))
      .where(and(...this.scopeConditions(scope), eq(flashcardCards.state, 0)))
      .orderBy(...this.queueOrderBy(order, [asc(flashcardCards.createdAt), asc(flashcardCards.id)]))
      .limit(limit);
  }

  queueAhead(scope: QueueScope, now: Date, limit: number, order: QueueOrder): Promise<QueueRow[]> {
    return this.db
      .select({
        card: flashcardCards,
        flashcard: flashcards,
        subjectId: keyPoints.subjectId,
        subjectTitle: subjects.title,
        kpTitle: keyPoints.title,
      })
      .from(flashcardCards)
      .innerJoin(flashcards, eq(flashcards.id, flashcardCards.flashcardId))
      .innerJoin(keyPoints, eq(keyPoints.id, flashcards.kpId))
      .innerJoin(subjects, eq(subjects.id, keyPoints.subjectId))
      .where(and(...this.scopeConditions(scope), ne(flashcardCards.state, 0), gt(flashcardCards.dueAt, now)))
      .orderBy(...this.queueOrderBy(order, [asc(flashcardCards.dueAt), asc(flashcardCards.id)]))
      .limit(limit);
  }

  queueRevise(scope: QueueScope, limit: number, order: QueueOrder): Promise<QueueRow[]> {
    return this.db
      .select({
        card: flashcardCards,
        flashcard: flashcards,
        subjectId: keyPoints.subjectId,
        subjectTitle: subjects.title,
        kpTitle: keyPoints.title,
      })
      .from(flashcardCards)
      .innerJoin(flashcards, eq(flashcards.id, flashcardCards.flashcardId))
      .innerJoin(keyPoints, eq(keyPoints.id, flashcards.kpId))
      .innerJoin(subjects, eq(subjects.id, keyPoints.subjectId))
      .where(and(...this.scopeConditions(scope), ne(flashcardCards.state, 0)))
      .orderBy(...this.queueOrderBy(order, [asc(flashcardCards.dueAt), asc(flashcardCards.id)]))
      .limit(limit);
  }

  /** Queue ordering: "due" keeps the caller's fallback, "sorted" follows deck order, "random" shuffles. */
  private queueOrderBy(order: QueueOrder, fallback: SQL[]): SQL[] {
    if (order === "random") return [sql`random()`];
    if (order === "sorted") {
      return [
        asc(flashcards.sortOrder),
        asc(flashcards.createdAt),
        asc(flashcardCards.createdAt),
        asc(flashcardCards.key),
        asc(flashcardCards.id),
      ];
    }
    return fallback;
  }

  async countDue(scope: QueueScope, now: Date): Promise<number> {
    const [row] = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(flashcardCards)
      .innerJoin(flashcards, eq(flashcards.id, flashcardCards.flashcardId))
      .innerJoin(keyPoints, eq(keyPoints.id, flashcards.kpId))
      .where(and(...this.scopeConditions(scope), ne(flashcardCards.state, 0), lte(flashcardCards.dueAt, now)));
    return row?.n ?? 0;
  }

  async countNew(scope: QueueScope): Promise<number> {
    const [row] = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(flashcardCards)
      .innerJoin(flashcards, eq(flashcards.id, flashcardCards.flashcardId))
      .innerJoin(keyPoints, eq(keyPoints.id, flashcards.kpId))
      .where(and(...this.scopeConditions(scope), eq(flashcardCards.state, 0)));
    return row?.n ?? 0;
  }

  countsBySubject(userId: string, subjectId: string, now: Date): Promise<KpCountRow[]> {
    return this.db
      .select({
        kpId: flashcards.kpId,
        total: sql<number>`count(*)::int`,
        due: sql<number>`(count(*) filter (where ${flashcardCards.state} <> 0 and ${lte(flashcardCards.dueAt, now)}))::int`,
        newAvailable: sql<number>`(count(*) filter (where ${flashcardCards.state} = 0))::int`,
      })
      .from(flashcardCards)
      .innerJoin(flashcards, eq(flashcards.id, flashcardCards.flashcardId))
      .innerJoin(keyPoints, eq(keyPoints.id, flashcards.kpId))
      .where(and(...this.scopeConditions({ userId, subjectId })))
      .groupBy(flashcards.kpId);
  }

  async scheduleBySubject(userId: string, subjectId: string, limit: number): Promise<ScheduleRow[]> {
    const rows = await this.db
      .select({
        cardId: flashcardCards.id,
        key: flashcardCards.key,
        state: flashcardCards.state,
        dueAt: flashcardCards.dueAt,
        kpId: flashcards.kpId,
        kpTitle: keyPoints.title,
        type: flashcards.type,
        content: flashcards.content,
      })
      .from(flashcardCards)
      .innerJoin(flashcards, eq(flashcards.id, flashcardCards.flashcardId))
      .innerJoin(keyPoints, eq(keyPoints.id, flashcards.kpId))
      .where(and(...this.scopeConditions({ userId, subjectId })))
      .orderBy(sql`${flashcardCards.state} = 0`, asc(flashcardCards.dueAt), asc(flashcardCards.id))
      .limit(limit);
    return rows as ScheduleRow[];
  }

  async statsDays(userId: string, subjectId: string, since: Date, tz: string): Promise<StatsDayRow[]> {
    const day = sql<string>`to_char((${flashcardReviews.reviewedAt} at time zone ${tz})::date, 'YYYY-MM-DD')`;
    return this.db
      .select({
        day,
        reviews: sql<number>`count(*)::int`,
        again: sql<number>`(count(*) filter (where ${flashcardReviews.rating} = 1))::int`,
        timeMs: sql<number>`coalesce(sum(${flashcardReviews.durationMs}), 0)::bigint::float8`,
      })
      .from(flashcardReviews)
      .innerJoin(flashcardCards, eq(flashcardCards.id, flashcardReviews.cardId))
      .innerJoin(flashcards, eq(flashcards.id, flashcardCards.flashcardId))
      .innerJoin(keyPoints, eq(keyPoints.id, flashcards.kpId))
      .where(and(eq(flashcardReviews.userId, userId), eq(keyPoints.subjectId, subjectId), gte(flashcardReviews.reviewedAt, since)))
      // By position: the time zone is bound as a fresh parameter each time, so Postgres would not see repeated expressions as equal.
      .groupBy(sql`1`)
      .orderBy(sql`1`);
  }

  async statsWindow(userId: string, subjectId: string, since: Date): Promise<StatsWindowRow> {
    const r = flashcardReviews.rating;
    const mature = sql`${flashcardReviews.stateBefore} = 2`;
    const [row] = await this.db
      .select({
        reviews: sql<number>`count(*)::int`,
        timeMs: sql<number>`coalesce(sum(${flashcardReviews.durationMs}), 0)::bigint::float8`,
        r1: sql<number>`(count(*) filter (where ${r} = 1))::int`,
        r2: sql<number>`(count(*) filter (where ${r} = 2))::int`,
        r3: sql<number>`(count(*) filter (where ${r} = 3))::int`,
        r4: sql<number>`(count(*) filter (where ${r} = 4))::int`,
        matureReviews: sql<number>`(count(*) filter (where ${mature}))::int`,
        matureCorrect: sql<number>`(count(*) filter (where ${mature} and ${r} > 1))::int`,
      })
      .from(flashcardReviews)
      .innerJoin(flashcardCards, eq(flashcardCards.id, flashcardReviews.cardId))
      .innerJoin(flashcards, eq(flashcards.id, flashcardCards.flashcardId))
      .innerJoin(keyPoints, eq(keyPoints.id, flashcards.kpId))
      .where(and(eq(flashcardReviews.userId, userId), eq(keyPoints.subjectId, subjectId), gte(flashcardReviews.reviewedAt, since)));
    return row ?? { reviews: 0, timeMs: 0, r1: 0, r2: 0, r3: 0, r4: 0, matureReviews: 0, matureCorrect: 0 };
  }

  async statsCards(userId: string, subjectId: string): Promise<StatsCardRow> {
    const s = flashcardCards.state;
    const active = sql`not ${flashcardCards.suspended}`;
    const [row] = await this.db
      .select({
        newCards: sql<number>`(count(*) filter (where ${active} and ${s} = 0))::int`,
        learning: sql<number>`(count(*) filter (where ${active} and ${s} = 1))::int`,
        review: sql<number>`(count(*) filter (where ${active} and ${s} = 2))::int`,
        relearning: sql<number>`(count(*) filter (where ${active} and ${s} = 3))::int`,
        suspended: sql<number>`(count(*) filter (where ${flashcardCards.suspended}))::int`,
        mature: sql<number>`(count(*) filter (where ${active} and ${s} = 2 and coalesce((${flashcardCards.fsrs}->>'scheduledDays')::float8, 0) >= 21))::int`,
      })
      .from(flashcardCards)
      .innerJoin(flashcards, eq(flashcards.id, flashcardCards.flashcardId))
      .innerJoin(keyPoints, eq(keyPoints.id, flashcards.kpId))
      .where(and(eq(flashcardCards.userId, userId), eq(keyPoints.subjectId, subjectId)));
    return row ?? { newCards: 0, learning: 0, review: 0, relearning: 0, suspended: 0, mature: 0 };
  }

  statsForecast(userId: string, subjectId: string, now: Date, until: Date, tz: string): Promise<StatsForecastRow[]> {
    const day = sql<string>`to_char((greatest(${flashcardCards.dueAt}, ${now.toISOString()}::timestamptz) at time zone ${tz})::date, 'YYYY-MM-DD')`;
    return this.db
      .select({ day, due: sql<number>`count(*)::int` })
      .from(flashcardCards)
      .innerJoin(flashcards, eq(flashcards.id, flashcardCards.flashcardId))
      .innerJoin(keyPoints, eq(keyPoints.id, flashcards.kpId))
      .where(and(...this.scopeConditions({ userId, subjectId }), ne(flashcardCards.state, 0), lte(flashcardCards.dueAt, until)))
      // By position: the time zone is bound as a fresh parameter each time, so Postgres would not see repeated expressions as equal.
      .groupBy(sql`1`)
      .orderBy(sql`1`);
  }

  async statsByKp(userId: string, subjectId: string, since: Date, minReviews: number): Promise<StatsKpRow[]> {
    const reviews = sql<number>`count(*)::int`;
    return this.db
      .select({
        kpId: flashcards.kpId,
        kpTitle: keyPoints.title,
        reviews,
        correct: sql<number>`(count(*) filter (where ${flashcardReviews.rating} > 1))::int`,
      })
      .from(flashcardReviews)
      .innerJoin(flashcardCards, eq(flashcardCards.id, flashcardReviews.cardId))
      .innerJoin(flashcards, eq(flashcards.id, flashcardCards.flashcardId))
      .innerJoin(keyPoints, eq(keyPoints.id, flashcards.kpId))
      .where(
        and(eq(flashcardReviews.userId, userId), eq(keyPoints.subjectId, subjectId), ne(flashcardReviews.stateBefore, 0), gte(flashcardReviews.reviewedAt, since)),
      )
      .groupBy(flashcards.kpId, keyPoints.title)
      .having(sql`count(*) >= ${minReviews}`);
  }

  /** Non-suspended cards of the user, narrowed by subject and key point when given. */
  private scopeConditions(scope: QueueScope): SQL[] {
    const conditions: SQL[] = [eq(flashcardCards.userId, scope.userId), eq(flashcardCards.suspended, false)];
    if (scope.subjectId) conditions.push(eq(keyPoints.subjectId, scope.subjectId));
    if (scope.kpIds) conditions.push(inArray(flashcards.kpId, scope.kpIds));
    return conditions;
  }
}
