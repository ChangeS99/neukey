import { describe, expect, test } from "bun:test";
import { addDays, localDay, safeTimeZone, streaks } from "./flashcards.stats";

describe("streaks", () => {
  test("counts back from today", () => {
    expect(streaks(["2026-11-24", "2026-11-25", "2026-11-26"], "2026-11-26")).toEqual({ current: 3, longest: 3 });
  });

  test("keeps yesterday's streak alive before today's first review", () => {
    expect(streaks(["2026-11-24", "2026-11-25"], "2026-11-26").current).toBe(2);
  });

  test("a missed day ends the streak", () => {
    expect(streaks(["2026-11-23", "2026-11-24"], "2026-11-26").current).toBe(0);
  });

  test("longest spans month ends and ignores order", () => {
    expect(streaks(["2026-11-02", "2026-10-31", "2026-11-01", "2026-11-20"], "2026-11-26")).toEqual({ current: 0, longest: 3 });
  });

  test("empty history", () => {
    expect(streaks([], "2026-11-26")).toEqual({ current: 0, longest: 0 });
  });
});

describe("days and zones", () => {
  test("addDays crosses a year", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  test("localDay uses the zone", () => {
    const at = new Date("2026-11-26T02:00:00Z");
    expect(localDay(at, "UTC")).toBe("2026-11-26");
    expect(localDay(at, "America/New_York")).toBe("2026-11-25");
  });

  test("unknown zones fall back to UTC", () => {
    expect(safeTimeZone("Mars/Base")).toBe("UTC");
    expect(safeTimeZone(undefined)).toBe("UTC");
    expect(safeTimeZone("Asia/Tokyo")).toBe("Asia/Tokyo");
  });
});
