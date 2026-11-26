import { z } from "zod";
import { trimmedText, type FlashcardTypePlugin, type GradeContext, type GradeResult } from "./plugin";

export type MultipleChoiceContent = {
  front: string;
  choices: string[];
  answerIndex: number;
  extra?: string;
};

const schema = z
  .object({
    front: trimmedText(5000),
    choices: z.array(trimmedText(2000)).min(2, "Add at least 2 choices").max(6, "At most 6 choices"),
    answerIndex: z.number().int().min(0, "Pick which choice is right"),
    extra: trimmedText(5000).optional(),
  })
  .refine((c) => c.answerIndex < c.choices.length, {
    message: "Pick which choice is right",
    path: ["answerIndex"],
  });

function gradeChoice(
  content: MultipleChoiceContent,
  choiceIndex: number,
  ctx: GradeContext = { durationMs: 0, easy: false },
): GradeResult {
  const valid = Number.isInteger(choiceIndex) && choiceIndex >= 0 && choiceIndex < content.choices.length;
  const given = valid ? content.choices[choiceIndex]! : "";
  const expected = content.choices[content.answerIndex] ?? "";
  const result = valid && choiceIndex === content.answerIndex ? "correct" : "wrong";
  const rating = result === "wrong" ? 1 : ctx.easy ? 4 : 3;
  return { grade: result, blanks: [{ given, expected, result }], rating };
}

/** Learner picks one of 2 to 6 choices. */
export const multipleChoicePlugin: FlashcardTypePlugin<MultipleChoiceContent> = {
  type: "multiple_choice",
  schema,
  cardKeys: () => ["fwd"],
  render: (content, key) => {
    if (key !== "fwd") throw new Error(`Unknown card key "${key}"`);
    return {
      mode: "choice",
      question: [{ kind: "text", text: content.front }],
      answer: [{ kind: "mark", text: content.choices[content.answerIndex] ?? "" }],
      blanks: 1,
      extra: content.extra ?? null,
      choices: content.choices,
      answerIndex: content.answerIndex,
    };
  },
  grade: (content, key, response, ctx) => {
    if (key !== "fwd") throw new Error(`Unknown card key "${key}"`);
    if (response.kind !== "type") throw new Error("Multiple choice cards need a selected choice index");
    const idx = Number.parseInt(response.answers[0] ?? "", 10);
    return gradeChoice(content, idx, ctx);
  },
};
