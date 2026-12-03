import type { Attachment } from "../attachments/attachments.dto";
import type { KeyPointListItem } from "../key-points/key-points.dto";
import type { Note } from "../notes/notes.dto";
import type { LlmMessage } from "@/shared/llm/llm-client";
import { isVideoUrl, normalizeUrl } from "@/shared/web/research";
import type { WebFailure, WebHit, WebPage } from "@/shared/web/web-tools";
import {
  BLOOM_LEVELS,
  type BloomLevel,
  type Citation,
  type LatestRecordRow,
  type LevelResult,
  type LevelVerdict,
  type TeachingCheckpoint,
  type TeachingMessage,
  type TeachingStage,
} from "./teaching.dto";

/** Character budgets for the context gathered once when a session starts. */
export const NOTES_BUDGET = 8000;
export const SOURCES_BUDGET = 8000;
export const WEB_BUDGET = 4000;
export const WEB_PAGES_BUDGET = 8000;
export const OTHERS_BUDGET = 8000;
export const ANCESTORS_BUDGET = 6000;
export const SIBLINGS_BUDGET = 6000;
export const NESTED_BUDGET = 6000;
export const SUBJECT_TREE_BUDGET = 24000;
export const OWN_RECORD_BUDGET = 2000;

export const HISTORY_CHAR_BUDGET = 24000;
/** Characters of the newest messages kept in full once a stage's history is rolled into its summary. */
export const ROLLING_KEEP_CHARS = 12000;
/** Learner messages in one stage after which the tutor is asked to suggest moving on. */
export const NUDGE_AFTER = 15;
const TRANSCRIPT_CHAR_BUDGET = 24000;
const MAX_LINKS = 5;
const MAX_CITATIONS = 20;
const OPEN_PROMPT = "Start the session with your first question.";
const OMITTED_PROMPT = "(Earlier messages omitted.)";

