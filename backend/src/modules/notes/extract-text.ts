/**
 * Flattens a ProseMirror/Tiptap document to plain text: text nodes plus the
 * LaTeX of maths nodes, with blocks separated by newlines.
 */
export function extractText(doc: unknown): string {
  const out: string[] = [];
  const walk = (node: unknown): void => {
    if (!node || typeof node !== "object") return;
    const n = node as { type?: string; text?: string; attrs?: { latex?: string }; content?: unknown[] };
    if (typeof n.text === "string") out.push(n.text);
    else if (typeof n.attrs?.latex === "string") out.push(n.attrs.latex);
    n.content?.forEach(walk);
    if (n.type && n.type !== "text" && n.type !== "doc" && n.content) out.push("\n");
  };
  walk(doc);
  return out.join("").replace(/\n{3,}/g, "\n\n").trim();
}
