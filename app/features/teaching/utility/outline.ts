/**
 * The short label for a tutor message in the outline: its last question, or else its first sentence.
 * Code blocks and display maths are dropped, and Markdown markers are stripped.
 */
export function outlineLabel(text: string): string {
  const plain = text
    .replace(/```[\s\S]*?(```|$)/g, " ")
    .replace(/\$\$[\s\S]*?\$\$/g, " ")
    .replace(/^\s*>+ ?/gm, "")
    .replace(/^\s*#+\s*/gm, "")
    .replace(/`/g, "")
    .replace(/\*\*|__/g, "")
    .replace(/\*/g, "")
    .replace(/(^|\s)_|_(?=\s|$|[.,?!:;])/g, "$1")
    .replace(/\$/g, "");

  const sentences = plain
    .split(/(?<=[.?!])\s+|\n+/)
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter((s) => s !== "");

  const question = sentences.filter((s) => s.endsWith("?")).pop();
  return question ?? sentences[0] ?? "";
}
