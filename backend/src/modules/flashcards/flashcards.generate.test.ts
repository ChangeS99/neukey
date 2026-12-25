import { describe, expect, test } from "bun:test";
import { buildFactcheckPrompt, buildFlashcardsPrompt, type MaterialSource } from "./flashcards.generate-prompt";
import { cardText, cleanDrafts, dedupeKey } from "./flashcards.generate";
import { mapChecks } from "./flashcards.factcheck";
import { generateFlashcardsDto, llmFlashcardsSchema, type DraftSource } from "./flashcards.dto";
import { parseJsonReply } from "@/shared/llm/json";
import type { WebPage } from "@/shared/web/web-tools";

const noteSource: DraftSource = { kind: "note", id: "note-1", title: "Capitals" };
const sources = new Map<string, DraftSource>([["N1", noteSource]]);

const basic = (front: string, back = "Answer") => ({ type: "basic", content: { front, back }, source: "N1" });

describe("cleanDrafts", () => {
  test("drops cards whose type was not requested", () => {
    const out = cleanDrafts([basic("Q1"), { type: "cloze", content: { text: "{{c1::Paris}} is the capital of France." }, source: null }], {
      types: ["basic"],
      existing: [],
      count: 5,
      sources,
    });
    expect(out.map((d) => d.type)).toEqual(["basic"]);
  });

  test("drops content that fails the type's schema", () => {
    const out = cleanDrafts([{ type: "basic", content: { front: "Only a front" }, source: null }, basic("Good")], {
      types: ["basic"],
      existing: [],
      count: 5,
      sources,
    });
    expect(out.map((d) => (d.content as { front: string }).front)).toEqual(["Good"]);
  });

  test("drops duplicates within the batch, ignoring case and extra whitespace", () => {
    const out = cleanDrafts([basic("What is  X?"), basic("what is x?"), basic("What is y?")], {
      types: ["basic"],
      existing: [],
      count: 5,
      sources,
    });
    expect(out.length).toBe(2);
  });

  test("drops cards that repeat an existing card", () => {
    const out = cleanDrafts([basic("Capital of France?"), basic("Capital of Spain?")], {
      types: ["basic"],
      existing: ["  capital OF france? "],
      count: 5,
      sources,
    });
    expect(out.map((d) => (d.content as { front: string }).front)).toEqual(["Capital of Spain?"]);
  });

  test("an exact count caps at exactly that many cards", () => {
    const raw = ["A", "B", "C", "D", "E", "F"].map((f) => basic(`Question ${f}`));
    expect(cleanDrafts(raw, { types: ["basic"], existing: [], count: 2, sources }).length).toBe(2);
  });

  test("auto caps at 30 cards", () => {
    const raw = Array.from({ length: 40 }, (_, i) => basic(`Question ${i}`));
    expect(cleanDrafts(raw, { types: ["basic"], existing: [], count: "auto", sources }).length).toBe(30);
  });

  test("maps known source labels and nulls unknown ones", () => {
    const out = cleanDrafts([basic("Known"), { ...basic("Unknown"), source: "N9" }, { ...basic("None"), source: null }], {
      types: ["basic"],
      existing: [],
      count: 5,
      sources,
    });
    expect(out.map((d) => d.source)).toEqual([noteSource, null, null]);
  });

  test("keeps the parsed content, not the raw input", () => {
    const out = cleanDrafts([{ type: "basic", content: { front: "Q", back: "A", extra: "dropped" }, source: null }], {
      types: ["basic"],
      existing: [],
      count: 5,
      sources,
    });
    expect(out[0]?.content).toEqual({ front: "Q", back: "A" });
  });
});

describe("cardText and dedupeKey", () => {
  test("reads front or cloze text", () => {
    expect(cardText({ front: "Q" })).toBe("Q");
    expect(cardText({ text: "{{c1::A}} is B" })).toBe("{{c1::A}} is B");
    expect(cardText(null)).toBeNull();
  });

  test("normalises case and whitespace", () => {
    expect(dedupeKey("  Hello\n  World ")).toBe("hello world");
  });
});

