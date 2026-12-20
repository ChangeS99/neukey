import type { FlashcardSchedule } from "@/lib/api/flashcards";
import { buildTree } from "@/lib/domain/tree";
import type { KeyPoint, KeyPointNode } from "@/lib/domain/types";
import { SUBJECT_ROOT_ID } from "@/features/tree/utility/expansion";

/** Review workload for one key point (or the subject root), including nested key points. */
export type KpReviewMetrics = {
  /** Scheduled cards due at or before `now`. */
  dueNow: number;
  /** Scheduled cards, due or upcoming. */
  scheduled: number;
  /** New cards not studied yet. */
  newCount: number;
  /** Earliest due date among the scheduled cards, if any. */
  nextDueAt: string | null;
};

const EMPTY: KpReviewMetrics = { dueNow: 0, scheduled: 0, newCount: 0, nextDueAt: null };

function merge(a: KpReviewMetrics, b: KpReviewMetrics): KpReviewMetrics {
  let nextDueAt = a.nextDueAt;
  if (b.nextDueAt && (!nextDueAt || new Date(b.nextDueAt).getTime() < new Date(nextDueAt).getTime())) {
    nextDueAt = b.nextDueAt;
  }
  return {
    dueNow: a.dueNow + b.dueNow,
    scheduled: a.scheduled + b.scheduled,
    newCount: a.newCount + b.newCount,
    nextDueAt,
  };
}

/**
 * Builds per-key-point review metrics from the subject schedule. A key point's
 * numbers include every nested key point below it; the subject root
 * (`SUBJECT_ROOT_ID`) totals the whole schedule.
 */
export function computeReviewMetrics(
  keyPoints: readonly KeyPoint[],
  schedule: FlashcardSchedule,
  now: Date,
): Record<string, KpReviewMetrics> {
  const nowMs = now.getTime();
  const own = new Map<string, KpReviewMetrics>();

  const ownFor = (kpId: string): KpReviewMetrics => {
    let m = own.get(kpId);
    if (!m) {
      m = { ...EMPTY };
      own.set(kpId, m);
    }
    return m;
  };

  for (const card of schedule.cards) {
    const m = ownFor(card.kpId);
    const dueMs = new Date(card.dueAt).getTime();
    m.scheduled += 1;
    if (dueMs <= nowMs) m.dueNow += 1;
    if (!m.nextDueAt || dueMs < new Date(m.nextDueAt).getTime()) m.nextDueAt = card.dueAt;
  }
  for (const k of schedule.newByKp) ownFor(k.kpId).newCount += k.count;

  let total: KpReviewMetrics = { ...EMPTY };
  for (const m of own.values()) total = merge(total, m);

  const out: Record<string, KpReviewMetrics> = { [SUBJECT_ROOT_ID]: total };

  const walk = (node: KeyPointNode): KpReviewMetrics => {
    let agg = { ...(own.get(node.id) ?? EMPTY) };
    for (const child of node.children) agg = merge(agg, walk(child));
    out[node.id] = agg;
    return agg;
  };
  for (const root of buildTree(keyPoints)) walk(root);

  // Key points left out of the forest (a cycle) still get their own numbers.
  for (const kp of keyPoints) {
    if (!out[kp.id]) out[kp.id] = { ...(own.get(kp.id) ?? EMPTY) };
  }

  return out;
}
