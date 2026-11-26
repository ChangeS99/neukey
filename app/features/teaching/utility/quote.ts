/** A quoted span: its Markdown source, the live range it was selected from (for the highlight), and the learner's question about it. */
export type Mark = { key: string; text: string; range?: Range; question: string };

/** Longest source kept for one quoted block, in characters. */
const MAX_QUOTE = 1200;

/** Prefixes every line with "> " so the block reads as a Markdown blockquote. */
function toQuote(source: string): string {
  return source
    .trim()
    .split("\n")
    .map((line) => (line.trim() === "" ? ">" : `> ${line}`))
    .join("\n");
}

/** The message sent for questions about quoted spans: each quote with its question under it, then the rest. */
export function buildQuotedMessage(marks: Mark[], rest: string): string {
  if (marks.length === 0) return rest;
  const items = marks.map((m) => {
    const source = m.text.length > MAX_QUOTE ? `${m.text.slice(0, MAX_QUOTE)}…` : m.text;
    const question = m.question.replace(/\s*\n\s*/g, " ").trim();
    return question ? `${toQuote(source)}\n↳ ${question}` : toQuote(source);
  });
  const body = rest.trim();
  return body ? `${items.join("\n\n")}\n\n${body}` : items.join("\n\n");
}

const isQuoteLine = (line: string) => line === ">" || line.startsWith("> ");

/** Splits a sent message into its quoted items and the learner's own text (the inverse of buildQuotedMessage). */
export function splitQuotedMessage(text: string): { items: { quote: string; question: string }[]; body: string } {
  const lines = text.split("\n");
  const items: { quote: string; question: string }[] = [];
  let i = 0;
  while (i < lines.length) {
    if (lines[i].trim() === "") {
      i++;
    } else if (isQuoteLine(lines[i])) {
      const quote: string[] = [];
      while (i < lines.length && isQuoteLine(lines[i])) quote.push(lines[i++].replace(/^> ?/, ""));
      let question = "";
      if (i < lines.length && lines[i].startsWith("↳ ")) question = lines[i++].slice(2).trim();
      items.push({ quote: quote.join("\n"), question });
    } else {
      break;
    }
  }
  return { items, body: lines.slice(i).join("\n") };
}

/** The Markdown source of a selected span: its text, fenced when it sits inside a code block. */
export function selectionToMarkdown(range: Range): string {
  const text = range.toString().trim();
  if (!text) return "";
  const node = range.commonAncestorContainer;
  const inCode = (node instanceof Element ? node : node.parentElement)?.closest("pre");
  return inCode ? `\`\`\`\n${text}\n\`\`\`` : text;
}

/** A one-line plain-text preview of a block's Markdown source, for the mark chips. */
export function previewText(source: string, max = 60): string {
  const plain = source
    .replace(/^\s*(?:`{3,}|~{3,})\S*\s*$/gm, "")
    .replace(/^\s*(?:#{1,6}\s+|>\s?|[-*+]\s+|\d+[.)]\s+)/gm, "")
    .replace(/[#*_`>$]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return plain.length > max ? `${plain.slice(0, max - 1)}…` : plain;
}
