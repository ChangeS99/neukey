import { z } from "zod";
import { gradeTyped } from "../grading";
import { trimmedText, type FlashcardTypePlugin } from "./plugin";

export type TypeInContent = { front: string; back: string; alternatives?: string[] };

const schema = z.object({
  front: trimmedText(5000),
  back: trimmedText(200),
  alternatives: z.array(trimmedText(200)).max(10, "At most 10 alternatives").optional(),
});

/** The learner types `back`. Alternatives are accepted as correct but never shown as the answer. */
export const typeInPlugin: FlashcardTypePlugin<TypeInContent> = {
  type: "type_in",
  schema,
  cardKeys: () => ["fwd"],
  render: (content, key) => {
    if (key !== "fwd") throw new Error(`Unknown card key "${key}"`);
    return {
      mode: "type",
      question: [
        { kind: "text", text: content.front },
        { kind: "blank", hint: null },
      ],
      answer: [{ kind: "mark", text: content.back }],
      blanks: 1,
      extra: null,
    };
  },
  grade: (content, key, response, ctx) => {
    if (key !== "fwd") throw new Error(`Unknown card key "${key}"`);
    if (response.kind !== "type") throw new Error("Type-in cards need typed answers");
    return gradeTyped([{ given: response.answers[0] ?? "", expected: content.back, alternatives: content.alternatives }], ctx);
  },
};
