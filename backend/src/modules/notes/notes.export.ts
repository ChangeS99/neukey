import type { Note, NoteExportFormat } from "./notes.dto";

type PmMark = { type?: string; attrs?: Record<string, unknown> };
type PmNode = {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: PmMark[];
  content?: PmNode[];
};

function renderMarks(text: string, marks?: PmMark[]): string {
  if (!marks || marks.length === 0) return text;
  let out = text;
  for (const mark of marks) {
    if (mark.type === "code") out = `\`${out}\``;
    else if (mark.type === "bold") out = `**${out}**`;
    else if (mark.type === "italic") out = `*${out}*`;
    else if (mark.type === "strike") out = `~~${out}~~`;
    else if (mark.type === "link") {
      const href = typeof mark.attrs?.href === "string" ? mark.attrs.href : "";
      if (href) out = `[${out}](${href})`;
    }
  }
  return out;
}

function inlineText(nodes?: PmNode[]): string {
  if (!nodes) return "";
  return nodes
    .map((n) => {
      if (n.type === "text") return renderMarks(n.text ?? "", n.marks);
      if (n.type === "hardBreak") return "  \n";
      if (n.type === "inlineMath" || n.type === "mathematics") {
        const latex = typeof n.attrs?.latex === "string" ? n.attrs.latex : "";
        return latex ? `$${latex}$` : "";
      }
      if (n.type === "image") {
        const src = typeof n.attrs?.src === "string" ? n.attrs.src : "";
        const alt = typeof n.attrs?.alt === "string" ? n.attrs.alt : "";
        return src ? `![${alt}](${src})` : "";
      }
      return inlineText(n.content);
    })
    .join("");
}

function renderBlocks(nodes?: PmNode[], indent = ""): string[] {
  if (!nodes) return [];
  const out: string[] = [];

  for (const node of nodes) {
    switch (node.type) {
      case "heading": {
        const rawLevel = typeof node.attrs?.level === "number" ? node.attrs.level : 2;
        const level = Math.min(6, Math.max(1, rawLevel));
        out.push(`${"#".repeat(level)} ${inlineText(node.content)}`);
        break;
      }
      case "paragraph": {
        const line = inlineText(node.content);
        if (line.trim() !== "") out.push(`${indent}${line}`);
        break;
      }
      case "blockquote": {
        const inner = renderBlocks(node.content).flatMap((b) => b.split("\n"));
        out.push(inner.map((line) => `> ${line}`).join("\n"));
        break;
      }
      case "codeBlock": {
        const lang = typeof node.attrs?.language === "string" ? node.attrs.language : "";
        const code = (node.content ?? []).map((n) => n.text ?? "").join("");
        out.push(`\`\`\`${lang}\n${code}\n\`\`\``);
        break;
      }
      case "horizontalRule": {
        out.push("---");
        break;
      }
      case "bulletList": {
        const items = (node.content ?? []).map((item) => {
          const text = renderListItem(item, indent);
          return `${indent}- ${text}`;
        });
        out.push(items.join("\n"));
        break;
      }
      case "orderedList": {
        const start = typeof node.attrs?.start === "number" ? node.attrs.start : 1;
        const items = (node.content ?? []).map((item, idx) => {
          const text = renderListItem(item, indent);
          return `${indent}${start + idx}. ${text}`;
        });
        out.push(items.join("\n"));
        break;
      }
      case "blockMath": {
        const latex = typeof node.attrs?.latex === "string" ? node.attrs.latex : "";
        if (latex) out.push(`$$\n${latex}\n$$`);
        break;
      }
      default: {
        if (node.content) out.push(...renderBlocks(node.content, indent));
        break;
      }
    }
  }

  return out;
}

function renderListItem(item: PmNode, indent: string): string {
  const blocks = item.content ?? [];
  const parts: string[] = [];
  for (const [i, child] of blocks.entries()) {
    if (child.type === "paragraph") {
      parts.push(inlineText(child.content));
    } else if (child.type === "bulletList" || child.type === "orderedList") {
      parts.push(...renderBlocks([child], `${indent}  `));
    } else {
      parts.push(...renderBlocks([child], i === 0 ? "" : `${indent}  `));
    }
  }
  return parts.join("\n");
}

/** Converts a Tiptap/ProseMirror JSON document to Markdown, falling back to plain text. */
export function noteBodyToMarkdown(content: Record<string, unknown> | null, fallbackText = ""): string {
  if (!content) return fallbackText.trim();
  const blocks = renderBlocks((content as PmNode).content);
  const rendered = blocks.join("\n\n").trim();
  return rendered || fallbackText.trim();
}

function toExportedNote(note: Note) {
  return {
    id: note.id,
    title: note.title,
    content: note.content,
    contentText: note.contentText,
    createdAt: note.createdAt.toISOString(),
    updatedAt: note.updatedAt.toISOString(),
  };
}

export function formatSingleNoteJson(note: Note, exportedAt = new Date()): string {
  return `${JSON.stringify({ schemaVersion: 1, exportedAt: exportedAt.toISOString(), note: toExportedNote(note) }, null, 2)}\n`;
}

export function formatSingleNoteMarkdown(note: Note): string {
  const body = noteBodyToMarkdown(note.content, note.contentText);
  return body ? `# ${note.title}\n\n${body}\n` : `# ${note.title}\n`;
}

export function formatKpNotesJson(kp: { id: string; title: string }, notes: Note[], exportedAt = new Date()): string {
  return `${JSON.stringify(
    { schemaVersion: 1, exportedAt: exportedAt.toISOString(), keyPoint: { id: kp.id, title: kp.title }, notes: notes.map(toExportedNote) },
    null,
    2,
  )}\n`;
}

export function formatKpNotesMarkdown(kpTitle: string, notes: Note[]): string {
  const sections = [`# ${kpTitle}`];
  for (const note of notes) {
    const body = noteBodyToMarkdown(note.content, note.contentText);
    sections.push(body ? `## ${note.title}\n\n${body}` : `## ${note.title}`);
  }
  return `${sections.join("\n\n")}\n`;
}

export function noteExportFilename(title: string, format: NoteExportFormat, suffix = ""): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const ext = format === "json" ? "json" : "md";
  return `${slug || "notes"}${suffix}.${ext}`;
}