/** Cuts text to `max` characters, marking the cut. */
export function cut(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max)}\n…(truncated)`;
}

/** Joins whole lines in order until the next one would exceed `max` characters. */
export function fitLines(lines: string[], max: number): string {
  const kept: string[] = [];
  let size = 0;
  for (const line of lines) {
    const extra = line.length + (kept.length > 0 ? 1 : 0);
    if (size + extra > max) {
      if (kept.length === 0) return cut(line, max);
      break;
    }
    kept.push(line);
    size += extra;
  }
  return kept.join("\n");
}

/** Saved sources and links that have a URL, minus video pages, up to a small cap. */
export function linkUrls(sources: Attachment[]): string[] {
  const urls: string[] = [];
  for (const a of sources) {
    if (a.url && !urls.includes(a.url)) urls.push(a.url);
    if (urls.length === MAX_LINKS) break;
  }
  return urls;
}

/** The search query for the key point: its path and title, without repeats. */
export function webQuery(kp: { title: string; path: string[] }): string {
  return [...new Set([...kp.path, kp.title])].join(" ").slice(0, 200);
}

/** Sources and web results the learner can see as citations, without duplicates. */
export function citationsFor(sources: Attachment[], hits: WebHit[]): Citation[] {
  const out: Citation[] = [];
  const add = (title: string, url: string) => {
    if (!isVideoUrl(url) && !out.some((c) => c.url === url)) out.push({ title, url });
  };
  for (const a of sources) if (a.url) add(a.title, a.url);
  for (const h of hits) add(h.title, h.url);
  return out.slice(0, MAX_CITATIONS);
}

export function formatNotes(notes: Note[]): string {
  return fitLines(
    notes.map((n) => `Note "${n.title}": ${cut(n.contentText, 1500)}`),
    NOTES_BUDGET,
  );
}

export function formatSources(sources: Attachment[], pages: WebPage[], failed: WebFailure[]): string {
  const lines = sources
    .filter((a) => !(a.url && isVideoUrl(a.url)))
    .map((a) => `- ${a.kind} "${a.title}"${a.url ? ` (${a.url})` : ""}${a.note ? ` - ${cut(a.note, 300)}` : ""}`);
  for (const p of pages) lines.push(`Page: ${p.title}\nURL: ${p.url}\n${cut(p.text, 2000)}`);
  for (const f of failed) lines.push(`Could not read ${f.url}: ${f.reason}`);
  return fitLines(lines, SOURCES_BUDGET);
}

/** Fetched pages with their text, the budget split evenly between them. */
export function formatWebPages(pages: WebPage[]): string {
  if (pages.length === 0) return "";
  const each = Math.floor(WEB_PAGES_BUDGET / pages.length);
  return pages.map((p) => `Page: ${p.title}\nURL: ${p.url}\n${cut(p.text, each)}`).join("\n\n");
}

/** Search hits whose page was not fetched, as snippets. */
export function unfetchedHits(hits: WebHit[], pages: WebPage[]): WebHit[] {
  const fetched = new Set(pages.map((p) => normalizeUrl(p.url)));
  return hits.filter((h) => !fetched.has(normalizeUrl(h.url)));
}

export function formatHits(hits: WebHit[]): string {
  return fitLines(
    hits.map((h) => `- ${h.title} (${h.url})\n  ${cut(h.snippet, 300)}`),
    WEB_BUDGET,
  );
}

/**
 * Orders the latest records of other key points: ancestors, then children,
 * then siblings, then the rest. Within each group the newest order is kept.
 */
export function orderRecords(
  rows: LatestRecordRow[],
  kp: { id: string; parentId: string | null },
  tree: KeyPointListItem[],
): LatestRecordRow[] {
  const parentOf = new Map<string, string | null>(tree.map((k) => [k.id, k.parentId]));
  const ancestors = new Set<string>();
  for (let p = kp.parentId; p && !ancestors.has(p); p = parentOf.get(p) ?? null) ancestors.add(p);
  const rank = (kpId: string): number => {
    if (ancestors.has(kpId)) return 0;
    const parent = parentOf.get(kpId);
    if (parent === kp.id) return 1;
    if (parent === kp.parentId) return 2;
    return 3;
  };
  return [...rows].sort((a, b) => rank(a.kpId) - rank(b.kpId));
}

const byOrder = (a: KeyPointListItem, b: KeyPointListItem): number =>
  a.position - b.position || a.createdAt.getTime() - b.createdAt.getTime();

function formatTreeItem(item: KeyPointListItem, prefix: string, records: LatestRecordRow[], indent = ""): string {
  const meta: string[] = [];
  if (item.priority && item.priority !== "standard") meta.push(`priority: ${item.priority}`);
  if (item.covers?.length) meta.push(`covers (${item.covers.length}): ${cut(item.covers.map((c) => c.title).join(", "), 200)}`);
  const metaText = meta.length > 0 ? ` [${meta.join("; ")}]` : "";
  const head = `${indent}${prefix}${item.title}${metaText}`;
  const record = records.find((r) => r.kpId === item.id);
  if (!record) return `${head} - not taught yet. Covers: ${cut(item.description || "(no description)", 300)}`;
  const gaps = record.gaps.length > 0 ? `\n${indent}   Gaps: ${record.gaps.join("; ")}` : "";
  return `${head} - finished (${record.bloomLevel}): ${cut(record.summary, 600)}${gaps}`;
}

/** The key point's ancestors from top (root) down to its immediate parent. */
export function ancestorsOf(kp: { parentId: string | null }, tree: KeyPointListItem[]): KeyPointListItem[] {
  const byId = new Map(tree.map((k) => [k.id, k]));
  const seen = new Set<string>();
  const out: KeyPointListItem[] = [];
  for (let p = kp.parentId; p && !seen.has(p); ) {
    seen.add(p);
    const node = byId.get(p);
    if (!node) break;
    out.unshift(node);
    p = node.parentId;
  }
  return out;
}

/**
 * The key point's ancestors from top to immediate parent, each marked finished (with level, summary and gaps)
 * or not taught yet (with its description). Empty for top-level key points.
 */
export function formatAncestors(
  kp: { parentId: string | null },
  tree: KeyPointListItem[],
  records: LatestRecordRow[],
): string {
  const ancestors = ancestorsOf(kp, tree);
  if (ancestors.length === 0) return "";
  return fitLines(
    ancestors.map((a, i) => formatTreeItem(a, `${i + 1}. `, records)),
    ANCESTORS_BUDGET,
  );
}

/** The key point's siblings (itself included) in their order under the shared parent. */
export function siblingsOf(kp: { id: string; parentId: string | null }, tree: KeyPointListItem[]): KeyPointListItem[] {
  return tree.filter((k) => k.parentId === kp.parentId).sort(byOrder);
}

/**
 * The key point's siblings in order, each marked as this key point, finished (with its latest record's level,
 * summary and gaps) or not taught yet (with its description), so the tutor knows what comes before and after.
 * Empty when the key point has no siblings.
 */
export function formatSiblings(
  kp: { id: string; parentId: string | null },
  tree: KeyPointListItem[],
  records: LatestRecordRow[],
): string {
  const siblings = siblingsOf(kp, tree);
  if (!siblings.some((s) => s.id !== kp.id)) return "";
  const lines = siblings.map((s, i) =>
    s.id === kp.id ? `${i + 1}. ${s.title} - THIS KEY POINT` : formatTreeItem(s, `${i + 1}. `, records),
  );
  return fitLines(lines, SIBLINGS_BUDGET);
}

/** Descendants of the key point in pre-order (siblings sorted by position), with nesting depth (0 = direct child). */
export function nestedOf(
  kp: { id: string },
  tree: KeyPointListItem[],
): { item: KeyPointListItem; depth: number }[] {
  const childrenByParent = new Map<string, KeyPointListItem[]>();
  for (const k of tree) {
    if (!k.parentId) continue;
    const list = childrenByParent.get(k.parentId) ?? [];
    list.push(k);
    childrenByParent.set(k.parentId, list);
  }
  for (const list of childrenByParent.values()) list.sort(byOrder);

  const out: { item: KeyPointListItem; depth: number }[] = [];
  const seen = new Set<string>([kp.id]);
  const walk = (parentId: string, depth: number) => {
    for (const child of childrenByParent.get(parentId) ?? []) {
      if (seen.has(child.id)) continue;
      seen.add(child.id);
      out.push({ item: child, depth });
      walk(child.id, depth + 1);
    }
  };
  walk(kp.id, 0);
  return out;
}

/**
 * Nested key points under this key point in tree order, each marked finished or not taught yet (with what it covers),
 * so the tutor defers their detailed material to those child sessions. Empty when there are no nested key points.
 */
export function formatNested(
  kp: { id: string },
  tree: KeyPointListItem[],
  records: LatestRecordRow[],
): string {
  const nested = nestedOf(kp, tree);
  if (nested.length === 0) return "";
  return fitLines(
    nested.map(({ item, depth }) => formatTreeItem(item, "- ", records, "  ".repeat(depth))),
    NESTED_BUDGET,
  );
}

export function formatOthers(rows: LatestRecordRow[]): string {
  return fitLines(
    rows.map((r) => `- ${r.title} (${r.bloomLevel}): ${cut(r.summary, 600)}`),
    OTHERS_BUDGET,
  );
}

/**
 * The entire subject tree in pre-order, with each node marked as `THIS KEY POINT`,
 * `finished (<level>): <summary>` (plus gaps), or `not taught yet. Covers: <description>`.
 * Empty when the subject only contains this key point.
 */
export function formatSubjectTree(
  kp: { id: string },
  tree: KeyPointListItem[],
  records: LatestRecordRow[],
): string {
  if (tree.length <= 1) return "";
  const ids = new Set(tree.map((k) => k.id));
  const roots: KeyPointListItem[] = [];
  const childrenByParent = new Map<string, KeyPointListItem[]>();
  for (const k of tree) {
    if (!k.parentId || !ids.has(k.parentId)) {
      roots.push(k);
    } else {
      const list = childrenByParent.get(k.parentId) ?? [];
      list.push(k);
      childrenByParent.set(k.parentId, list);
    }
  }
  roots.sort(byOrder);
  for (const list of childrenByParent.values()) list.sort(byOrder);

  const lines: string[] = [];
  const seen = new Set<string>();
  const walk = (item: KeyPointListItem, depth: number) => {
    if (seen.has(item.id)) return;
    seen.add(item.id);
    const indent = "  ".repeat(depth);
    lines.push(
      item.id === kp.id
        ? `${indent}- ${item.title} - THIS KEY POINT`
        : formatTreeItem(item, "- ", records, indent),
    );
    for (const child of childrenByParent.get(item.id) ?? []) {
      walk(child, depth + 1);
    }
  };
  for (const root of roots) walk(root, 0);
  return fitLines(lines, SUBJECT_TREE_BUDGET);
}

/** Joins the non-empty sections under their headings. */
export function assembleContext(sections: { title: string; body: string }[]): string {
  return sections
    .filter((s) => s.body)
    .map((s) => `## ${s.title}\n${s.body}`)
    .join("\n\n");
}

