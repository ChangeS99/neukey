import { describe, expect, test } from "bun:test";
import type { KeyPointListItem } from "../key-points/key-points.dto";
import type { LatestRecordRow, TeachingMessage, TeachingStage } from "./teaching.dto";
import {
  afterRolling,
  formatAncestors,
  formatNested,
  formatSiblings,
  formatSubjectTree,
  learnerCount,
  levelResults,
  ROLLING_KEEP_CHARS,
  splitForRolling,
  stageHistory,
  toLlmMessages,
  verifiedLevelOf,
  withLeadingQuestion,
} from "./teaching.context";

let seq = 0;
/** A stored message with the next id and time, so the list reads in order. */
function msg(role: "user" | "assistant", text: string, level: TeachingStage): TeachingMessage {
  seq++;
  return { id: `m${seq}`, role, text, level, createdAt: new Date(seq * 1000) };
}

describe("stageHistory", () => {
  test("without a stage change, returns only the stage's messages and no movedFrom", () => {
    const all = [
      msg("user", "a", "remember"),
      msg("assistant", "b", "remember"),
      msg("user", "c", "remember"),
    ];
    const { history, movedFrom } = stageHistory(all, "remember");
    expect(movedFrom).toBeNull();
    expect(history.map((m) => m.text)).toEqual(["a", "b", "c"]);
  });

  test("with a stage change, keeps the bridging tutor message and excludes other stages", () => {
    const all = [
      msg("user", "r1", "remember"),
      msg("assistant", "r2", "remember"),
      msg("user", "u1", "understand"),
      msg("assistant", "u-question", "understand"),
      msg("user", "a1", "apply"),
      msg("assistant", "a-question", "apply"),
    ];
    // The learner moves to "analyze" and answers the tutor's last "apply" question.
    all.push(msg("user", "answer", "analyze"));
    const { history, movedFrom } = stageHistory(all, "analyze");
    expect(movedFrom).toBe("apply");
    expect(history.map((m) => m.text)).toEqual(["a-question", "answer"]);
  });

  test("the bridging message keeps chronological order with the stage's messages", () => {
    const all = [msg("user", "u1", "understand"), msg("assistant", "tutor-old", "understand"), msg("user", "x", "apply")];
    all.push(msg("assistant", "tutor-apply", "apply"));
    all.push(msg("user", "y", "analyze"));
    const { history, movedFrom } = stageHistory(all, "analyze");
    expect(movedFrom).toBe("apply");
    expect(history.map((m) => m.text)).toEqual(["tutor-apply", "y"]);
  });

  test("returning to an earlier stage shows its old messages and the bridging reply", () => {
    const all = [
      msg("user", "old1", "understand"),
      msg("assistant", "old-q", "understand"),
      msg("user", "ap1", "apply"),
      msg("assistant", "ap-q", "apply"),
      msg("user", "back", "understand"),
    ];
    const { history, movedFrom } = stageHistory(all, "understand");
    expect(movedFrom).toBe("apply");
    expect(history.map((m) => m.text)).toEqual(["old1", "old-q", "ap-q", "back"]);
  });

  test("an empty session has no history and no movedFrom", () => {
    expect(stageHistory([], "remember")).toEqual({ history: [], movedFrom: null });
  });
});

describe("toLlmMessages", () => {
  test("merges consecutive messages from the same role", () => {
    const stored = [
      msg("user", "first", "apply"),
      msg("user", "second", "apply"),
      msg("assistant", "reply", "apply"),
      msg("assistant", "more", "apply"),
      msg("user", "last", "apply"),
    ];
    expect(toLlmMessages(stored)).toEqual([
      { role: "user", content: "first\n\nsecond" },
      { role: "assistant", content: "reply\n\nmore" },
      { role: "user", content: "last" },
    ]);
  });

  test("uses the opening text when the history starts with a tutor message and nothing was trimmed", () => {
    const stored = [msg("assistant", "question", "apply"), msg("user", "answer", "analyze")];
    expect(toLlmMessages(stored, "(The learner moved here from the apply stage.)")).toEqual([
      { role: "user", content: "(The learner moved here from the apply stage.)" },
      { role: "assistant", content: "question" },
      { role: "user", content: "answer" },
    ]);
  });

  test("falls back to the default opening prompt without an opening", () => {
    const stored = [msg("assistant", "question", "apply"), msg("user", "answer", "apply")];
    expect(toLlmMessages(stored)[0]).toEqual({ role: "user", content: "Start the session with your first question." });
  });

  test("a trimmed history starts with the omitted-messages prompt, not the opening", () => {
    // The budget keeps the last two messages; the cut lands on the tutor message.
    const stored = [msg("user", "x".repeat(20000), "apply"), msg("assistant", "y".repeat(5000), "apply"), msg("user", "z".repeat(5000), "apply")];
    const llm = toLlmMessages(stored, "(The learner moved here from the apply stage.)");
    expect(llm[0]).toEqual({ role: "user", content: "(Earlier messages omitted.)" });
  });
});

