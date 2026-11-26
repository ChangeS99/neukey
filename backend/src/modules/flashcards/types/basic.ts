import { z } from "zod";
import { gradeReveal } from "../grading";
import { trimmedText, type FlashcardTypePlugin, type FlashcardType, type RenderedCard } from "./plugin";

type FrontBack = { front: string; back: string };
type BasicOptionalReverse = FrontBack & { addReverse: boolean };

const frontBack = z.object({ front: trimmedText(5000), back: trimmedText(5000) });

/** Reveal-mode card: the prompt side is the question, the other side is the answer. */
function revealCard(prompt: string, answer: string): RenderedCard {
  return {
    mode: "reveal",
    question: [{ kind: "text", text: prompt }],
    answer: [{ kind: "text", text: answer }],
    blanks: 0,
    extra: null,
  };
}

/** `fwd` asks with front and answers with back. `rev` is the mirror image. */
function renderFrontBack(content: FrontBack, key: string): RenderedCard {
  if (key === "fwd") return revealCard(content.front, content.back);
  if (key === "rev") return revealCard(content.back, content.front);
  throw new Error(`Unknown card key "${key}"`);
}

function gradeFrontBack(response: Parameters<FlashcardTypePlugin<FrontBack>["grade"]>[2]) {
  if (response.kind !== "reveal") throw new Error("Reveal cards need a reveal response");
  return gradeReveal(response);
}

function plugin<C extends FrontBack>(
  type: FlashcardType,
  schema: z.ZodType<C, unknown>,
  keys: (content: C) => string[],
): FlashcardTypePlugin<C> {
  return {
    type,
    schema,
    cardKeys: keys,
    render: (content, key) => renderFrontBack(content, key),
    grade: (_content, _key, response) => gradeFrontBack(response),
  };
}

export const basicPlugin = plugin<FrontBack>("basic", frontBack, () => ["fwd"]);

export const basicReversePlugin = plugin<FrontBack>("basic_reverse", frontBack, () => ["fwd", "rev"]);

export const reverseOnlyPlugin = plugin<FrontBack>("reverse_only", frontBack, () => ["rev"]);

export const basicOptionalReversePlugin = plugin<BasicOptionalReverse>(
  "basic_optional_reverse",
  frontBack.extend({ addReverse: z.boolean() }),
  (content) => (content.addReverse ? ["fwd", "rev"] : ["fwd"]),
);
