/**
 * Converts the Markdown a model writes into the notes editor's Tiptap/ProseMirror
 * document. Covers what study notes use: headings (1-3), paragraphs, nested bullet
 * and ordered lists, fenced code, blockquotes, rules, and **bold**, *italic*, `code`, [links](https://…).
 * Node and mark names match the editor's extensions (see app/features/notes/utility/extensions.ts).
 */

type Json = Record<string, unknown>;
type Mark = { type: "bold" | "italic" | "code" } | { type: "link"; attrs: { href: string } };
const LINK = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/i;

export type MarkdownDoc = { title: string | null; doc: Json };

const TITLE_MAX_CHARS = 200;
const HEADING = /^(#{1,6})\s+(.*)$/;
const FENCE_OPEN = /^\s*```\s*([\w+-]*)\s*$/;
const FENCE_CLOSE = /^\s*```\s*$/;
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
const QUOTE = /^\s{0,3}>\s?(.*)$/;
const BULLET = /^(\s*)[-*+]\s+(.*)$/;
const ORDERED = /^(\s*)(\d+)[.)]\s+(.*)$/;

/**
 * Splits off a leading `# Title` line. Everything else becomes the document body.
 * `keepTitle` leaves a leading `#` line in the body as a heading (used when appending to a note).
 */
export function markdownToDoc(markdown: string, options: { keepTitle?: boolean } = {}): MarkdownDoc {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  let title: string | null = null;
  const first = lines.findIndex((l) => l.trim() !== "");
  const heading = first === -1 ? null : HEADING.exec(lines[first]!);
  if (!options.keepTitle && heading && heading[1] === "#") {
    const text = [...heading[2]!.replace(/[`*]/g, "").trim()].slice(0, TITLE_MAX_CHARS).join("").trim();
    if (text) {
      title = text;
      lines.splice(first, 1);
    }
  }
  const content = parseBlocks(lines);
  return { title, doc: { type: "doc", content: content.length > 0 ? content : [node("paragraph")] } };
}

function parseBlocks(lines: string[]): Json[] {
  const out: Json[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    if (line.trim() === "") {
      i++;
      continue;
    }

    const open = FENCE_OPEN.exec(line);
    if (open) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !FENCE_CLOSE.test(lines[i]!)) body.push(lines[i++]!);
      i++; // closing fence, or the end of the input
      out.push(node("codeBlock", body.length > 0 ? [text(body.join("\n"))] : [], { language: open[1] || null }));
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      out.push(node("heading", inline(heading[2]!), { level: Math.min(heading[1]!.length, 3) }));
      i++;
      continue;
    }

    if (RULE.test(line)) {
      out.push(node("horizontalRule"));
      i++;
      continue;
    }

    if (QUOTE.test(line)) {
      const inner: string[] = [];
      while (i < lines.length && QUOTE.test(lines[i]!)) inner.push(QUOTE.exec(lines[i++]!)![1]!);
      const body = parseBlocks(inner);
      out.push(node("blockquote", body.length > 0 ? body : [node("paragraph")]));
      continue;
    }

    if (matchItem(line)) {
      const [list, next] = parseList(lines, i);
      out.push(list);
      i = next;
      continue;
    }

    const para = [lines[i++]!.trim()];
    while (i < lines.length && lines[i]!.trim() !== "" && !startsBlock(lines[i]!)) para.push(lines[i++]!.trim());
    out.push(node("paragraph", inline(para.join(" "))));
  }
  return out;
}

type Item = { indent: number; ordered: boolean; start: number; text: string };

function matchItem(line: string): Item | null {
  const bullet = BULLET.exec(line);
  if (bullet) return { indent: bullet[1]!.length, ordered: false, start: 1, text: bullet[2]! };
  const ordered = ORDERED.exec(line);
  if (ordered) return { indent: ordered[1]!.length, ordered: true, start: Number(ordered[2]), text: ordered[3]! };
  return null;
}

function startsBlock(line: string): boolean {
  return FENCE_OPEN.test(line) || HEADING.test(line) || RULE.test(line) || QUOTE.test(line) || matchItem(line) !== null;
}

/** Parses one list starting at `start`. Items indented further than its first item nest under the item before them. */
function parseList(lines: string[], start: number): [Json, number] {
  const first = matchItem(lines[start]!)!;
  const items: Json[] = [];
  let i = start;
  while (i < lines.length) {
    const item = matchItem(lines[i]!);
    if (!item || item.indent !== first.indent || item.ordered !== first.ordered) break;
    i++;
    const words = [item.text];
    const children: Json[] = [];
    while (i < lines.length) {
      const next = lines[i]!;
      const nextItem = matchItem(next);
      if (nextItem && nextItem.indent > first.indent) {
        const [nested, after] = parseList(lines, i);
        children.push(nested);
        i = after;
      } else if (!nextItem && children.length === 0 && next.trim() !== "" && next.search(/\S/) > first.indent) {
        words.push(next.trim());
        i++;
      } else {
        break;
      }
    }
    items.push(node("listItem", [node("paragraph", inline(words.join(" "))), ...children]));
  }
  return [first.ordered ? node("orderedList", items, { start: first.start }) : node("bulletList", items), i];
}

/** Splits inline Markdown into text nodes. Code spans take no other marks. */
function inline(src: string, marks: Mark[] = []): Json[] {
  const out: Json[] = [];
  let plain = "";
  const flush = () => {
    if (plain) out.push(text(plain, marks));
    plain = "";
  };
  let i = 0;
  while (i < src.length) {
    if (src[i] === "`") {
      const end = src.indexOf("`", i + 1);
      if (end > i + 1) {
        flush();
        out.push(text(src.slice(i + 1, end), [{ type: "code" }]));
        i = end + 1;
        continue;
      }
    }
    if (src[i] === "[" && !marks.some((m) => m.type === "link")) {
      const link = LINK.exec(src.slice(i));
      if (link) {
        flush();
        out.push(...inline(link[1]!, [...marks, { type: "link", attrs: { href: link[2]! } }]));
        i += link[0].length;
        continue;
      }
    }
    if (src.startsWith("**", i)) {
      const end = src.indexOf("**", i + 2);
      if (end > i + 2) {
        flush();
        out.push(...inline(src.slice(i + 2, end), withMark(marks, { type: "bold" })));
        i = end + 2;
        continue;
      }
    }
    if (src[i] === "*") {
      const end = src.indexOf("*", i + 1);
      if (end > i + 1) {
        flush();
        out.push(...inline(src.slice(i + 1, end), withMark(marks, { type: "italic" })));
        i = end + 1;
        continue;
      }
    }
    plain += src[i];
    i++;
  }
  flush();
  return out;
}

function withMark(marks: Mark[], mark: Mark): Mark[] {
  return marks.some((m) => m.type === mark.type) ? marks : [...marks, mark];
}

function text(value: string, marks: Mark[] = []): Json {
  return marks.length > 0 ? { type: "text", text: value, marks } : { type: "text", text: value };
}

function node(type: string, content: Json[] = [], attrs?: Json): Json {
  return {
    type,
    ...(attrs !== undefined ? { attrs } : {}),
    ...(content.length > 0 ? { content } : {}),
  };
}
