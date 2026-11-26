import { DefaultScheduler, type Grade } from "ts-fsrs";

type Scheduler = Awaited<ReturnType<typeof DefaultScheduler>>;
/** The full card shape ts-fsrs works with. Results are cast to it; the stored JSON is the same data. */
export type FsrsCard = Parameters<Scheduler["review"]>[0]["card"];
export type FsrsRevlog = ReturnType<Scheduler["review"]>["revlog"];
export type FsrsGrade = Grade;

export type FsrsOptions = { enableFuzz: boolean };

/** FSRS state as stored in the `state` column: 0 new, 1 learning, 2 review, 3 relearning. */
export function stateNumber(card: FsrsCard): number {
  return Number(card.state);
}

/**
 * Restores the Date fields that JSON turns into strings. ts-fsrs throws SRSSchemaError
 * on unrevived cards, so every card read from jsonb goes through here before use.
 */
export function reviveCard(json: unknown): FsrsCard {
  const raw = { ...(json as Record<string, unknown>) };
  raw.dueAt = toDate(raw.dueAt);
  if (raw.lastReviewAt === null || raw.lastReviewAt === undefined) {
    raw.lastReviewAt = null;
  } else {
    raw.lastReviewAt = toDate(raw.lastReviewAt);
  }
  return raw as unknown as FsrsCard;
}

function toDate(value: unknown): Date {
  return value instanceof Date ? value : new Date(value as string);
}

/** Thin singleton around ts-fsrs. The scheduler is created lazily on first use. */
export class FsrsScheduler {
  private scheduler: Promise<Scheduler> | null = null;

  constructor(private readonly options: FsrsOptions) {}

  private ready(): Promise<Scheduler> {
    this.scheduler ??= DefaultScheduler({ enableFuzz: this.options.enableFuzz });
    return this.scheduler;
  }

  async newCard(now: Date): Promise<FsrsCard> {
    const scheduler = await this.ready();
    return scheduler.newCard({ now }) as FsrsCard;
  }

  /** Applies a grade at `now`. The input card is not mutated. */
  // ts-fsrs types its input card with `stabilityFast`, which the stored card does not carry.
  // The argument is typed `never` at the call; the results are cast back to FsrsCard.
  async review(card: FsrsCard, grade: FsrsGrade, now: Date): Promise<{ card: FsrsCard; revlog: FsrsRevlog }> {
    const scheduler = await this.ready();
    const result = scheduler.review({ card: reviveCard(card), grade, now } as never);
    return { card: result.card as FsrsCard, revlog: result.revlog };
  }

  /** The next card for each rating, used to label the rating buttons. */
  async preview(card: FsrsCard, now: Date): Promise<Record<"1" | "2" | "3" | "4", FsrsCard>> {
    const scheduler = await this.ready();
    const out: Partial<Record<"1" | "2" | "3" | "4", FsrsCard>> = {};
    for (const item of scheduler.preview({ card: reviveCard(card), now } as never)) {
      out[String(item.grade) as "1" | "2" | "3" | "4"] = item.card as FsrsCard;
    }
    return out as Record<"1" | "2" | "3" | "4", FsrsCard>;
  }
}

