import { z } from "zod";

export const FLASHCARD_TYPES = [
  "basic",
  "basic_reverse",
  "reverse_only",
  "basic_optional_reverse",
  "type_in",
  "cloze",
  "multiple_choice",
] as const;
export type FlashcardType = (typeof FLASHCARD_TYPES)[number];

export type Segment = { kind: "text"; text: string } | { kind: "blank"; hint: string | null } | { kind: "mark"; text: string };

export type RenderedCard = {
  mode: "reveal" | "type" | "choice";
  question: Segment[];
  answer: Segment[];
  blanks: number;
  extra: string | null;
  choices?: string[];
  answerIndex?: number;
};

export type CardResponse = { kind: "reveal"; rating: 1 | 2 | 3 | 4 } | { kind: "type"; answers: string[] };

export type Verdict = "correct" | "almost" | "wrong";

export type BlankResult = { given: string; expected: string; result: Verdict };

export type GradeResult = { grade: Verdict | null; blanks: BlankResult[]; rating: 1 | 2 | 3 | 4 };

/** Timing and the easy flag, needed only to turn a typed answer into a rating. */
export type GradeContext = { durationMs: number; easy: boolean };

/** One plugin per flashcard type. Phase 2+ types are added here without touching the service. */
export interface FlashcardTypePlugin<C> {
  type: FlashcardType;
  schema: z.ZodType<C, unknown>;
  /** Ordered, unique card keys. */
  cardKeys(content: C): string[];
  render(content: C, key: string): RenderedCard;
  /** Pure. `ctx` only matters for typed answers; `check` passes the defaults. */
  grade(content: C, key: string, response: CardResponse, ctx?: GradeContext): GradeResult;
}

/** Trimmed text of 1 to `max` characters, the length rule every flashcard field shares. */
export const trimmedText = (max: number) => z.string().trim().min(1, `Must be 1 to ${max} characters`).max(max, `Must be 1 to ${max} characters`);
