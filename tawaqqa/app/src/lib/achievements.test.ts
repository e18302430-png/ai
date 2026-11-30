import { describe, expect, it } from "vitest";
import { badges, streakOf, studyDays } from "./achievements";
import type { SavedAnalysis } from "./types";

describe("achievements", () => {
  const today = new Date(2026, 10, 30);
  it("streak counts consecutive study days (today or yesterday)", () => {
    expect(streakOf(new Set(["2026-11-28", "2026-11-29", "2026-11-30"]), today)).toBe(3);
    expect(streakOf(new Set(["2026-11-28", "2026-11-29"]), today)).toBe(2);
    expect(streakOf(new Set(["2026-11-27"]), today)).toBe(0);
  });
  it("badges from real activity", () => {
    const a = { result: {} as SavedAnalysis["result"], mastery: {}, done: { x: "2026-11-29", y: "2026-11-30" }, examDate: "" } as SavedAnalysis;
    const focus = [{ id: "f", subject: null, minutes: 25, started_at: new Date(2026, 10, 28, 10).toISOString() }];
    expect(studyDays([a], focus).size).toBe(3);
    const b = badges([a], focus, today);
    expect(b.find((x) => x.id === "first")!.earned).toBe(true);
    expect(b.find((x) => x.id === "streak3")!.earned).toBe(true);
    expect(b.find((x) => x.id === "streak7")!.earned).toBe(false);
  });
});
