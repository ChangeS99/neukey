import { z } from "zod";
import { gradeReveal, gradeTyped } from "../grading";
import { trimmedText, type FlashcardTypePlugin, type RenderedCard, type Segment } from "./plugin";

export type ClozeContent = { text: string; extra?: string; typeIn?: boolean };

export type Gap = { number: number; answer: string; hint: string | null };

/** Parts of the text in order: literal text and gaps. */
export type Part = { kind: "text"; text: string } | ({ kind: "gap" } & Gap);

const GAP_PATTERN = /\{\{c(\d+)::((?:(?!\}\}|::).)+?)(?:::((?:(?!\}\}).)*?))?\}\}/gs;
const CARD_KEY = /^c(\d+)$/;
export const MAX_GAP_NUMBER = 50;

/** Splits cloze text into literal parts and gaps. Answers and hints are trimmed. */
export function parseParts(text: string): Part[] {
  const parts: Part[] = [];
  let last = 0;
  for (const match of text.matchAll(GAP_PATTERN)) {
    const start = match.index ?? 0;
    if (start > last) parts.push({ kind: "text", text: text.slice(last, start) });
    const hint = (match[3] ?? "").trim();
    parts.push({ kind: "gap", number: Number(match[1]), answer: (match[2] ?? "").trim(), hint: hint === "" ? null : hint });
    last = start + match[0].length;
  }
  if (last < text.length) parts.push({ kind: "text", text: text.slice(last) });
  return parts;
}

/** Gaps only, in text order. */
export function parseGaps(text: string): Gap[] {
  return parseParts(text).flatMap((part) => (part.kind === "gap" ? [{ number: part.number, answer: part.answer, hint: part.hint }] : []));
}

/** Problems with the gaps, as messages. Empty when the content is valid. */
export function gapProblems(text: string): string[] {
  const gaps = parseGaps(text);
  if (gaps.length === 0) return ["Add at least one gap like {{c1::answer}}"];
  const problems: string[] = [];
  for (const gap of gaps) {
    if (gap.number < 1 || gap.number > MAX_GAP_NUMBER) problems.push(`Gap numbers must be from 1 to ${MAX_GAP_NUMBER}`);
    if (gap.answer === "") problems.push("Every gap needs an answer, like {{c1::answer}}");
  }
  return [...new Set(problems)];
}

/** Ordered distinct gap numbers, one card each. */
export function cardNumbers(text: string): number[] {
  return [...new Set(parseGaps(text).map((gap) => gap.number))].sort((a, b) => a - b);
}

/** Join adjacent text segments and drop empty ones. */
function joinText(segments: Segment[]): Segment[] {
  const out: Segment[] = [];
  for (const segment of segments) {
    const previous = out[out.length - 1];
    if (segment.kind === "text") {
      if (segment.text === "") continue;
      if (previous?.kind === "text") {
        previous.text += segment.text;
        continue;
      }
    }
    out.push({ ...segment });
  }
  return out;
}

function keyNumber(key: string): number {
  const match = CARD_KEY.exec(key);
  if (!match) throw new Error(`Unknown card key "${key}"`);
  return Number(match[1]);
}

export const clozePlugin: FlashcardTypePlugin<ClozeContent> = {
  type: "cloze",
  schema: z
    .object({
      text: trimmedText(5000),
      extra: z.string().trim().max(5000).optional(),
      typeIn: z.boolean().optional(),
    })
    .superRefine((content, ctx) => {
      for (const message of new Set(gapProblems(content.text))) {
        ctx.addIssue({ code: "custom", message, path: ["text"] });
      }
    }),
  cardKeys: (content) => cardNumbers(content.text).map((n) => `c${n}`),
  render: (content, key): RenderedCard => {
    const target = keyNumber(key);
    const hidden = (gap: Gap) => gap.number === target;
    const question: Segment[] = [];
    const answer: Segment[] = [];
    for (const part of parseParts(content.text)) {
      if (part.kind === "text") {
        question.push({ kind: "text", text: part.text });
        answer.push({ kind: "text", text: part.text });
      } else if (hidden(part)) {
        question.push({ kind: "blank", hint: part.hint });
        answer.push({ kind: "mark", text: part.answer });
      } else {
        question.push({ kind: "text", text: part.answer });
        answer.push({ kind: "text", text: part.answer });
      }
    }
    const blanks = content.typeIn ? parseGaps(content.text).filter(hidden).length : 0;
    return {
      mode: content.typeIn ? "type" : "reveal",
      question: joinText(question),
      answer: joinText(answer),
      blanks,
      extra: content.extra?.trim() ? content.extra.trim() : null,
    };
  },
  grade: (content, key, response, ctx) => {
    const target = keyNumber(key);
    if (response.kind === "reveal") return gradeReveal(response);
    if (!content.typeIn) throw new Error("Reveal cards need a reveal response");
    const hidden = parseGaps(content.text).filter((gap) => gap.number === target);
    return gradeTyped(
      hidden.map((gap, i) => ({ given: response.answers[i] ?? "", expected: gap.answer })),
      ctx,
    );
  },
};