/**
 * The messages a tutor turn at `stage` sees: that stage's messages, plus the tutor's last reply when it was sent in
 * another stage (the question the learner is now answering). `movedFrom` is that other stage, or null.
 */
export function stageHistory(
  all: TeachingMessage[],
  stage: TeachingStage,
): { history: TeachingMessage[]; movedFrom: TeachingStage | null } {
  const lastTutor = all.findLast((m) => m.role === "assistant");
  if (lastTutor && lastTutor.level !== stage) {
    return {
      history: all.filter((m) => m.level === stage || m.id === lastTutor.id),
      movedFrom: lastTutor.level,
    };
  }
  return { history: all.filter((m) => m.level === stage), movedFrom: null };
}

/**
 * Splits a stage's history for the rolling summary. Within the budget nothing is older. Past it, the newest messages
 * up to `ROLLING_KEEP_CHARS` stay in full (at least the last one) and the earlier messages of the stage are `older`.
 * Messages of other stages are never `older`; they stay in `recent` in order.
 */
export function splitForRolling(
  messages: TeachingMessage[],
  stage: TeachingStage,
): { older: TeachingMessage[]; recent: TeachingMessage[] } {
  const total = messages.reduce((n, m) => n + m.text.length, 0);
  if (total <= HISTORY_CHAR_BUDGET) return { older: [], recent: messages };
  let size = 0;
  let start = messages.length;
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (!m) continue;
    if (size + m.text.length > ROLLING_KEEP_CHARS && start < messages.length) break;
    size += m.text.length;
    start = i;
  }
  const earlier = messages.slice(0, start);
  return {
    older: earlier.filter((m) => m.level === stage),
    recent: [...earlier.filter((m) => m.level !== stage), ...messages.slice(start)],
  };
}