describe("mapChecks", () => {
  const cards = [
    { type: "basic" as const, content: { front: "Q", back: "A" } },
    { type: "basic" as const, content: { front: "Q2", back: "A2" } },
  ];
  const pages: WebPage[] = [{ url: "https://example.test/read", title: "Read page", text: "body" }];

  test("citations are limited to read pages and titled from the page", () => {
    const [check] = mapChecks(
      [{ index: 0, verdict: "ok", note: "Supported.", suggestion: null, citations: ["https://example.test/read", "https://other.test/unread"] }],
      [cards[0]!],
      pages,
    );
    expect(check?.citations).toEqual([{ title: "Read page", url: "https://example.test/read" }]);
  });

  test("a suggestion with the wrong type is dropped", () => {
    const [check] = mapChecks(
      [{ index: 0, verdict: "issue", note: "Wrong.", suggestion: { type: "cloze", content: { text: "{{c1::X}} y" } }, citations: [] }],
      [cards[0]!],
      pages,
    );
    expect(check?.suggestion).toBeNull();
    expect(check?.verdict).toBe("issue");
  });

  test("a valid suggestion of the same type is kept", () => {
    const [check] = mapChecks(
      [{ index: 0, verdict: "issue", note: "Wrong.", suggestion: { type: "basic", content: { front: "Q", back: "Fixed" } }, citations: [] }],
      [cards[0]!],
      pages,
    );
    expect(check?.suggestion).toEqual({ type: "basic", content: { front: "Q", back: "Fixed" } });
  });

  test("a card with no entry is unsure", () => {
    const checks = mapChecks([{ index: 0, verdict: "ok", note: "Fine.", suggestion: null, citations: [] }], cards, pages);
    expect(checks[1]?.verdict).toBe("unsure");
    expect(checks[1]?.note).toBe("Could not verify this card.");
  });

  test("an unknown verdict becomes unsure", () => {
    const [check] = mapChecks([{ index: 0, verdict: "maybe", note: "", suggestion: null, citations: [] }], [cards[0]!], pages);
    expect(check?.verdict).toBe("unsure");
  });
});