describe("splitForRolling", () => {
  test("within the budget, nothing is older", () => {
    const all = [msg("user", "a".repeat(100), "apply"), msg("assistant", "b".repeat(100), "apply")];
    expect(splitForRolling(all, "apply")).toEqual({ older: [], recent: all });
  });

  test("over the budget, keeps the newest messages within ROLLING_KEEP_CHARS and the rest is older", () => {
    const all = [
      msg("user", "1".repeat(10000), "apply"),
      msg("assistant", "2".repeat(10000), "apply"),
      msg("user", "3".repeat(5000), "apply"),
      msg("assistant", "4".repeat(5000), "apply"),
    ];
    const { older, recent } = splitForRolling(all, "apply");
    expect(older.map((m) => m.text[0])).toEqual(["1", "2"]);
    expect(recent.map((m) => m.text[0])).toEqual(["3", "4"]);
    expect(recent.reduce((n, m) => n + m.text.length, 0)).toBeLessThanOrEqual(ROLLING_KEEP_CHARS);
  });

  test("always keeps the last message, even when it alone exceeds ROLLING_KEEP_CHARS", () => {
    const all = [msg("user", "a".repeat(20000), "apply"), msg("assistant", "b".repeat(20000), "apply")];
    const { older, recent } = splitForRolling(all, "apply");
    expect(older.map((m) => m.text[0])).toEqual(["a"]);
    expect(recent.map((m) => m.text[0])).toEqual(["b"]);
  });

  test("a message of another stage is never older and stays in recent in order", () => {
    const all = [
      msg("assistant", "bridge", "understand"),
      msg("user", "1".repeat(10000), "apply"),
      msg("assistant", "2".repeat(10000), "apply"),
      msg("user", "3".repeat(5000), "apply"),
      msg("user", "4".repeat(5000), "apply"),
    ];
    const { older, recent } = splitForRolling(all, "apply");
    expect(older.map((m) => m.text[0])).toEqual(["1", "2"]);
    expect(older.some((m) => m.level !== "apply")).toBe(false);
    expect(recent.map((m) => m.text[0])).toEqual(["b", "3", "4"]);
  });
});

describe("afterRolling", () => {
  test("with no rolling summary, returns the messages unchanged", () => {
    const all = [msg("user", "a", "apply")];
    expect(afterRolling(all, "apply", null)).toBe(all);
  });

  test("drops same-stage messages up to the cut-off and keeps other stages", () => {
    const a = msg("user", "a", "apply");
    const b = msg("assistant", "b", "apply");
    const c = msg("user", "c", "apply");
    const other = msg("assistant", "other", "understand");
    const kept = afterRolling([a, other, b, c], "apply", b.createdAt);
    expect(kept.map((m) => m.text)).toEqual(["other", "c"]);
  });
});

describe("learnerCount", () => {
  test("counts learner messages of the stage only", () => {
    const all = [
      msg("user", "a", "apply"),
      msg("assistant", "b", "apply"),
      msg("user", "c", "apply"),
      msg("user", "d", "understand"),
    ];
    expect(learnerCount(all, "apply")).toBe(2);
    expect(learnerCount(all, "create")).toBe(0);
  });
});

