import { describe, expect, test } from "bun:test";
import type { Note } from "./notes.dto";
import {
  formatKpNotesJson,
  formatKpNotesMarkdown,
  formatSingleNoteJson,
  formatSingleNoteMarkdown,
  noteBodyToMarkdown,
  noteExportFilename,
} from "./notes.export";

const sampleNote = (overrides: Partial<Note> = {}): Note => ({
  id: "n1",
  userId: "u1",
  kpId: "kp1",
  title: "Mutexes",
  content: {
    type: "doc",
    content: [
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Overview" }] },
      {
        type: "paragraph",
        content: [
          { type: "text", text: "A " },
          { type: "text", text: "mutex", marks: [{ type: "bold" }] },
          { type: "text", text: " protects critical sections." },
        ],
      },
      {
        type: "bulletList",
        content: [
          { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Owned by one thread" }] }] },
        ],
      },
    ],
  },
  contentText: "Overview A mutex protects critical sections. Owned by one thread",
  version: 1,
  schemaVersion: 1,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-02T00:00:00Z"),
  ...overrides,
});

describe("notes.export", () => {
  test("noteBodyToMarkdown converts headings, marks, and lists", () => {
    const md = noteBodyToMarkdown(sampleNote().content);
    expect(md).toBe("## Overview\n\nA **mutex** protects critical sections.\n\n- Owned by one thread");
  });

  test("formatSingleNoteMarkdown includes note title and body", () => {
    const md = formatSingleNoteMarkdown(sampleNote());
    expect(md).toBe("# Mutexes\n\n## Overview\n\nA **mutex** protects critical sections.\n\n- Owned by one thread\n");
  });

  test("formatSingleNoteJson produces versioned JSON", () => {
    const parsed = JSON.parse(formatSingleNoteJson(sampleNote(), new Date("2026-12-01T10:00:00.000Z")));
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.note.title).toBe("Mutexes");
    expect(parsed.note.content.type).toBe("doc");
  });

  test("formatKpNotesJson and formatKpNotesMarkdown export multiple notes", () => {
    const notes = [sampleNote(), sampleNote({ id: "n2", title: "Semaphores", content: null, contentText: "Counting lock" })];
    const parsed = JSON.parse(formatKpNotesJson({ id: "kp1", title: "Concurrency" }, notes));
    expect(parsed.keyPoint).toEqual({ id: "kp1", title: "Concurrency" });
    expect(parsed.notes).toHaveLength(2);

    const md = formatKpNotesMarkdown("Concurrency", notes);
    expect(md).toContain("# Concurrency");
    expect(md).toContain("## Mutexes");
    expect(md).toContain("## Semaphores\n\nCounting lock");
  });

  test("noteExportFilename slugifies titles", () => {
    expect(noteExportFilename("Concurrency & Locks", "markdown", "-notes")).toBe("concurrency-locks-notes.md");
    expect(noteExportFilename("Mutexes", "json")).toBe("mutexes.json");
  });
});
