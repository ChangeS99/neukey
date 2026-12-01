import type { FlashcardExportFormat } from "./flashcards.dto";
import type { FlashcardRow } from "./flashcards.schema";
import type { FlashcardType } from "./types/plugin";

export type ExportedFlashcard = {
  type: FlashcardType;
  content: Record<string, unknown>;
};

export type FlashcardsExportPayload = {
  schemaVersion: 1;
  exportedAt: string;
  keyPoint: { id: string; title: string };
  flashcards: ExportedFlashcard[];
};

export function buildFlashcardsExport(
  kp: { id: string; title: string },
  rows: FlashcardRow[],
  exportedAt = new Date(),
): FlashcardsExportPayload {
  return {
    schemaVersion: 1,
    exportedAt: exportedAt.toISOString(),
    keyPoint: { id: kp.id, title: kp.title },
    flashcards: rows.map((row) => ({ type: row.type, content: row.content })),
  };
}

export function formatFlashcardsJson(payload: FlashcardsExportPayload): string {
  return `${JSON.stringify(payload, null, 2)}\n`;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function escapeTsvField(value: string): string {
  const normalized = value.replace(/\t/g, " ");
  if (/["\n\r]/.test(normalized)) {
    return `"${normalized.replace(/"/g, '""')}"`;
  }
  return normalized;
}

function toAnkiColumns(row: FlashcardRow): [front: string, back: string] {
  const c = row.content;
  switch (row.type) {
    case "cloze":
      return [asString(c.text), asString(c.extra)];
    case "multiple_choice": {
      const choices = Array.isArray(c.choices) ? c.choices.map(asString) : [];
      const answerIndex = typeof c.answerIndex === "number" ? c.answerIndex : 0;
      const options = choices.map((choice, i) => `${String.fromCharCode(65 + i)}. ${choice}`).join("\n");
      const front = options ? `${asString(c.front)}\n\n${options}` : asString(c.front);
      const answerText = choices[answerIndex] !== undefined ? `${String.fromCharCode(65 + answerIndex)}. ${choices[answerIndex]}` : "";
      const extra = asString(c.extra);
      const back = extra ? `${answerText}\n\n${extra}` : answerText;
      return [front, back];
    }
    case "type_in": {
      const alts = Array.isArray(c.alternatives) ? c.alternatives.map(asString).filter(Boolean) : [];
      const back = alts.length > 0 ? `${asString(c.back)}\n(Also accepted: ${alts.join(", ")})` : asString(c.back);
      return [asString(c.front), back];
    }
    default:
      return [asString(c.front), asString(c.back)];
  }
}

/** Formats flashcards as an Anki-importable tab-separated text file. */
export function formatFlashcardsAnki(kpTitle: string, rows: FlashcardRow[]): string {
  const tag =
    kpTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "") || "neukey";

  const lines = ["#separator:tab", "#html:false", "#tags column:3"];
  for (const row of rows) {
    const [front, back] = toAnkiColumns(row);
    lines.push([escapeTsvField(front), escapeTsvField(back), escapeTsvField(tag)].join("\t"));
  }
  return `${lines.join("\n")}\n`;
}

export function flashcardsExportFilename(kpTitle: string, format: FlashcardExportFormat): string {
  const slug = kpTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const ext = format === "json" ? "json" : "txt";
  return `${slug || "flashcards"}-flashcards.${ext}`;
}
