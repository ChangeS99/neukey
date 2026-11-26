import { describe, expect, test } from "bun:test";
import { flashcardRegistry } from "./registry";
import { FLASHCARD_TYPES } from "./plugin";

describe("card keys", () => {
  test("registry covers every flashcard type", () => {
    expect(Object.keys(flashcardRegistry).sort()).toEqual([...FLASHCARD_TYPES].sort());
  });

  test("basic family keys", () => {
    const front = { front: "Q", back: "A" };
    expect(flashcardRegistry.basic!.cardKeys(front)).toEqual(["fwd"]);
    expect(flashcardRegistry.basic_reverse!.cardKeys(front)).toEqual(["fwd", "rev"]);
    expect(flashcardRegistry.reverse_only!.cardKeys(front)).toEqual(["rev"]);
    expect(flashcardRegistry.basic_optional_reverse!.cardKeys({ ...front, addReverse: true })).toEqual(["fwd", "rev"]);
    expect(flashcardRegistry.basic_optional_reverse!.cardKeys({ ...front, addReverse: false })).toEqual(["fwd"]);
  });

  test("type_in has one key", () => {
    expect(flashcardRegistry.type_in!.cardKeys({ front: "Q", back: "A" })).toEqual(["fwd"]);
  });

  test("cloze keys are one per distinct gap number, ascending", () => {
    const cloze = flashcardRegistry.cloze!;
    expect(cloze.cardKeys({ text: "{{c2::b}} {{c1::a}} {{c2::c}}" })).toEqual(["c1", "c2"]);
    expect(cloze.cardKeys({ text: "no gaps" })).toEqual([]);
  });
});
