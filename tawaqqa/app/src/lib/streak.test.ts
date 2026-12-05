import { describe, expect, it } from "vitest";
import { lastWeek, streakOf } from "./streak";

describe("study streak", () => {
  const today = new Date(2026, 11, 5);
  it("counts consecutive days including today", () => {
    expect(streakOf(["2026-12-03", "2026-12-04", "2026-12-05"], today)).toEqual({ count: 3, today: true });
  });
  it("keeps yesterday's streak alive until today is over", () => {
    expect(streakOf(["2026-12-03", "2026-12-04"], today)).toEqual({ count: 2, today: false });
  });
  it("breaks on a missed day", () => {
    expect(streakOf(["2026-12-01", "2026-12-03"], today).count).toBe(0);
  });
  it("lists the last seven days", () => {
    const w = lastWeek(["2026-12-05", "2026-11-29"], today);
    expect(w).toHaveLength(7);
    expect(w[0]).toEqual(["2026-11-29", true]);
    expect(w[6]).toEqual(["2026-12-05", true]);
  });
});
