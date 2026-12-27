import type { Cradle } from "@/container/cradle";
import { BadRequestError, ConflictError, NotFoundError } from "@/shared/errors";
import type { AuthRepository } from "../auth/auth.repository";
import { pathNodesTo } from "../key-points/key-points.service";
import type { KeyPointsRepository } from "../key-points/key-points.repository";
import type { SubjectsRepository } from "../subjects/subjects.repository";
import type { CardState, CardSummary, CheckBody, CountsView, Flashcard, FlashcardBody, FlashcardExportFormat, QueueItem, QueueQuery, QueueView, ReviewBody, ReviewResult, ScheduleCard, ScheduleView, StatsView } from "./flashcards.dto";
import { InvalidFlashcardContentError, NotLatestReviewError, ResponseMismatchError } from "./flashcards.errors";
import { buildFlashcardsExport, flashcardsExportFilename, formatFlashcardsAnki, formatFlashcardsJson } from "./flashcards.export";
import type { FlashcardsRepository, NewCardRow, NumericState, QueueRow, QueueScope } from "./flashcards.repository";
import type { FlashcardCardRow, FlashcardRow } from "./flashcards.schema";
import { addDays, localDay, safeTimeZone, streaks } from "./flashcards.stats";
import { reviveCard, stateNumber, type FsrsCard, type FsrsGrade, type FsrsScheduler } from "./fsrs";
import type { CardResponse, FlashcardType, GradeContext, GradeResult } from "./types/plugin";
import { pluginFor } from "./types/registry";

const SCHEDULE_LIMIT = 2000;
const LABEL_MAX = 140;
const DAY_MS = 24 * 60 * 60 * 1000;
/** A year plus a week, so the heatmap can start on a whole week. */
const STATS_HISTORY_DAYS = 372;
const FORECAST_DAYS = 30;
const STATE_NAMES: CardState[] = ["new", "learning", "review", "relearning"];

type CardWithFlashcard = { card: FlashcardCardRow; flashcard: FlashcardRow };
type PreparedCard = { type: FlashcardType; content: Record<string, unknown>; notes: string; fresh: NewCardRow[] };

function toCardSummary(card: FlashcardCardRow): CardSummary {
  const fsrs = card.fsrs as FsrsCard;
  return {
    id: card.id,
    key: card.key,
    state: STATE_NAMES[card.state] ?? "new",
    dueAt: card.dueAt.toISOString(),
    suspended: card.suspended,
    reps: fsrs.reps,
    lapses: fsrs.lapses,
  };
}