/** The stage's messages after the rolling summary's cut-off. Other stages' messages are kept. */
export function afterRolling(messages: TeachingMessage[], stage: TeachingStage, coversUntil: Date | null): TeachingMessage[] {
  if (!coversUntil) return messages;
  return messages.filter((m) => m.level !== stage || m.createdAt.getTime() > coversUntil.getTime());
}

const levelRank = (level: string): number => BLOOM_LEVELS.indexOf(level as BloomLevel);

/** The Bloom-level checkpoints, one per level in level order. Rolling and review checkpoints are left out. */
export function bloomCheckpoints(checkpoints: TeachingCheckpoint[]): (TeachingCheckpoint & { stage: BloomLevel })[] {
  return BLOOM_LEVELS.flatMap((level) => {
    const c = checkpoints.find((x) => x.stage === level);
    return c ? [{ ...c, stage: level }] : [];
  });
}

/**
 * The highest covered level such that it and every lower covered level are solid. Stops at the first level that is not
 * solid, so null when the lowest covered level is not solid or there are no verdicts.
 */
export function verifiedLevelOf(verdicts: LevelVerdict[]): BloomLevel | null {
  const ordered = [...verdicts].sort((a, b) => levelRank(a.level) - levelRank(b.level));
  let verified: BloomLevel | null = null;
  for (const v of ordered) {
    if (v.verdict !== "solid") break;
    verified = v.level;
  }
  return verified;
}

