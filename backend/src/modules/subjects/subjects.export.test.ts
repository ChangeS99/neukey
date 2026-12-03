import { describe, expect, test } from "bun:test";
import type { KeyPoint } from "../key-points/key-points.dto";
import type { Subject } from "./subjects.dto";
import { buildKeyPointTree, buildSubjectExport, exportFilename, formatSubjectJson, formatSubjectMarkdown } from "./subjects.export";

const subject: Subject = {
  id: "11111111-1111-1111-1111-111111111111",
  userId: "22222222-2222-2222-2222-222222222222",
  title: "Operating Systems",
  emoji: "💻",
  color: "blue",
  createdAt: new Date("2026-01-01T00:00:00Z"),
};

const kp = (id: string, parentId: string | null, title: string, description = "", position = 0): KeyPoint => ({
  id,
  subjectId: subject.id,
  parentId,
  title,
  description,
  covers: [],
  priority: "standard",
  position,
  createdAt: new Date("2026-01-01T00:00:00Z"),
});

describe("subjects.export", () => {
  const rows: KeyPoint[] = [
    kp("a", null, "Processes & Threads", "Execution units", 0),
    kp("b", "a", "Context Switching", "Saving CPU registers", 0),
    kp("c", "b", "Kernel Mode vs User Mode", "", 0),
    kp("d", null, "Memory Management", "", 1),
  ];

  test("buildKeyPointTree preserves hierarchy and strips internal ids", () => {
    const tree = buildKeyPointTree(rows);
    expect(tree).toEqual([
      {
        title: "Processes & Threads",
        description: "Execution units",
        children: [
          {
            title: "Context Switching",
            description: "Saving CPU registers",
            children: [{ title: "Kernel Mode vs User Mode", description: "", children: [] }],
          },
        ],
      },
      { title: "Memory Management", description: "", children: [] },
    ]);
  });

  test("formatSubjectJson produces versioned JSON", () => {
    const payload = buildSubjectExport(subject, rows, new Date("2026-12-01T10:00:00.000Z"));
    const parsed = JSON.parse(formatSubjectJson(payload));
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.exportedAt).toBe("2026-12-01T10:00:00.000Z");
    expect(parsed.subject).toEqual({ title: "Operating Systems", emoji: "💻", color: "blue" });
    expect(parsed.keyPoints).toHaveLength(2);
    expect(parsed.keyPoints[0].children[0].children[0].title).toBe("Kernel Mode vs User Mode");
  });

  test("formatSubjectMarkdown renders headings and descriptions", () => {
    const payload = buildSubjectExport(subject, rows, new Date("2026-12-01T10:00:00.000Z"));
    const md = formatSubjectMarkdown(payload);
    expect(md).toBe(
      [
        "# 💻 Operating Systems",
        "",
        "## Processes & Threads",
        "",
        "Execution units",
        "",
        "### Context Switching",
        "",
        "Saving CPU registers",
        "",
        "#### Kernel Mode vs User Mode",
        "",
        "## Memory Management",
        "",
      ].join("\n"),
    );
  });

  test("exportFilename slugifies title and falls back to subject", () => {
    expect(exportFilename("Operating Systems 101!", "json")).toBe("operating-systems-101.json");
    expect(exportFilename("Operating Systems 101!", "markdown")).toBe("operating-systems-101.md");
    expect(exportFilename("💻✨", "json")).toBe("subject.json");
  });
});