describe("verifiedLevelOf", () => {
  const v = (level: "remember" | "understand" | "apply", verdict: "solid" | "shaky" | "missing") => ({ level, verdict, summary: "" });

  test("is the highest level reached before the first non-solid verdict", () => {
    expect(verifiedLevelOf([v("apply", "solid"), v("remember", "solid"), v("understand", "solid")])).toBe("apply");
    expect(verifiedLevelOf([v("remember", "solid"), v("understand", "shaky"), v("apply", "solid")])).toBe("remember");
  });

  test("is null when the lowest level is not solid, or there are no verdicts", () => {
    expect(verifiedLevelOf([v("remember", "missing")])).toBeNull();
    expect(verifiedLevelOf([])).toBeNull();
  });
});

describe("levelResults", () => {
  test("orders the checkpoints by level and takes the review verdict when there is one", () => {
    const results = levelResults(
      [
        { stage: "apply", summary: "applied it" },
        { stage: "remember", summary: "recalled it" },
      ],
      [{ level: "remember", verdict: "solid", summary: "reviewed" }],
    );
    expect(results).toEqual([
      { level: "remember", verdict: "solid", summary: "reviewed" },
      { level: "apply", verdict: null, summary: "applied it" },
    ]);
  });

  test("keeps the checkpoint summary when the review's summary is empty", () => {
    const results = levelResults([{ stage: "understand", summary: "explained it" }], [{ level: "understand", verdict: "shaky", summary: "" }]);
    expect(results).toEqual([{ level: "understand", verdict: "shaky", summary: "explained it" }]);
  });
});

describe("withLeadingQuestion", () => {
  test("prepends the nearest earlier tutor message when the stage opens with the learner", () => {
    const question = msg("assistant", "What is a closure?", "understand");
    const answer = msg("user", "A function with memory.", "understand");
    const all = [question, answer];
    expect(withLeadingQuestion(all, [answer])).toEqual([question, answer]);
  });

  test("leaves the stage messages alone when the stage opens with the tutor", () => {
    const tutor = msg("assistant", "Let's apply it.", "apply");
    const learner = msg("user", "Okay.", "apply");
    const all = [tutor, learner];
    expect(withLeadingQuestion(all, [tutor, learner])).toEqual([tutor, learner]);
  });

  test("returns an empty stage unchanged", () => {
    expect(withLeadingQuestion([msg("assistant", "Hi", "remember")], [])).toEqual([]);
  });
});

describe("formatSiblings", () => {
  const kp = (id: string, title: string, position: number, parentId: string | null = "p"): KeyPointListItem => ({
    id,
    subjectId: "s",
    parentId,
    title,
    description: `About ${title}`,
    covers: [],
    priority: "standard",
    position,
    createdAt: new Date(0),
    noteCount: 0,
    sourceCount: 0,
    linkCount: 0,
  });
  const tree = [kp("p", "Parent", 0, null), kp("c", "Third", 2), kp("a", "First", 0), kp("b", "Second", 1), kp("x", "Child", 0, "b")];
  const records: LatestRecordRow[] = [{ kpId: "a", title: "First", summary: "Knows the basics", bloomLevel: "apply", gaps: ["Edge cases"] }];

  test("lists siblings in order, marking this key point, finished and not-taught ones", () => {
    const out = formatSiblings({ id: "b", parentId: "p" }, tree, records);
    expect(out).toBe(
      [
        "1. First - finished (apply): Knows the basics",
        "   Gaps: Edge cases",
        "2. Second - THIS KEY POINT",
        "3. Third - not taught yet. Covers: About Third",
      ].join("\n"),
    );
  });

  test("is empty when the key point has no siblings", () => {
    expect(formatSiblings({ id: "x", parentId: "b" }, tree, records)).toBe("");
  });
});

