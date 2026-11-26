import { describe, expect, test } from "bun:test";
import { multipleChoicePlugin } from "./multiple-choice";

describe("multipleChoicePlugin", () => {
  const sample = {
    front: "Which Redis data structure does BullMQ primarily use for job queues?",
    choices: ["Lists & Sorted Sets", "HyperLogLog", "Geospatial indexes", "Bitmaps"],
    answerIndex: 0,
    extra: "BullMQ uses Lists for waiting/active jobs and Sorted Sets for delayed/prioritized jobs.",
  };

  test("validates choices count and answerIndex bounds", () => {
    expect(multipleChoicePlugin.schema.safeParse(sample).success).toBe(true);
    expect(multipleChoicePlugin.schema.safeParse({ front: "Q", choices: ["Only one"], answerIndex: 0 }).success).toBe(false);
    expect(multipleChoicePlugin.schema.safeParse({ front: "Q", choices: ["A", "B"], answerIndex: 2 }).success).toBe(false);
  });

  test("renders choice mode with options and answerIndex", () => {
    const rendered = multipleChoicePlugin.render(sample, "fwd");
    expect(rendered.mode).toBe("choice");
    expect(rendered.choices).toEqual(sample.choices);
    expect(rendered.answerIndex).toBe(0);
    expect(rendered.extra).toBe(sample.extra);
  });

  test("grades selected index and maps to FSRS rating", () => {
    const right = multipleChoicePlugin.grade(sample, "fwd", { kind: "type", answers: ["0"] });
    expect(right.grade).toBe("correct");
    expect(right.rating).toBe(3);

    const easy = multipleChoicePlugin.grade(sample, "fwd", { kind: "type", answers: ["0"] }, { durationMs: 1000, easy: true });
    expect(easy.rating).toBe(4);

    const wrong = multipleChoicePlugin.grade(sample, "fwd", { kind: "type", answers: ["2"] });
    expect(wrong.grade).toBe("wrong");
    expect(wrong.rating).toBe(1);
    expect(wrong.blanks[0]).toEqual({
      given: "Geospatial indexes",
      expected: "Lists & Sorted Sets",
      result: "wrong",
    });
  });
});
