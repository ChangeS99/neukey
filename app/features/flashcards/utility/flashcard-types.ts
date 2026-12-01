import type { FlashcardType } from "@/lib/api/flashcards";

/** Labels and order for the editor's type select. */
export const FLASHCARD_TYPE_OPTIONS: { value: FlashcardType; label: string; hint: string }[] = [
  { value: "basic", label: "Basic", hint: "One card: front to back." },
  { value: "basic_reverse", label: "Basic and reversed", hint: "Two cards: front to back, and back to front." },
  { value: "reverse_only", label: "Reversed only", hint: "One card: back to front." },
  {
    value: "basic_optional_reverse",
    label: "Basic with optional reverse",
    hint: "One card, plus a reversed card if you tick the box.",
  },
  { value: "type_in", label: "Type the answer", hint: "You type the answer, and it is checked." },
  { value: "cloze", label: "Cloze", hint: "Hide words inside a sentence with {{c1::…}} gaps." },
  { value: "multiple_choice", label: "Multiple choice", hint: "Pick the right answer from 2 to 6 options." },
];

export const typeLabel = (type: FlashcardType): string =>
  FLASHCARD_TYPE_OPTIONS.find((o) => o.value === type)?.label ?? type;

/** Lowercased searchable text across all fields of a flashcard. */
export function flashcardSearchText(type: FlashcardType, content: Record<string, unknown>): string {
  const parts: string[] = [typeLabel(type)];
  for (const key of ["front", "back", "text", "extra"] as const) {
    if (typeof content[key] === "string") parts.push(content[key] as string);
  }
  for (const key of ["choices", "alternatives"] as const) {
    const arr = content[key];
    if (Array.isArray(arr)) {
      for (const item of arr) {
        if (typeof item === "string") parts.push(item);
      }
    }
  }
  return parts.join(" ").toLowerCase();
}

export type BasicContent = { front: string; back: string };
export type BasicReverseContent = BasicContent & { addReverse?: boolean };
export type OptionalReverseContent = BasicContent & { addReverse: boolean };
export type TypeInContent = BasicContent & { alternatives?: string[] };
export type ClozeContent = { text: string; extra?: string; typeIn?: boolean };

export type FormValues = {
  type: FlashcardType;
  front: string;
  back: string;
  addReverse: boolean;
  alternatives: string[];
  text: string;
  extra: string;
  typeIn: boolean;
  choices: string[];
  answerIndex: number;
};

export const EMPTY_FORM: FormValues = {
  type: "basic",
  front: "",
  back: "",
  addReverse: false,
  alternatives: [],
  text: "",
  extra: "",
  typeIn: false,
  choices: ["", ""],
  answerIndex: 0,
};

/** Maps saved content back into editor fields. Unknown fields are ignored. */
export function formFromFlashcard(type: FlashcardType, content: Record<string, unknown>): FormValues {
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const rawChoices = Array.isArray(content.choices) ? content.choices.filter((c): c is string => typeof c === "string") : [];
  const choices = rawChoices.length >= 2 ? rawChoices : ["", ""];
  const rawIndex = typeof content.answerIndex === "number" && Number.isInteger(content.answerIndex) ? content.answerIndex : 0;
  const answerIndex = rawIndex >= 0 && rawIndex < choices.length ? rawIndex : 0;
  return {
    ...EMPTY_FORM,
    type,
    front: str(content.front),
    back: str(content.back),
    addReverse: content.addReverse === true,
    alternatives: Array.isArray(content.alternatives) ? content.alternatives.filter((a) => typeof a === "string") : [],
    text: str(content.text),
    extra: str(content.extra),
    typeIn: content.typeIn === true,
    choices,
    answerIndex,
  };
}

/** Narrows an unknown JSON value to an object, so its fields can be read. */
export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function stripTags(value: string): string {
  return value
    .replace(/<(?:span|div)\b[^>]*data-latex=(?:"([^"]*)"|'([^']*)')[^>]*>\s*<\/(?:span|div)>/gi, (_m, a, b) => ` ${a ?? b ?? ""} `)
    .replace(/<img\b[^>]*>/gi, " [image] ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Plain text for a list row. Cloze shows gaps as [answer]; rich HTML is stripped to plain text. */
export function previewText(type: FlashcardType, content: Record<string, unknown>): string {
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  if (type === "cloze") return stripTags(str(content.text).replace(CLOZE_GAP_RE, (_m, _n, answer) => `[${answer}]`));
  if (type === "reverse_only") return stripTags(str(content.back));
  return stripTags(str(content.front));
}

// ---- Cloze ----

/** Same grammar as the server: `{{c<N>::answer}}` or `{{c<N>::answer::hint}}`. */
export const CLOZE_GAP_RE = /\{\{c(\d+)::((?:(?!\}\}|::).)+?)(?:::((?:(?!\}\}).)*?))?\}\}/gs;

export type ClozeGap = { number: number; answer: string; hint: string | null };

