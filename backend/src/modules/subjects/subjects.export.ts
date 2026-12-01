import type { KeyPoint } from "../key-points/key-points.dto";
import type { ExportedKeyPoint, ExportFormat, Subject, SubjectExport } from "./subjects.dto";

/** Builds a nested key-point tree from flat rows ordered by position. */
export function buildKeyPointTree(rows: KeyPoint[]): ExportedKeyPoint[] {
  const byId = new Map<string, KeyPoint>();
  const childrenByParent = new Map<string | null, KeyPoint[]>();

  for (const row of rows) {
    byId.set(row.id, row);
  }

  for (const row of rows) {
    const parentId = row.parentId && byId.has(row.parentId) ? row.parentId : null;
    const list = childrenByParent.get(parentId);
    if (list) list.push(row);
    else childrenByParent.set(parentId, [row]);
  }

  const visited = new Set<string>();
  const build = (parentId: string | null): ExportedKeyPoint[] => {
    const nodes = childrenByParent.get(parentId) ?? [];
    const result: ExportedKeyPoint[] = [];
    for (const node of nodes) {
      if (visited.has(node.id)) continue;
      visited.add(node.id);
      result.push({
        title: node.title,
        description: node.description,
        children: build(node.id),
      });
    }
    return result;
  };

  return build(null);
}

/** Builds the canonical versioned export payload for a subject and its key points. */
export function buildSubjectExport(subject: Subject, rows: KeyPoint[], exportedAt = new Date()): SubjectExport {
  return {
    schemaVersion: 1,
    exportedAt: exportedAt.toISOString(),
    subject: {
      title: subject.title,
      emoji: subject.emoji,
      color: subject.color,
    },
    keyPoints: buildKeyPointTree(rows),
  };
}

/** Formats a subject export payload as pretty-printed JSON. */
export function formatSubjectJson(payload: SubjectExport): string {
  return `${JSON.stringify(payload, null, 2)}\n`;
}

/** Formats a subject export payload as a Markdown heading/outline document. */
export function formatSubjectMarkdown(payload: SubjectExport): string {
  const prefix = payload.subject.emoji ? `${payload.subject.emoji} ` : "";
  const lines: string[] = [`# ${prefix}${payload.subject.title}`];

  const walk = (nodes: ExportedKeyPoint[], depth: number) => {
    for (const node of nodes) {
      lines.push("");
      if (depth <= 5) {
        lines.push(`${"#".repeat(depth + 1)} ${node.title}`);
      } else {
        const indent = "  ".repeat(depth - 6);
        lines.push(`${indent}- **${node.title}**`);
      }
      const desc = node.description.trim();
      if (desc) {
        lines.push("");
        lines.push(desc);
      }
      if (node.children.length > 0) walk(node.children, depth + 1);
    }
  };

  walk(payload.keyPoints, 1);
  return `${lines.join("\n")}\n`;
}

/** Returns a safe download filename for the exported subject. */
export function exportFilename(title: string, format: ExportFormat): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const ext = format === "json" ? "json" : "md";
  return `${slug || "subject"}.${ext}`;
}
