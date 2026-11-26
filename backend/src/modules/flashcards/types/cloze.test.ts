import { describe, expect, test } from "bun:test";
import { clozePlugin, gapProblems, parseGaps } from "./cloze";

describe("cloze parsing", () => {
  test("reads gap number, answer and hint", () => {
    expect(parseGaps("The {{c1::mitochondria::organelle}} makes {{c2::ATP}}.")).toEqual([
      { number: 1, answer: "mitochondria", hint: "organelle" },
      { number: 2, answer: "ATP", hint: null },
    ]);
  });

  test("trims answers and treats an empty hint as none", () => {
    expect(parseGaps("{{c1:: Paris ::  }}")).toEqual([{ number: 1, answer: "Paris", hint: null }]);
  });

  test("answers may span lines", () => {
    expect(parseGaps("{{c1::line one\nline two}}")[0]?.answer).toBe("line one\nline two");
  });

  test("no gaps is a problem", () => {
    expect(gapProblems("plain text")).toEqual(["Add at least one gap like {{c1::answer}}"]);
  });

  test("empty answer is a problem", () => {
    expect(gapProblems("{{c1::   }}")).toContain("Every gap needs an answer, like {{c1::answer}}");
  });

  test("numbers outside 1 to 50 are a problem", () => {
    expect(gapProblems("{{c0::a}}")).toEqual(["Gap numbers must be from 1 to 50"]);
    expect(gapProblems("{{c51::a}}")).toEqual(["Gap numbers must be from 1 to 50"]);
    expect(gapProblems("{{c50::a}}")).toEqual([]);
  });

  test("schema rejects content without gaps", () => {
    const result = clozePlugin.schema.safeParse({ text: "no gaps here" });
    expect(result.success).toBe(false);
  });
});

describe("cloze rendering", () => {
  const text = "A {{c1::cat::animal}} and a {{c2::dog}} and {{c1::bird}}.";

  test("question hides every gap with the card's number, shows others as plain text", () => {
    const card = clozePlugin.render({ text }, "c1");
    expect(card.mode).toBe("reveal");
    expect(card.question).toEqual([
      { kind: "text", text: "A " },
      { kind: "blank", hint: "animal" },
      { kind: "text", text: " and a dog and " },
      { kind: "blank", hint: null },
      { kind: "text", text: "." },
    ]);
    expect(card.blanks).toBe(0);
  });

  test("answer marks hidden gaps and keeps the rest as text", () => {
    const card = clozePlugin.render({ text }, "c1");
    expect(card.answer).toEqual([
      { kind: "text", text: "A " },
      { kind: "mark", text: "cat" },
      { kind: "text", text: " and a dog and " },
      { kind: "mark", text: "bird" },
      { kind: "text", text: "." },
    ]);
  });

  test("typeIn gives one blank per hidden gap, in text order", () => {
    const card = clozePlugin.render({ text, typeIn: true }, "c1");
    expect(card.mode).toBe("type");
    expect(card.blanks).toBe(2);
  });

  test("extra is shown when present and null otherwise", () => {
    expect(clozePlugin.render({ text, extra: " note " }, "c2").extra).toBe("note");
    expect(clozePlugin.render({ text, extra: "   " }, "c2").extra).toBeNull();
    expect(clozePlugin.render({ text }, "c2").extra).toBeNull();
  });

  test("grades typed answers per hidden gap", () => {
    const content = { text, typeIn: true };
    const result = clozePlugin.grade(content, "c1", { kind: "type", answers: ["cat", "bird"] }, { durationMs: 1000, easy: false });
    expect(result).toMatchObject({ grade: "correct", rating: 3 });
    const wrong = clozePlugin.grade(content, "c1", { kind: "type", answers: ["cat", "fish"] }, { durationMs: 1000, easy: false });
    expect(wrong).toMatchObject({ grade: "wrong", rating: 1 });
  });

  test("rejects an unknown card key", () => {
    expect(() => clozePlugin.render({ text }, "x1")).toThrow();
  });
});