function toFlashcard(row: FlashcardRow, cards: FlashcardCardRow[]): Flashcard {
  return {
    id: row.id,
    kpId: row.kpId,
    type: row.type,
    content: row.content,
    notes: row.notes,
    sortOrder: row.sortOrder,
    cards: cards.map(toCardSummary),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** The card side shown in the schedule: reverse cards lead with the back, cloze gaps show their answers. */
function pickedLabelField(key: string, content: Record<string, unknown>): string {
  const pick = (k: string) => (typeof content[k] === "string" ? (content[k] as string) : "");
  const raw = key === "rev" ? pick("back") || pick("front") : pick("front") || pick("text");
  return raw.replace(/\{\{c\d+::(.*?)(?:::.*?)?\}\}/g, "$1").trim();
}

/** The picked field as written (Tiptap HTML or AI plain text/Markdown), for rich rendering in the schedule. */
export function cardLabelHtml(key: string, content: Record<string, unknown>): string {
  return pickedLabelField(key, content);
}

/** Plain text of the picked field: tags stripped (math spans keep their LaTeX, images become "[image]"), entities decoded. */
function stripLabelHtml(html: string): string {
  return html
    .replace(/<(?:span|div)\b[^>]*data-latex=(?:"([^"]*)"|'([^']*)')[^>]*>\s*<\/(?:span|div)>/gi, (_m, a, b) => ` ${a ?? b ?? ""} `)
    .replace(/<img\b[^>]*>/gi, " [image] ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

/** A short plain line for a card, for tooltips and fallbacks where HTML cannot render. */
export function cardLabel(key: string, content: Record<string, unknown>): string {
  const text = stripLabelHtml(pickedLabelField(key, content));
  return text.length > LABEL_MAX ? `${text.slice(0, LABEL_MAX - 1)}…` : text;
}

/** Validates content against the type's schema. The first failing rule becomes the message the learner sees. */
function parseContent(type: FlashcardType, content: unknown): Record<string, unknown> {
  const parsed = pluginFor(type).schema.safeParse(content);
  if (!parsed.success) {
    throw new InvalidFlashcardContentError(parsed.error.issues[0]?.message ?? "Invalid flashcard content", parsed.error.issues);
  }
  return parsed.data as Record<string, unknown>;
}

export class FlashcardsService {
  private readonly repo: FlashcardsRepository;
  private readonly keyPoints: KeyPointsRepository;
  private readonly subjects: SubjectsRepository;
  private readonly scheduler: FsrsScheduler;
  private readonly auth: AuthRepository;

  constructor({
    flashcardsRepository,
    keyPointsRepository,
    subjectsRepository,
    fsrsScheduler,
    authRepository,
  }: Pick<Cradle, "flashcardsRepository" | "keyPointsRepository" | "subjectsRepository" | "fsrsScheduler" | "authRepository">) {
    this.repo = flashcardsRepository;
    this.keyPoints = keyPointsRepository;
    this.subjects = subjectsRepository;
    this.scheduler = fsrsScheduler;
    this.auth = authRepository;
  }

  async listByKp(userId: string, kpId: string): Promise<Flashcard[]> {
    await this.requireKeyPoint(userId, kpId);
    const rows = await this.repo.listFlashcardsByKp(userId, kpId);
    const cards = await this.repo.listCards(rows.map((r) => r.id));
    return rows.map((row) => toFlashcard(row, cards.filter((c) => c.flashcardId === row.id)));
  }

  /** Sets deck order for a key point: `ids` must list every flashcard of the key point exactly once. */
  async reorder(userId: string, kpId: string, ids: string[]): Promise<void> {
    await this.requireKeyPoint(userId, kpId);
    const existing = await this.repo.listFlashcardsByKp(userId, kpId);
    const existingIds = new Set(existing.map((r) => r.id));
    if (ids.length !== existing.length || new Set(ids).size !== ids.length || ids.some((id) => !existingIds.has(id))) {
      throw new BadRequestError("Order must list every flashcard of this key point exactly once");
    }
    await this.repo.runInTransaction(async (tx) => {
      await tx.reorderFlashcards(kpId, ids);
    });
  }

  async create(userId: string, kpId: string, body: FlashcardBody): Promise<Flashcard> {
    await this.requireKeyPoint(userId, kpId);
    const content = parseContent(body.type, body.content);
    const notes = body.notes ?? "";
    const fresh = await this.newCards(pluginFor(body.type).cardKeys(content), new Date());
    return this.repo.runInTransaction(async (tx) => {
      const row = await tx.insertFlashcard({ userId, kpId, type: body.type, content, notes, sortOrder: await tx.nextSortOrder(kpId) });
      const cards = await tx.insertCards(row.id, userId, fresh);
      return toFlashcard(row, cards);
    });
  }

  /** Validates every card first (errors name the card, 1-based), then creates them all in one transaction. */
  async bulk(userId: string, kpId: string, bodies: FlashcardBody[]): Promise<Flashcard[]> {
    await this.requireKeyPoint(userId, kpId);
    const prepared: PreparedCard[] = [];
    for (const [i, body] of bodies.entries()) {
      try {
        prepared.push(await this.prepareCard(body));
      } catch (err) {
        if (err instanceof InvalidFlashcardContentError) {
          throw new InvalidFlashcardContentError(`Card ${i + 1}: ${err.message}`, err.details);
        }
        throw err;
      }
    }
    return this.repo.runInTransaction(async (tx) => {
      const out: Flashcard[] = [];
      for (const card of prepared) {
        const row = await tx.insertFlashcard({
          userId,
          kpId,
          type: card.type,
          content: card.content,
          notes: card.notes,
          sortOrder: await tx.nextSortOrder(kpId),
        });
        const cards = await tx.insertCards(row.id, userId, card.fresh);
        out.push(toFlashcard(row, cards));
      }
      return out;
    });
  }

  async get(userId: string, id: string): Promise<Flashcard> {
    const row = await this.requireFlashcard(userId, id);
    return toFlashcard(row, await this.repo.listCards([row.id]));
  }

  /** Cards are reconciled by key: kept keys keep their schedule, new keys start fresh, removed keys go with their reviews. */
  async update(userId: string, id: string, body: FlashcardBody): Promise<Flashcard> {
    await this.requireFlashcard(userId, id);
    const content = parseContent(body.type, body.content);
    const keys = pluginFor(body.type).cardKeys(content);
    const existing = await this.repo.listCards([id]);
    const existingKeys = new Set(existing.map((c) => c.key));
    const removed = existing.filter((c) => !keys.includes(c.key)).map((c) => c.id);
    const kept = existing.filter((c) => keys.includes(c.key));
    const added = await this.newCards(keys.filter((k) => !existingKeys.has(k)), new Date());
    return this.repo.runInTransaction(async (tx) => {
      const row = await tx.updateFlashcard(id, { type: body.type, content, notes: body.notes ?? "" });
      await tx.deleteCards(removed);
      const inserted = await tx.insertCards(id, userId, added);
      return toFlashcard(row, [...kept, ...inserted]);
    });
  }

  async updateNotes(userId: string, id: string, notes: string): Promise<Flashcard> {
    const row = await this.repo.updateFlashcardNotes(userId, id, notes);
    if (!row) throw new NotFoundError("Flashcard");
    return toFlashcard(row, await this.repo.listCards([row.id]));
  }

  async delete(userId: string, id: string): Promise<void> {
    if (!(await this.repo.deleteFlashcard(userId, id))) throw new NotFoundError("Flashcard");
  }

  async bulkDelete(userId: string, ids: string[]): Promise<{ deleted: number }> {
    const deleted = await this.repo.deleteFlashcards(userId, ids);
    return { deleted };
  }

  async exportByKp(
    userId: string,
    kpId: string,
    format: FlashcardExportFormat,
    ids?: string[],
  ): Promise<{ content: string; contentType: string; filename: string }> {
    const kp = await this.keyPoints.findForUser(userId, kpId);
    if (!kp) throw new NotFoundError("Key point");
    const all = await this.repo.listFlashcardsByKp(userId, kpId);
    const wanted = ids ? new Set(ids) : null;
    const rows = wanted ? all.filter((r) => wanted.has(r.id)) : all;
    const content =
      format === "json"
        ? formatFlashcardsJson(buildFlashcardsExport({ id: kp.id, title: kp.title }, rows))
        : formatFlashcardsAnki(kp.title, rows);
    const contentType = format === "json" ? "application/json; charset=utf-8" : "text/tab-separated-values; charset=utf-8";
    return { content, contentType, filename: flashcardsExportFilename(kp.title, format) };
  }

  async suspend(userId: string, cardId: string, suspended: boolean): Promise<CardSummary> {
    const card = await this.repo.setSuspended(userId, cardId, suspended);
    if (!card) throw new NotFoundError("Card");
    return toCardSummary(card);
  }

  async counts(userId: string, subjectId: string): Promise<CountsView> {
    await this.requireSubject(userId, subjectId);
    const now = new Date();
    const rows = await this.repo.countsBySubject(userId, subjectId, now);
    const remaining = await this.remainingNewToday(userId, now);
    const byKp: CountsView["byKp"] = {};
    let total = 0;
    let due = 0;
    let available = 0;
    for (const row of rows) {
      byKp[row.kpId] = { total: row.total, due: row.due };
      total += row.total;
      due += row.due;
      available += row.newAvailable;
    }
    return { due, new: remaining === null ? available : Math.min(available, remaining), total, byKp };
  }

  /** Scheduled cards of the subject for the reviews page, plus new cards waiting per key point. */
  async schedule(userId: string, subjectId: string): Promise<ScheduleView> {
    await this.requireSubject(userId, subjectId);
    const now = new Date();
    const rows = await this.repo.scheduleBySubject(userId, subjectId, SCHEDULE_LIMIT + 1);
    const truncated = rows.length > SCHEDULE_LIMIT;
    const cards: ScheduleCard[] = [];
    const fresh = new Map<string, { kpId: string; kpTitle: string; count: number }>();
    for (const row of rows.slice(0, SCHEDULE_LIMIT)) {
      if (row.state === 0) {
        const entry = fresh.get(row.kpId) ?? { kpId: row.kpId, kpTitle: row.kpTitle, count: 0 };
        entry.count += 1;
        fresh.set(row.kpId, entry);
        continue;
      }
      cards.push({
        cardId: row.cardId,
        kpId: row.kpId,
        kpTitle: row.kpTitle,
        state: STATE_NAMES[row.state] ?? "review",
        dueAt: row.dueAt.toISOString(),
        label: cardLabel(row.key, row.content),
        labelHtml: cardLabelHtml(row.key, row.content),
      });
    }
    const waiting = [...fresh.values()].reduce((n, k) => n + k.count, 0);
    const remaining = await this.remainingNewToday(userId, now);
    return {
      cards,
      newByKp: [...fresh.values()],
      newToday: remaining === null ? waiting : Math.min(waiting, remaining),
      truncated,
    };
  }

  /** Review history, card maturity and the coming workload of one subject, in the learner's time zone. */
  async stats(userId: string, subjectId: string, timeZone: string | undefined): Promise<StatsView> {
    await this.requireSubject(userId, subjectId);
    const tz = safeTimeZone(timeZone);
    const now = new Date();
    const today = localDay(now, tz);
    const ago = (days: number) => new Date(now.getTime() - days * DAY_MS);
    const [days, recent, cards, forecastRows, kps] = await Promise.all([
      this.repo.statsDays(userId, subjectId, ago(STATS_HISTORY_DAYS), tz),
      this.repo.statsWindow(userId, subjectId, ago(30)),
      this.repo.statsCards(userId, subjectId),
      this.repo.statsForecast(userId, subjectId, now, ago(-FORECAST_DAYS), tz),
      this.repo.statsByKp(userId, subjectId, ago(90), 5),
    ]);
    const dueByDay = new Map(forecastRows.map((r) => [r.day, r.due]));
    const forecast = Array.from({ length: FORECAST_DAYS }, (_, i) => {
      const date = addDays(today, i);
      return { date, due: dueByDay.get(date) ?? 0 };
    });
    return {
      today,
      days: days.map((d) => ({ date: d.day, reviews: d.reviews, again: d.again, timeMs: Number(d.timeMs) })),
      streak: streaks(
        days.map((d) => d.day),
        today,
      ),
      recent: {
        reviews: recent.reviews,
        timeMs: Number(recent.timeMs),
        ratings: { "1": recent.r1, "2": recent.r2, "3": recent.r3, "4": recent.r4 },
        retention: recent.matureReviews > 0 ? recent.matureCorrect / recent.matureReviews : null,
        retentionSample: recent.matureReviews,
      },
      cards: { new: cards.newCards, learning: cards.learning, review: cards.review, relearning: cards.relearning, suspended: cards.suspended, mature: cards.mature },
      forecast,
      weakKps: kps
        .map((k) => ({ kpId: k.kpId, kpTitle: k.kpTitle, reviews: k.reviews, passRate: k.correct / k.reviews }))
        .sort((a, b) => a.passRate - b.passRate || b.reviews - a.reviews)
        .slice(0, 5),
    };
  }

  /**
   * all: due cards by dueAt, then new cards up to the rest of the day's cap.
   * due: due cards only. new: new cards only, within the cap. ahead: scheduled cards not due yet, soonest first.
   * revise: every scheduled card in scope, read-only. `order` overrides the ordering for every mode.
   */
  async queue(userId: string, query: QueueQuery): Promise<QueueView> {
    if (query.subjectId) await this.requireSubject(userId, query.subjectId);
    let kpIds: string[] | undefined;
    if (query.kpId) {
      await this.requireKeyPoint(userId, query.kpId);
      kpIds = await this.repo.descendantKpIds(query.kpId);
    }
    const scope: QueueScope = { userId, subjectId: query.subjectId, kpIds };
    const now = new Date();
    const remainingNew = await this.remainingNewToday(userId, now);
    const mode = query.mode;
    const dueRows =
      mode === "revise"
        ? await this.repo.queueRevise(scope, query.limit, query.order)
        : mode === "ahead"
          ? await this.repo.queueAhead(scope, now, query.limit, query.order)
          : mode === "new"
            ? []
            : await this.repo.queueDue(scope, now, query.limit, query.order);
    const room = query.limit - dueRows.length;
    const wantsNew = mode === "all" || mode === "new";
    const newLimit = remainingNew === null ? room : Math.min(room, remainingNew);
    const newRows = wantsNew && newLimit > 0 ? await this.repo.queueNew(scope, newLimit, query.order) : [];
    const [dueCount, newAvailable] = await Promise.all([this.repo.countDue(scope, now), this.repo.countNew(scope)]);
    const rows = [...dueRows, ...newRows];
    const subjectIds = [...new Set(rows.map((row) => row.subjectId))];
    const keyPointsBySubject = new Map(
      await Promise.all(
        subjectIds.map(async (subjectId) => [subjectId, await this.keyPoints.listBySubject(subjectId)] as const),
      ),
    );
    const items = await Promise.all(
      rows.map((row) =>
        this.toQueueItem(
          row,
          now,
          mode !== "revise",
          pathNodesTo(keyPointsBySubject.get(row.subjectId) ?? [], row.flashcard.kpId),
        ),
      ),
    );
    return { items, dueCount, newCount: remainingNew === null ? newAvailable : Math.min(newAvailable, remainingNew) };
  }

  /** Grades a typed answer without saving anything. */
  async check(userId: string, cardId: string, body: CheckBody): Promise<GradeResult> {
    const row = await this.requireCard(userId, cardId);
    return this.gradeFor(row, { kind: "type", answers: body.answers });
  }

  async review(userId: string, cardId: string, body: ReviewBody): Promise<ReviewResult> {
    const row = await this.requireCard(userId, cardId);
    const now = new Date();
    const remainingNew = await this.remainingNewToday(userId, now);
    if (row.card.state === 0 && remainingNew !== null && remainingNew <= 0) {
      throw new ConflictError("Daily new-card limit reached");
    }
    const result = this.gradeFor(row, body.response, { durationMs: body.durationMs, easy: body.easy ?? false });
    const { card: fsrs, revlog } = await this.scheduler.review(row.card.fsrs, result.rating as FsrsGrade, now);
    const state = stateNumber(fsrs) as NumericState;
    return this.repo.runInTransaction(async (tx) => {
      const review = await tx.insertReview({
        cardId: row.card.id,
        userId,
        rating: result.rating,
        grade: result.grade,
        response: body.response,
        durationMs: body.durationMs,
        stateBefore: row.card.state,
        cardBefore: row.card.fsrs,
        revlog,
      });
      await tx.updateCardSchedule(row.card.id, { fsrs, state, dueAt: fsrs.dueAt });
      return {
        review: { id: review.id, rating: result.rating, grade: result.grade },
        card: toCardSummary({ ...row.card, fsrs, state, dueAt: fsrs.dueAt }),
        result,
      };
    });
  }

  /** Only the newest review of a card can be undone. It restores the card as it was before that review. */
  async undo(userId: string, reviewId: string): Promise<CardSummary> {
    const review = await this.repo.findReview(userId, reviewId);
    if (!review) throw new NotFoundError("Review");
    if ((await this.repo.latestReviewId(review.cardId)) !== review.id) throw new NotLatestReviewError();
    const row = await this.repo.findCardWithFlashcard(userId, review.cardId);
    if (!row) throw new NotFoundError("Card");
    const dueAt = reviveCard(review.cardBefore).dueAt;
    return this.repo.runInTransaction(async (tx) => {
      await tx.deleteReview(review.id);
      await tx.updateCardSchedule(row.card.id, { fsrs: review.cardBefore, state: review.stateBefore, dueAt });
      return toCardSummary({ ...row.card, fsrs: review.cardBefore, state: review.stateBefore, dueAt });
    });
  }

  /** Validated content with its fresh cards, ready to insert. */
  private async prepareCard(body: FlashcardBody): Promise<PreparedCard> {
    const content = parseContent(body.type, body.content);
    const fresh = await this.newCards(pluginFor(body.type).cardKeys(content), new Date());
    return { type: body.type, content, notes: body.notes ?? "", fresh };
  }

  private async newCards(keys: string[], now: Date): Promise<NewCardRow[]> {
    const rows: NewCardRow[] = [];
    for (const key of keys) {
      const fsrs = await this.scheduler.newCard(now);
      rows.push({ key, fsrs, state: stateNumber(fsrs) as NumericState, dueAt: fsrs.dueAt });
    }
    return rows;
  }

  /** Grades a response against the card. A response of the wrong kind or count is a 400. */
  private gradeFor(row: CardWithFlashcard, response: CardResponse, ctx?: GradeContext): GradeResult {
    const plugin = pluginFor(row.flashcard.type);
    const rendered = plugin.render(row.flashcard.content, row.card.key);
    if (response.kind === "reveal") {
      if (rendered.mode !== "reveal") throw new ResponseMismatchError("This card is answered by typing, not by revealing");
    } else {
      if (rendered.mode !== "type" && rendered.mode !== "choice") {
        throw new ResponseMismatchError("This card is answered by revealing, not by typing");
      }
      if (response.answers.length !== rendered.blanks) {
        throw new ResponseMismatchError(`Expected ${rendered.blanks} answers, got ${response.answers.length}`);
      }
    }
    return plugin.grade(row.flashcard.content, row.card.key, response, ctx);
  }

  private async toQueueItem(
    row: QueueRow,
    now: Date,
    withPreview: boolean,
    kpPath: { id: string; title: string }[],
  ): Promise<QueueItem> {
    // Revise never rates, so it skips the four preview computations (nextDue stays the current due date).
    const preview = withPreview ? await this.scheduler.preview(row.card.fsrs, now) : null;
    const iso = (card: FsrsCard) => card.dueAt.toISOString();
    const dueIso = row.card.dueAt.toISOString();
    return {
      cardId: row.card.id,
      flashcardId: row.flashcard.id,
      subjectId: row.subjectId,
      subjectTitle: row.subjectTitle,
      kpId: row.flashcard.kpId,
      kpTitle: row.kpTitle,
      kpPath: kpPath.length > 0 ? kpPath : [{ id: row.flashcard.kpId, title: row.kpTitle }],
      type: row.flashcard.type,
      key: row.card.key,
      state: STATE_NAMES[row.card.state] ?? "new",
      dueAt: row.card.dueAt.toISOString(),
      render: pluginFor(row.flashcard.type).render(row.flashcard.content, row.card.key),
      notes: row.flashcard.notes,
      nextDue: preview
        ? { "1": iso(preview["1"]), "2": iso(preview["2"]), "3": iso(preview["3"]), "4": iso(preview["4"]) }
        : { "1": dueIso, "2": dueIso, "3": dueIso, "4": dueIso },
    };
  }

  private async remainingNewToday(userId: string, now: Date): Promise<number | null> {
    const goal = await this.auth.getDailyNewCardGoal(userId);
    if (goal === null) return null;
    return Math.max(0, goal - (await this.introducedSince(userId, now)));
  }

  private introducedSince(userId: string, now: Date): Promise<number> {
    return this.repo.countNewIntroducedSince(userId, new Date(now.getTime() - DAY_MS));
  }

  private async requireKeyPoint(userId: string, kpId: string): Promise<void> {
    if (!(await this.keyPoints.findForUser(userId, kpId))) throw new NotFoundError("Key point");
  }

  private async requireSubject(userId: string, subjectId: string): Promise<void> {
    if (!(await this.subjects.findForUser(userId, subjectId))) throw new NotFoundError("Subject");
  }

  private async requireFlashcard(userId: string, id: string): Promise<FlashcardRow> {
    const row = await this.repo.findFlashcard(userId, id);
    if (!row) throw new NotFoundError("Flashcard");
    return row;
  }

  private async requireCard(userId: string, cardId: string): Promise<CardWithFlashcard> {
    const row = await this.repo.findCardWithFlashcard(userId, cardId);
    if (!row) throw new NotFoundError("Card");
    return row;
  }
}
