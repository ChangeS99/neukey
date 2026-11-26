import { describe, expect, test } from "bun:test";
import { cardLabel } from "./flashcards.service";

describe("cardLabel", () => {
  test("forward cards show the front", () => {
    expect(cardLabel("fwd", { front: "Capital of France?", back: "Paris" })).toBe("Capital of France?");
  });

  test("reverse cards show the back", () => {
    expect(cardLabel("rev", { front: "Paris", back: "Capital of France" })).toBe("Capital of France");
  });

  test("cloze gaps show their answers, hints dropped", () => {
    expect(cardLabel("c1", { text: "{{c1::Paris}} is the capital of {{c2::France::country}}." })).toBe("Paris is the capital of France.");
  });

  test("long text is cut", () => {
    const label = cardLabel("fwd", { front: "x".repeat(300), back: "y" });
    expect(label.length).toBe(140);
    expect(label.endsWith("…")).toBe(true);
  });
});
