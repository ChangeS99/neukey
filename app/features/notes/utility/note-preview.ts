import type { NoteContent } from "@/lib/api";

const PREVIEW_LENGTH = 160;
/** Node types whose text should be separated from the text that follows them. */
const BLOCK_TYPES = new Set([
  "paragraph",
  "heading",
  "blockquote",
  "codeBlock",
  "listItem",
  "taskItem",
  "tableCell",
  "tableHeader",
]);

function collectText(node: unknown, out: string[]) {
  if (!node || typeof node !== "object") return;
  const n = node as { type?: unknown; text?: unknown; content?: unknown };
  if (typeof n.text === "string") out.push(n.text);
  if (n.type === "hardBreak") out.push(" ");
  if (Array.isArray(n.content)) n.content.forEach((child) => collectText(child, out));
  if (typeof n.type === "string" && BLOCK_TYPES.has(n.type)) out.push(" ");
}

/**
 * Plain-text preview of a note body, matching the server's `preview` closely enough to
 * show right after a local save. Whitespace is collapsed and the result is capped at 160 characters.
 */
export function notePreview(content: NoteContent | null): string {
  if (!content) return "";
  const parts: string[] = [];
  collectText(content, parts);
  return parts.join("").replace(/\s+/g, " ").trim().slice(0, PREVIEW_LENGTH);
}