export function parseClozeGaps(text: string): ClozeGap[] {
  return [...text.matchAll(CLOZE_GAP_RE)].map((m) => ({
    number: Number(m[1]),
    answer: m[2] ?? "",
    hint: m[3] ?? null,
  }));
}

/** Distinct gap numbers in ascending order. Each becomes one card. */
export function clozeCardNumbers(text: string): number[] {
  return [...new Set(parseClozeGaps(text).map((g) => g.number))].sort((a, b) => a - b);
}

/** The number a new "Make gap" should use: one more than the highest in use, capped at 50. */
export function nextClozeNumber(text: string): number {
  const nums = parseClozeGaps(text).map((g) => g.number);
  return Math.min(50, (nums.length ? Math.max(...nums) : 0) + 1);
}

/** The last gap number in the text, for the "same number" toggle. */
export function lastClozeNumber(text: string): number | null {
  const gaps = parseClozeGaps(text);
  return gaps.length ? gaps[gaps.length - 1].number : null;
}

// ---- Validation (mirrors the server limits) ----

export type FormErrors = Partial<Record<keyof FormValues | "alternatives" | "form", string>>;

const len = (s: string) => s.trim().length;

export function validateForm(v: FormValues): FormErrors {
  const e: FormErrors = {};
  if (v.type === "cloze") {
    if (len(v.text) === 0) e.text = "Write the text, then mark gaps.";
    else if (len(v.text) > 5000) e.text = "Keep the text under 5000 characters.";
    else if (parseClozeGaps(v.text).length === 0) e.text = "Add at least one gap like {{c1::answer}}.";
    else if (parseClozeGaps(v.text).some((g) => g.answer.trim() === "")) e.text = "Every gap needs an answer.";
    else if (parseClozeGaps(v.text).some((g) => g.number < 1 || g.number > 50))
      e.text = "Gap numbers must be between 1 and 50.";
    if (v.extra.length > 5000) e.extra = "Keep the note under 5000 characters.";
    return e;
  }
  if (v.type === "multiple_choice") {
    if (len(stripTags(v.front)) === 0) e.front = "Write the question.";
    else if (len(v.front) > 5000) e.front = "Keep this under 5000 characters.";
    if (v.choices.length < 2 || v.choices.length > 6) e.choices = "Add 2 to 6 choices.";
    else if (v.choices.some((c) => len(stripTags(c)) === 0 || len(c) > 2000))
      e.choices = "Each choice needs 1 to 2000 characters.";
    else if (v.answerIndex < 0 || v.answerIndex >= v.choices.length) e.answerIndex = "Pick which choice is right.";
    if (v.extra.length > 5000) e.extra = "Keep the note under 5000 characters.";
    return e;
  }
  if (len(stripTags(v.front)) === 0) e.front = v.type === "reverse_only" ? "Write the back side first." : "Write the front side.";
  else if (len(v.front) > 5000) e.front = "Keep this under 5000 characters.";
  if (len(v.type === "type_in" ? v.back : stripTags(v.back)) === 0) e.back = "Write the answer.";
  else if (len(v.back) > 5000) e.back = "Keep this under 5000 characters.";
  if (v.type === "type_in") {
    if (len(v.back) > 200) e.back = "Typed answers must be 200 characters or fewer.";
    if (v.alternatives.length > 10) e.alternatives = "Add at most 10 alternatives.";
    else if (v.alternatives.some((a) => len(a) === 0 || len(a) > 200))
      e.alternatives = "Each alternative needs 1 to 200 characters.";
  }
  return e;
}

/** The content object the API expects for the chosen type. */
export function toContent(v: FormValues): Record<string, unknown> {
  switch (v.type) {
    case "basic":
    case "basic_reverse":
    case "reverse_only":
      return { front: v.front.trim(), back: v.back.trim() };
    case "basic_optional_reverse":
      return { front: v.front.trim(), back: v.back.trim(), addReverse: v.addReverse };
    case "type_in": {
      const alternatives = v.alternatives.map((a) => a.trim()).filter(Boolean);
      return { front: v.front.trim(), back: v.back.trim(), ...(alternatives.length ? { alternatives } : {}) };
    }
    case "cloze":
      return { text: v.text.trim(), ...(v.extra.trim() ? { extra: v.extra.trim() } : {}), typeIn: v.typeIn };
    case "multiple_choice":
      return {
        front: v.front.trim(),
        choices: v.choices.map((c) => c.trim()),
        answerIndex: v.answerIndex,
        ...(v.extra.trim() ? { extra: v.extra.trim() } : {}),
      };
  }
}

/** How many cards the current form will make, for the live preview. */
export function cardCountFor(v: FormValues): number {
  switch (v.type) {
    case "basic":
    case "reverse_only":
    case "type_in":
    case "multiple_choice":
      return 1;
    case "basic_reverse":
      return 2;
    case "basic_optional_reverse":
      return v.addReverse ? 2 : 1;
    case "cloze":
      return clozeCardNumbers(v.text).length;
  }
}
