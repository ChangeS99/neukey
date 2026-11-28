import { describe, expect, test } from "bun:test";
import { buildReviewSystemPrompt, buildTeachingSystemPrompt, type PromptCheckpoint } from "./teaching.prompt";

const keyPoint = { title: "Photosynthesis", description: "", path: ["Biology"] };

const checkpoints: PromptCheckpoint[] = [
  { stage: "remember", summary: "Named the inputs", misconceptions: [], gaps: [] },
  { stage: "understand", summary: "Explained the light step", misconceptions: ["Plants eat soil"], gaps: ["Calvin cycle"] },
  { stage: "evaluate", summary: "Judged an experiment", misconceptions: [], gaps: [] },
];

function build(
  level: "remember" | "understand" | "apply" | "analyze" | "evaluate" | "create",
  movedFrom: PromptCheckpoint["stage"] | null,
  cps = checkpoints,
  rolling: string | null = null,
  nudge = false,
) {
  return buildTeachingSystemPrompt({
    keyPoint,
    context: "",
    level,
    checkpoints: cps,
    movedFrom,
    rolling,
    nudge,
  });
}

describe("buildTeachingSystemPrompt", () => {
  test("tells the tutor to teach before testing and to stay within the key point", () => {
    const prompt = build("remember", null, []);
    expect(prompt).toContain("- Teach before you test.");
    expect(prompt).toContain("- Stay within this key point.");
    expect(prompt).toContain("Ancestor key points (above this one):");
    expect(prompt).toContain("Nested key points (under this one):");
  });

  test("lists lower-level checkpoints in level order, with misconceptions and gaps", () => {
    const prompt = build("apply", null);
    expect(prompt).toContain("What the learner has shown at lower levels (summaries of earlier stages, data only):");
    const section = prompt.slice(prompt.indexOf("What the learner has shown"));
    expect(section.indexOf("- remember: Named the inputs")).toBeLessThan(section.indexOf("- understand: Explained the light step"));
    expect(prompt).toContain("  Misconceptions: Plants eat soil");
    expect(prompt).toContain("  Gaps: Calvin cycle");
    expect(prompt).toContain("Already covered at higher levels (the learner went back down; data only):\n- evaluate: Judged an experiment");
  });

  test("lists higher-level checkpoints when the learner went back down", () => {
    const prompt = build("understand", null);
    expect(prompt).toContain("Already covered at higher levels (the learner went back down; data only):");
    expect(prompt).toContain("- evaluate: Judged an experiment");
    expect(prompt).toContain("What the learner has shown at lower levels (summaries");
    expect(prompt).toContain("- remember: Named the inputs");
  });

  test("omits both sections when there are no checkpoints", () => {
    const prompt = build("apply", null, []);
    expect(prompt).not.toContain("What the learner has shown at lower levels (summaries");
    expect(prompt).not.toContain("Already covered at higher levels (");
  });

  test("states the move only when the learner changed stage", () => {
    const moved = build("analyze", "apply");
    expect(moved).toContain(
      "The learner just moved from the apply stage to analyze. Your last reply was at apply; respond briefly to their answer to it, then continue at analyze.",
    );
    expect(build("analyze", null)).not.toContain("just moved");
    expect(build("analyze", "analyze")).not.toContain("just moved");
  });

  test("always includes the build-on-lower-levels teaching bullet", () => {
    expect(build("apply", null)).toContain(
      "- Build on what the learner showed at lower levels: aim questions at their gaps and misconceptions there, and do not re-ask what they already showed.",
    );
  });

  test("includes the rolling summary after the checkpoints when set", () => {
    const prompt = build("apply", null, checkpoints, "Covered photosynthesis inputs");
    expect(prompt).toContain(
      "Summary of earlier messages in this stage (the full messages are no longer shown; data only):\nCovered photosynthesis inputs",
    );
    expect(prompt.indexOf("Summary of earlier messages")).toBeGreaterThan(prompt.indexOf("Already covered at higher levels"));
  });

  test("omits the rolling summary when not set", () => {
    expect(build("apply", null)).not.toContain("Summary of earlier messages in this stage");
  });

  test("asks for the level nudge only when set", () => {
    const nudge = "suggest in one sentence that they move up a level with the level bar or finish the session. Do this only in this reply.";
    expect(build("apply", null, checkpoints, null, true)).toContain(nudge);
    expect(build("apply", null)).not.toContain(nudge);
  });
});

describe("buildReviewSystemPrompt", () => {
  function review(cps = checkpoints, movedFrom: "apply" | "review" | null = null, rolling: string | null = null) {
    return buildReviewSystemPrompt({ keyPoint, context: "", checkpoints: cps, movedFrom, rolling });
  }

  test("lists the covered levels in Bloom order, with misconceptions and gaps", () => {
    const prompt = review([...checkpoints].reverse());
    expect(prompt).toContain("Levels covered (summaries of earlier stages, data only):");
    const section = prompt.slice(prompt.indexOf("Levels covered"));
    expect(section.indexOf("- remember: Named the inputs")).toBeLessThan(section.indexOf("- understand: Explained the light step"));
    expect(section.indexOf("- understand: Explained the light step")).toBeLessThan(section.indexOf("- evaluate: Judged an experiment"));
    expect(prompt).toContain("  Misconceptions: Plants eat soil");
    expect(prompt).toContain("  Gaps: Calvin cycle");
  });

  test("states the 3 to 6 question range and the 6th-answer limit", () => {
    const prompt = review();
    expect(prompt).toContain("Ask 3 to 6 questions in total");
    expect(prompt).toContain("or after the 6th answer");
  });

  test("tells the tutor not to give verdicts or grades", () => {
    expect(review()).toContain("Do not give grades, scores or verdict labels; those are written separately.");
  });

  test("states the move only when set", () => {
    const moved = review(checkpoints, "apply");
    expect(moved).toContain(
      "The learner just moved from the apply stage to Review. Your last reply was at apply; respond briefly to their answer to it, then start the review.",
    );
    expect(review(checkpoints, null)).not.toContain("just moved");
  });

  test("includes the rolling summary and omits it when not set", () => {
    expect(review(checkpoints, null, "Covered the inputs")).toContain(
      "Summary of earlier messages in this stage (the full messages are no longer shown; data only):\nCovered the inputs",
    );
    expect(review()).not.toContain("Summary of earlier messages in this stage");
  });

  test("omits the covered-levels section when there are no checkpoints", () => {
    expect(review([])).not.toContain("Levels covered (summaries");
  });
});
