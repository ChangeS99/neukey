import { describe, expect, test } from "bun:test";
import { queueQueryDto } from "./flashcards.dto";
import { FlashcardsService } from "./flashcards.service";
import type { FlashcardsRepository } from "./flashcards.repository";

describe("queueQueryDto order", () => {
  test("defaults to mode all and order due", () => {
    const parsed = queueQueryDto.parse({});
    expect(parsed.mode).toBe("all");
    expect(parsed.order).toBe("due");
    expect(parsed.limit).toBe(50);
  });

  test("accepts revise mode with sorted or random order", () => {
    expect(queueQueryDto.parse({ mode: "revise", order: "sorted" }).order).toBe("sorted");
    expect(queueQueryDto.parse({ mode: "revise", order: "random", limit: "500" }).limit).toBe(200);
  });

  test("rejects unknown orders", () => {
    expect(() => queueQueryDto.parse({ order: "newest" })).toThrow();
  });
});

/** A FlashcardsService backed by a fake repository holding the given flashcard ids for one key point. */
function serviceWithIds(ids: string[]) {
  const applied: string[][] = [];
  const repo = {
    listFlashcardsByKp: async () => ids.map((id) => ({ id })),
    runInTransaction: async (fn: (r: FlashcardsRepository) => Promise<void>) => fn(repo as unknown as FlashcardsRepository),
    reorderFlashcards: async (_kpId: string, orderedIds: string[]) => {
      applied.push([...orderedIds]);
    },
  };
  const service = new FlashcardsService({
    flashcardsRepository: repo,
    keyPointsRepository: { findForUser: async () => ({}) },
    subjectsRepository: {},
    fsrsScheduler: {},
    authRepository: {},
  } as unknown as ConstructorParameters<typeof FlashcardsService>[0]);
  return { service, applied };
}

describe("FlashcardsService.reorder", () => {
  test("applies a full permutation", async () => {
    const { service, applied } = serviceWithIds(["a", "b", "c"]);
    await service.reorder("user", "kp", ["c", "a", "b"]);
    expect(applied).toEqual([["c", "a", "b"]]);
  });

  test("rejects missing, extra and duplicated ids", async () => {
    const { service, applied } = serviceWithIds(["a", "b"]);
    await expect(service.reorder("user", "kp", ["a"])).rejects.toThrow("exactly once");
    await expect(service.reorder("user", "kp", ["b", "b"])).rejects.toThrow("exactly once");
    await expect(service.reorder("user", "kp", ["a", "x"])).rejects.toThrow("exactly once");
    expect(applied).toEqual([]);
  });
});
