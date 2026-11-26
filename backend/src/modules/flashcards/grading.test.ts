import { describe, expect, test } from "bun:test";
import { editDistance, gradeBlank, gradeCard, gradeReveal, gradeTyped, isSlow, normalise, ratingForTyped } from "./grading";

describe("normalise", () => {
  test("strips accents, case, edge punctuation and collapses whitespace", () => {
    expect(normalise("  Café   au   LAIT!! ")).toBe("cafe au lait");
  });

  test("strips only leading and trailing edge punctuation", () => {
    expect(normalise('"Hello, world."')).toBe("hello, world");
  });

  test("empty stays empty", () => {
    expect(normalise("   ...  ")).toBe("");
  });
});

describe("editDistance", () => {
  test("classic Levenshtein", () => {
    expect(editDistance("kitten", "sitting")).toBe(3);
  });

  test("adjacent transposition costs one", () => {
    expect(editDistance("acbd", "abcd")).toBe(1);
  });
});

describe("typo grading", () => {
  test("exact after normalising is correct", () => {
    expect(gradeBlank("  paris.", "Paris").result).toBe("correct");
  });

  test("one typo in a word of 4+ chars is almost", () => {
    expect(gradeBlank("helo", "hello").result).toBe("almost");
  });

  test("short words get no typo allowance", () => {
    expect(gradeBlank("cta", "cat").result).toBe("wrong");
  });

  test("allowance grows with length: max(1, floor(len/6))", () => {
    // length 12 allows 2 edits
    expect(gradeBlank("photosynthesi", "photosynthesis").result).toBe("almost");
    expect(gradeBlank("photosyntesi", "photosynthesis").result).toBe("almost");
    expect(gradeBlank("photsyntheis", "photosynthesis").result).toBe("almost");
    expect(gradeBlank("phtsynthis", "photosynthesis").result).toBe("wrong");
  });

  test("empty answer is always wrong", () => {
    expect(gradeBlank("", "a").result).toBe("wrong");
    expect(gradeBlank("   ", "abcd").result).toBe("wrong");
  });

  test("alternatives count as correct", () => {
    expect(gradeBlank("USA", "United States", ["USA"]).result).toBe("correct");
  });

  test("card verdict: any wrong wins, then almost, else correct", () => {
    const correct = gradeBlank("a", "a");
    const almost = gradeBlank("helo", "hello");
    const wrong = gradeBlank("", "x");
    expect(gradeCard([correct, correct])).toBe("correct");
    expect(gradeCard([correct, almost])).toBe("almost");
    expect(gradeCard([almost, wrong])).toBe("wrong");
  });
});

describe("rating", () => {
  test("slow threshold is max(20s, 4s + 150ms per expected char)", () => {
    expect(isSlow(20_000, 0)).toBe(false);
    expect(isSlow(20_001, 0)).toBe(true);
    // 200 chars: 4000 + 30000 = 34000 ms
    expect(isSlow(34_000, 200)).toBe(false);
    expect(isSlow(34_001, 200)).toBe(true);
  });

  test("wrong is Again", () => {
    expect(ratingForTyped("wrong", { durationMs: 0, easy: true, expectedChars: 5 })).toBe(1);
  });

  test("almost is Hard, even when fast and easy", () => {
    expect(ratingForTyped("almost", { durationMs: 1000, easy: true, expectedChars: 5 })).toBe(2);
  });

  test("correct but slow is Hard, even when easy", () => {
    expect(ratingForTyped("correct", { durationMs: 60_000, easy: true, expectedChars: 5 })).toBe(2);
  });

  test("correct is Good", () => {
    expect(ratingForTyped("correct", { durationMs: 1000, easy: false, expectedChars: 5 })).toBe(3);
  });

  test("correct with easy is Easy", () => {
    expect(ratingForTyped("correct", { durationMs: 1000, easy: true, expectedChars: 5 })).toBe(4);
  });

  test("gradeTyped maps a full typed response", () => {
    const fast = gradeTyped([{ given: "Paris", expected: "Paris" }], { durationMs: 2000, easy: false });
    expect(fast).toMatchObject({ grade: "correct", rating: 3 });
    const easy = gradeTyped([{ given: "Paris", expected: "Paris" }], { durationMs: 2000, easy: true });
    expect(easy.rating).toBe(4);
    const typo = gradeTyped([{ given: "Pariss", expected: "Paris" }], { durationMs: 2000, easy: true });
    expect(typo).toMatchObject({ grade: "almost", rating: 2 });
  });

  test("gradeReveal passes the learner's rating through with no grade", () => {
    expect(gradeReveal({ kind: "reveal", rating: 2 })).toEqual({ grade: null, blanks: [], rating: 2 });
  });
});
