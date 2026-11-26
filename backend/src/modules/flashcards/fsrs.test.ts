import { describe, expect, test } from "bun:test";
import { FsrsScheduler, reviveCard } from "./fsrs";

const now = new Date("2026-01-01T10:00:00.000Z");

describe("FsrsScheduler", () => {
  const scheduler = new FsrsScheduler({ enableFuzz: false });

  test("a new card survives a JSON round-trip and can be reviewed", async () => {
    const created = await scheduler.newCard(now);
    const stored = JSON.parse(JSON.stringify(created));
    expect(typeof stored.dueAt).toBe("string");

    const { card, revlog } = await scheduler.review(reviveCard(stored), 3, now);
    expect(card.dueAt).toBeInstanceOf(Date);
    expect(card.dueAt.getTime()).toBeGreaterThan(now.getTime());
    expect(card.lastReviewAt).toBeInstanceOf(Date);
    expect(revlog).toBeDefined();
  });

  test("review does not mutate the input card", async () => {
    const created = await scheduler.newCard(now);
    const before = JSON.stringify(created);
    await scheduler.review(reviveCard(JSON.parse(before)), 3, now);
    expect(JSON.stringify(created)).toBe(before);
  });

  test("state after a round-trip matches the original", async () => {
    const created = await scheduler.newCard(now);
    const first = await scheduler.review(created, 3, now);
    const restored = reviveCard(JSON.parse(JSON.stringify(first.card)));
    expect(restored.dueAt.getTime()).toBe(first.card.dueAt.getTime());
    expect(restored.state).toBe(first.card.state);
    expect(restored.reps).toBe(first.card.reps);
  });

  test("a new card's lastReviewAt stays empty through the round-trip", async () => {
    const created = await scheduler.newCard(now);
    const restored = reviveCard(JSON.parse(JSON.stringify(created)));
    expect(restored.lastReviewAt ?? null).toBeNull();
  });

  test("preview returns a card for each rating", async () => {
    const created = await scheduler.newCard(now);
    const next = await scheduler.preview(created, now);
    expect(Object.keys(next).sort()).toEqual(["1", "2", "3", "4"]);
    expect(next["4"].dueAt.getTime()).toBeGreaterThanOrEqual(next["1"].dueAt.getTime());
  });
});