describe("prompts", () => {
  const material: MaterialSource[] = [
    { label: "N1", kind: "note", id: "n1", title: "Capitals", text: "Paris is the capital of France." },
    { label: "R1", kind: "record", id: "r1", title: "Teaching record", text: "Summary: Knows Paris." },
  ];

  test("the generate prompt labels every source and includes guidance", () => {
    const { user } = buildFlashcardsPrompt({
      kpTitle: "Europe",
      path: ["Geography"],
      sources: material,
      count: 4,
      types: ["basic", "cloze"],
      existing: ["Existing front?"],
      guidance: "Focus on dates",
    });
    expect(user).toContain("[N1] Note");
    expect(user).toContain("[R1] Teaching record");
    expect(user).toContain("Learner's guidance:\nFocus on dates");
    expect(user).toContain("<material>");
    expect(user).toContain("Existing front?");
  });

  test("pasted text is labelled as a text source", () => {
    const textMaterial: MaterialSource[] = [
      { label: "T1", kind: "text", id: "kp1", title: "Pasted text", text: "The CAP theorem picks two of three." },
    ];
    const { user } = buildFlashcardsPrompt({
      kpTitle: "Distributed systems",
      path: [],
      sources: textMaterial,
      count: 3,
      types: ["basic"],
      existing: [],
    });
    expect(user).toContain("[T1] Pasted text");
    expect(user).toContain("T = pasted text");
    expect(user).toContain("The CAP theorem picks two of three.");
  });

  test("direction-only prompt generates from the model's knowledge without a material block", () => {
    const { system, user } = buildFlashcardsPrompt({
      kpTitle: "Linux permissions",
      path: ["Linux"],
      sources: [],
      count: "auto",
      types: ["basic"],
      existing: [],
      guidance: "Cover chmod, chown and special bits",
    });
    expect(system).toContain("own reliable knowledge");
    expect(system).not.toContain("Take facts only from the material");
    expect(system).toContain('Set "source" to null.');
    expect(user).not.toContain("<material>");
    expect(user).not.toContain("Source labels:");
    expect(user).toContain("Learner's direction:\nCover chmod, chown and special bits");
    expect(user).toContain("that the direction covers");
    expect(user).not.toContain("that the material covers");
  });

  test("direction-only prompt asks for an exact count the same way", () => {
    const { user } = buildFlashcardsPrompt({
      kpTitle: "Linux permissions",
      path: [],
      sources: [],
      count: 5,
      types: ["basic"],
      existing: [],
      guidance: "Cover chmod",
    });
    expect(user).toContain("Make exactly 5 cards, each on a different idea of this key point. Use only these types:");
  });

  test("the generate prompt asks for exactly N or for auto counts", () => {
    const base = { kpTitle: "Europe", path: [], sources: material, types: ["basic" as const], existing: [] };
    const exact = buildFlashcardsPrompt({ ...base, count: 7 }).user;
    expect(exact).toContain("Make exactly 7 cards, each on a different idea of this key point. Use only these types:");
    expect(exact).not.toContain("at most 30");
    const auto = buildFlashcardsPrompt({ ...base, count: "auto" }).user;
    expect(auto).toContain("Make one card per distinct idea of this key point that the material covers");
    expect(auto).toContain("Make at most 30 cards. Use only these types:");
    expect(auto).not.toContain("Make exactly");
  });

  test("the prompts ask for atomic cards about the subject, not the lesson", () => {
    const base = { kpTitle: "Europe", path: [], sources: material, types: ["basic" as const], existing: [], count: 3 };
    const { system } = buildFlashcardsPrompt(base);
    expect(system).toContain("Test the subject, not the session.");
    expect(system).toContain("Never mention the learner");
    expect(system).toContain("Atomic. One card tests one fact or one idea.");
    expect(system).toContain("No lists.");
    expect(system).toContain("not a card about the misconception having happened");
    const check = buildFactcheckPrompt({ kpTitle: "Europe", path: [], sources: material, pages: [], hits: [], cards: [] }).system;
    expect(check).toContain("asks about the learner or the lesson");
  });

  test("the factcheck prompt numbers the cards from zero", () => {
    const { user } = buildFactcheckPrompt({
      kpTitle: "Europe",
      path: [],
      sources: material,
      pages: [],
      hits: [],
      cards: [
        { type: "basic", content: { front: "Q", back: "A" } },
        { type: "basic", content: { front: "Q2", back: "A2" } },
      ],
    });
    expect(user).toContain("[0] type basic");
    expect(user).toContain("[1] type basic");
    expect(user).not.toContain("<reference_pages>");
  });

  test("the factcheck prompt omits the material block when no sources were given", () => {
    const { user } = buildFactcheckPrompt({
      kpTitle: "Europe",
      path: [],
      sources: [],
      pages: [],
      hits: [],
      cards: [{ type: "basic", content: { front: "Q", back: "A" } }],
    });
    expect(user).not.toContain("<material>");
    expect(user).toContain("The learner provided no notes or text");
  });
});

describe("generateFlashcardsDto", () => {
  const base = {
    sources: { notes: false, records: false, subPoints: false },
    count: 5,
    types: ["basic" as const],
  };

  test("accepts pasted text or a direction with no sources", () => {
    expect(generateFlashcardsDto.safeParse({ ...base, text: "Paris is the capital of France." }).success).toBe(true);
    expect(generateFlashcardsDto.safeParse({ ...base, guidance: "Focus on dates" }).success).toBe(true);
    expect(generateFlashcardsDto.safeParse({ ...base, text: "Some text", guidance: "Focus on dates" }).success).toBe(true);
  });

  test("rejects a request with no sources, text or direction", () => {
    expect(generateFlashcardsDto.safeParse(base).success).toBe(false);
    expect(generateFlashcardsDto.safeParse({ ...base, text: "   " }).success).toBe(false);
    expect(generateFlashcardsDto.safeParse({ ...base, guidance: "   " }).success).toBe(false);
  });
});

describe("llmFlashcardsSchema", () => {
  test("accepts both nested content and flattened card fields", () => {
    const raw = JSON.stringify({
      cards: [
        { type: "basic", content: { front: "Q1", back: "A1" }, source: "N1" },
        { type: "basic", front: "Q2", back: "A2", source: "N1" },
      ],
    });
    const parsed = parseJsonReply(raw, llmFlashcardsSchema);
    const drafts = cleanDrafts(parsed.cards, {
      types: ["basic"],
      existing: [],
      count: "auto",
      sources,
    });
    expect(drafts).toEqual([
      { type: "basic", content: { front: "Q1", back: "A1" }, source: noteSource },
      { type: "basic", content: { front: "Q2", back: "A2" }, source: noteSource },
    ]);
  });
});
