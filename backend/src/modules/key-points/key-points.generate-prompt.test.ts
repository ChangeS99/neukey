import { describe, expect, test } from "bun:test";
import { buildGeneratePrompt, type GeneratePromptInput } from "./key-points.generate-prompt";

const base: GeneratePromptInput = {
  mode: "expand",
  subjectTitle: "Dependency injection",
  outline: "- Basics\n  - Refactoring to injection",
  parent: { path: ["Basics"], title: "Refactoring to injection", description: "Rewrite the example.", children: ["Constructor injection"] },
  web: [],
  pages: [],
};

describe("buildGeneratePrompt expand", () => {
  test("asks to go deeper into a key point", () => {
    const { system } = buildGeneratePrompt(base);
    expect(system).toContain("DEEPER");
    expect(system).toContain("Do not propose neighbouring");
  });

  test("asks whether the key point is basic enough to stop", () => {
    expect(buildGeneratePrompt(base).system).toContain('"depth":{"verdict":"expand"|"basic"');
    const top = buildGeneratePrompt({ ...base, parent: { path: [], title: "Dependency injection", description: "", children: [] } });
    expect(top.system).not.toContain('"depth"');
  });

  test("keeps the breadth rule for the subject's top level", () => {
    const { system } = buildGeneratePrompt({ ...base, parent: { path: [], title: "Dependency injection", description: "", children: [] } });
    expect(system).not.toContain("DEEPER");
    expect(system).toContain("top level");
  });

  test("includes the learner's notes, sources, links and teaching record", () => {
    const { user } = buildGeneratePrompt({
      ...base,
      material: {
        notes: [{ title: "My note", text: "Pass dependencies in." }],
        sources: [{ title: "DI book", url: null, note: "chapter 3" }],
        links: [{ title: "Awilix docs", url: "https://example.com/awilix", note: "" }],
        record: "Gaps: lifetimes",
      },
    });
    expect(user).toContain("<learner_material>");
    expect(user).toContain("## My note\nPass dependencies in.");
    expect(user).toContain("- DI book: chapter 3");
    expect(user).toContain("- Awilix docs (https://example.com/awilix)");
    expect(user).toContain("Gaps: lifetimes");
  });

  test("leaves the material block out when there is none", () => {
    const { user } = buildGeneratePrompt({ ...base, material: { notes: [], sources: [], links: [], record: null } });
    expect(user).not.toContain("<learner_material>");
  });
});

describe("llmTreeReply depth", () => {
  test("reads a basic verdict and lets the items be empty", async () => {
    const { llmTreeReply } = await import("./key-points.dto");
    const reply = llmTreeReply.parse({ depth: { verdict: "Basic", reason: "A single definition." } });
    expect(reply).toEqual({ items: [], depth: { verdict: "basic", reason: "A single definition." } });
  });

  test("treats an unknown verdict as expand and a broken depth as missing", async () => {
    const { llmTreeReply } = await import("./key-points.dto");
    expect(llmTreeReply.parse({ items: [], depth: { verdict: "maybe" } }).depth).toEqual({ verdict: "expand", reason: "" });
    expect(llmTreeReply.parse({ items: [], depth: "nope" }).depth).toBeUndefined();
  });

  test("accepts a top-level array, null fields, and drops malformed items", async () => {
    const { llmTreeReply } = await import("./key-points.dto");
    const parsed = llmTreeReply.parse([
      { title: "Valid", description: null, children: null },
      { description: "Missing title" },
      { title: "With child", children: [{ title: "Good child" }, { title: 42 }] },
    ]);
    expect(parsed.items).toEqual([
      { title: "Valid", description: "", children: [] },
      { title: "With child", description: "", children: [{ title: "Good child", description: "", children: [] }] },
    ]);
  });
});
