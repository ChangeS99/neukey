import { describe, expect, test } from "bun:test";
import { buildFlashcardsExport, flashcardsExportFilename, formatFlashcardsAnki, formatFlashcardsJson } from "./flashcards.export";
import type { FlashcardRow } from "./flashcards.schema";

const row = (id: string, type: FlashcardRow["type"], content: Record<string, unknown>): FlashcardRow => ({
  id,
  userId: "u1",
  kpId: "kp1",
  type,
  content,
  notes: "",
  sortOrder: 0,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-01T00:00:00Z"),
});

describe("flashcards.export", () => {
  const rows: FlashcardRow[] = [
    row("1", "basic", { front: "What is a mutex?", back: "Mutual exclusion lock" }),
    row("2", "cloze", { text: "A {{c1::semaphore}} tracks resource count.", extra: "Dijkstra, 1965" }),
    row("3", "multiple_choice", {
      front: "Which scheduling algorithm can starve?",
      choices: ["Round Robin", "SJF"],
      answerIndex: 1,
      extra: "Long jobs may wait indefinitely",
    }),
  ];

  test("formatFlashcardsJson produces versioned JSON", () => {
    const payload = buildFlashcardsExport({ id: "kp1", title: "Concurrency" }, rows, new Date("2026-12-01T10:00:00.000Z"));
    const parsed = JSON.parse(formatFlashcardsJson(payload));
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.keyPoint).toEqual({ id: "kp1", title: "Concurrency" });
    expect(parsed.flashcards).toHaveLength(3);
    expect(parsed.flashcards[0]).toEqual({ type: "basic", content: { front: "What is a mutex?", back: "Mutual exclusion lock" } });
  });

  test("formatFlashcardsAnki produces Anki TSV with headers and tag", () => {
    const tsv = formatFlashcardsAnki("Concurrency & Locks", rows);
    const lines = tsv.trimEnd().split("\n");
    expect(lines[0]).toBe("#separator:tab");
    expect(lines[1]).toBe("#html:false");
    expect(lines[2]).toBe("#tags column:3");
    expect(lines[3]).toBe("What is a mutex?\tMutual exclusion lock\tconcurrency_locks");
    expect(lines[4]).toBe("A {{c1::semaphore}} tracks resource count.\tDijkstra, 1965\tconcurrency_locks");
    expect(tsv).toContain('"Which scheduling algorithm can starve?\n\nA. Round Robin\nB. SJF"');
  });

  test("flashcardsExportFilename formats json and anki filenames", () => {
    expect(flashcardsExportFilename("Concurrency & Locks", "json")).toBe("concurrency-locks-flashcards.json");
    expect(flashcardsExportFilename("Concurrency & Locks", "anki")).toBe("concurrency-locks-flashcards.txt");
  });
});