/**
 * One result per Bloom checkpoint, in level order. The verdict is Review's for that level, null when Review did not
 * judge it. The summary is Review's sentence when there is one, else the checkpoint's own.
 */
export function levelResults(checkpoints: { stage: BloomLevel; summary: string }[], verdicts: LevelVerdict[]): LevelResult[] {
  return [...checkpoints]
    .sort((a, b) => levelRank(a.stage) - levelRank(b.stage))
    .map((c) => {
      const v = verdicts.find((x) => x.level === c.stage);
      return { level: c.stage, verdict: v?.verdict ?? null, summary: v?.summary || c.summary };
    });
}

/**
 * The stage messages with the tutor's nearest earlier message in front when the stage opens with a learner message,
 * so the learner's answer is read with the question it answers. `all` is the whole session, oldest first.
 */
export function withLeadingQuestion(all: TeachingMessage[], stageMessages: TeachingMessage[]): TeachingMessage[] {
  const first = stageMessages[0];
  if (!first || first.role !== "user") return stageMessages;
  const at = all.findIndex((m) => m.id === first.id);
  if (at < 0) return stageMessages;
  const question = all.slice(0, at).findLast((m) => m.role === "assistant");
  return question ? [question, ...stageMessages] : stageMessages;
}

/** How many learner messages the stage has, summarised or not. */
export function learnerCount(messages: TeachingMessage[], stage: TeachingStage): number {
  return messages.filter((m) => m.role === "user" && m.level === stage).length;
}

/**
 * Recent stored messages as model messages, within a budget. Always starts with a user message; `opening` stands in
 * for the opening prompt when the kept messages start with a tutor message and nothing was trimmed. Consecutive
 * messages from the same role are merged.
 */
export function toLlmMessages(stored: TeachingMessage[], opening?: string): LlmMessage[] {
  const kept: LlmMessage[] = [];
  let size = 0;
  for (let i = stored.length - 1; i >= 0; i--) {
    const m = stored[i];
    if (!m) continue;
    if (size + m.text.length > HISTORY_CHAR_BUDGET && kept.length > 0) break;
    kept.unshift({ role: m.role, content: m.text });
    size += m.text.length;
  }
  if (kept[0]?.role !== "user") {
    // Mid-session the cut can land on a tutor message; say so instead of asking the tutor to start over.
    const trimmed = kept.length < stored.length;
    kept.unshift({ role: "user", content: trimmed ? OMITTED_PROMPT : (opening ?? OPEN_PROMPT) });
  }
  const merged: LlmMessage[] = [];
  for (const m of kept) {
    const last = merged.at(-1);
    if (last && last.role === m.role) last.content = `${last.content}\n\n${m.content}`;
    else merged.push({ role: m.role, content: m.content });
  }
  return merged;
}

/** The whole session as labelled text, dropping the oldest lines past the budget. */
export function transcript(messages: TeachingMessage[]): string {
  const kept: string[] = [];
  let size = 0;
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (!m) continue;
    const line = `${m.role === "user" ? "Learner" : "Tutor"}: ${m.text}`;
    if (size + line.length > TRANSCRIPT_CHAR_BUDGET && kept.length > 0) break;
    kept.unshift(line);
    size += line.length;
  }
  return kept.join("\n\n");
}
