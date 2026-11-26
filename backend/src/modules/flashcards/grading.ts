import type { BlankResult, CardResponse, GradeContext, GradeResult, Verdict } from "./types/plugin";

const EDGE_PUNCTUATION = /^[.,;:!?"']+|[.,;:!?"']+$/g;
const MIN_FUZZY_LENGTH = 4;

/** Accent-, case-, whitespace- and edge-punctuation-insensitive form of an answer. */
export function normalise(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ")
    .replace(EDGE_PUNCTUATION, "")
    .trim();
}

/** Optimal string alignment distance (Damerau with no substring edited twice), by code point. */
export function editDistance(a: string, b: string): number {
  const x = Array.from(a);
  const y = Array.from(b);
  const d: number[][] = [];
  for (let i = 0; i <= x.length; i++) d.push(new Array<number>(y.length + 1).fill(0));
  for (let i = 0; i <= x.length; i++) d[i]![0] = i;
  for (let j = 0; j <= y.length; j++) d[0]![j] = j;
  for (let i = 1; i <= x.length; i++) {
    for (let j = 1; j <= y.length; j++) {
      const cost = x[i - 1] === y[j - 1] ? 0 : 1;
      let best = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && x[i - 1] === y[j - 2] && x[i - 2] === y[j - 1]) best = Math.min(best, d[i - 2]![j - 2]! + 1);
      d[i]![j] = best;
    }
  }
  return d[x.length]![y.length]!;
}

/** Grades one typed answer against its expected text. `alternatives` count only as correct. */
export function gradeBlank(given: string, expected: string, alternatives: string[] = []): BlankResult {
  const answer = normalise(given);
  const target = normalise(expected);
  const result: Verdict = (() => {
    if (answer === "") return "wrong";
    if (answer === target || alternatives.some((alt) => normalise(alt) === answer)) return "correct";
    const length = Array.from(target).length;
    if (length >= MIN_FUZZY_LENGTH && editDistance(answer, target) <= Math.max(1, Math.floor(length / 6))) return "almost";
    return "wrong";
  })();
  return { given, expected, result };
}

/** Whole-card verdict: any wrong blank is wrong, else any almost blank is almost, else correct. */
export function gradeCard(blanks: BlankResult[]): Verdict {
  if (blanks.some((b) => b.result === "wrong")) return "wrong";
  if (blanks.some((b) => b.result === "almost")) return "almost";
  return "correct";
}

/** Slow means taking longer than max(20 s, 4 s + 150 ms per expected character). */
export function isSlow(durationMs: number, expectedChars: number): boolean {
  return durationMs > Math.max(20_000, 4_000 + 150 * expectedChars);
}

/** wrong: Again. almost or slow correct: Hard. correct: Good, or Easy when the learner says so. */
export function ratingForTyped(grade: Verdict, ctx: GradeContext & { expectedChars: number }): 1 | 2 | 3 | 4 {
  if (grade === "wrong") return 1;
  if (grade === "almost") return 2;
  if (isSlow(ctx.durationMs, ctx.expectedChars)) return 2;
  return ctx.easy ? 4 : 3;
}

/** Grades a typed response given one (given, expected, alternatives) triple per blank. */
export function gradeTyped(
  pairs: { given: string; expected: string; alternatives?: string[] }[],
  ctx: GradeContext = { durationMs: 0, easy: false },
): GradeResult {
  const blanks = pairs.map((p) => gradeBlank(p.given, p.expected, p.alternatives));
  const grade = gradeCard(blanks);
  const expectedChars = pairs.reduce((sum, p) => sum + Array.from(p.expected.trim()).length, 0);
  return { grade, blanks, rating: ratingForTyped(grade, { ...ctx, expectedChars }) };
}

/** Reveal responses are rated by the learner, so there is nothing to grade. */
export function gradeReveal(response: Extract<CardResponse, { kind: "reveal" }>): GradeResult {
  return { grade: null, blanks: [], rating: response.rating };
}