describe("formatAncestors", () => {
  const kp = (id: string, title: string, position: number, parentId: string | null = null): KeyPointListItem => ({
    id,
    subjectId: "s",
    parentId,
    title,
    description: `About ${title}`,
    covers: [],
    priority: "standard",
    position,
    createdAt: new Date(0),
    noteCount: 0,
    sourceCount: 0,
    linkCount: 0,
  });
  const tree = [
    kp("root", "Why Background Jobs", 0, null),
    kp("mid", "Fire-and-forget failure modes", 0, "root"),
    kp("leaf", "Unhandled promise rejections", 0, "mid"),
  ];
  const records: LatestRecordRow[] = [
    { kpId: "root", title: "Why Background Jobs", summary: "Understands async offload", bloomLevel: "understand", gaps: ["Queue tradeoffs"] },
  ];

  test("lists ancestors top-down with finished summaries and untaught descriptions", () => {
    expect(formatAncestors({ parentId: "mid" }, tree, records)).toBe(
      [
        "1. Why Background Jobs - finished (understand): Understands async offload",
        "   Gaps: Queue tradeoffs",
        "2. Fire-and-forget failure modes - not taught yet. Covers: About Fire-and-forget failure modes",
      ].join("\n"),
    );
  });

  test("is empty for a top-level key point", () => {
    expect(formatAncestors({ parentId: null }, tree, records)).toBe("");
  });
});

describe("formatNested", () => {
  const kp = (id: string, title: string, position: number, parentId: string | null = "parent"): KeyPointListItem => ({
    id,
    subjectId: "s",
    parentId,
    title,
    description: `About ${title}`,
    covers: [],
    priority: "standard",
    position,
    createdAt: new Date(0),
    noteCount: 0,
    sourceCount: 0,
    linkCount: 0,
  });
  const tree = [
    kp("parent", "Fire-and-forget failure modes", 0, null),
    kp("c2", "No retry or backoff", 1),
    kp("c1", "Unhandled promise rejections", 0),
    kp("g1", "Node unhandledRejection event", 0, "c1"),
    kp("other", "Redis persistence", 1, null),
  ];
  const records: LatestRecordRow[] = [
    { kpId: "c2", title: "No retry or backoff", summary: "Knows exponential backoff", bloomLevel: "apply", gaps: [] },
  ];

  test("lists nested descendants in tree order with untaught descriptions and finished summaries", () => {
    expect(formatNested({ id: "parent" }, tree, records)).toBe(
      [
        "- Unhandled promise rejections - not taught yet. Covers: About Unhandled promise rejections",
        "  - Node unhandledRejection event - not taught yet. Covers: About Node unhandledRejection event",
        "- No retry or backoff - finished (apply): Knows exponential backoff",
      ].join("\n"),
    );
  });

  test("is empty when the key point has no nested key points", () => {
    expect(formatNested({ id: "other" }, tree, records)).toBe("");
  });
});

describe("formatSubjectTree", () => {
  const kp = (id: string, title: string, position: number, parentId: string | null = null): KeyPointListItem => ({
    id,
    subjectId: "s",
    parentId,
    title,
    description: `About ${title}`,
    covers: [],
    priority: "standard",
    position,
    createdAt: new Date(0),
    noteCount: 0,
    sourceCount: 0,
    linkCount: 0,
  });
  const tree = [
    kp("b2", "Queues", 1, null),
    kp("b1", "Foundations", 0, null),
    kp("c2", "Dead-letter queues", 1, "b2"),
    kp("c1", "Exchanges", 0, "b1"),
    kp("g1", "Topic routing", 0, "c1"),
  ];
  const records: LatestRecordRow[] = [
    { kpId: "b1", title: "Foundations", summary: "Understands AMQP basics", bloomLevel: "understand", gaps: ["Exchange types"] },
  ];

  test("renders the entire tree in pre-order with THIS KEY POINT, finished, and untaught branches", () => {
    expect(formatSubjectTree({ id: "c1" }, tree, records)).toBe(
      [
        "- Foundations - finished (understand): Understands AMQP basics",
        "   Gaps: Exchange types",
        "  - Exchanges - THIS KEY POINT",
        "    - Topic routing - not taught yet. Covers: About Topic routing",
        "- Queues - not taught yet. Covers: About Queues",
        "  - Dead-letter queues - not taught yet. Covers: About Dead-letter queues",
      ].join("\n"),
    );
  });

  test("is empty when the subject only contains this key point", () => {
    expect(formatSubjectTree({ id: "b1" }, [kp("b1", "Foundations", 0, null)], records)).toBe("");
  });
});
