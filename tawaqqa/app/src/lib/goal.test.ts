import { describe, expect, it } from "vitest";
import { clampGoal, goalLabel, goalOf, makeGoal } from "./goal";
import type { SavedAnalysis } from "./types";

describe("goal", () => {
  it("keeps targets between 50 and 100", () => {
    expect(clampGoal(20)).toBe(50);
    expect(clampGoal(140)).toBe(100);
    expect(clampGoal(77.6)).toBe(78);
  });
  it("stamps the day it was set", () => {
    expect(makeGoal(85, new Date("2026-12-05T10:00:00Z"))).toEqual({ target: 85, set: "2026-12-05" });
  });
  it("reads the subject's goal, or none", () => {
    const base = { result: {}, mastery: {}, done: {}, examDate: "" } as unknown as SavedAnalysis;
    expect(goalOf(base)).toBeNull();
    expect(goalOf({ ...base, extras: { goal: { target: 90, set: "" } } })).toBe(90);
  });
  it("names the goal", () => {
    expect(goalLabel(85, true)).toBe("امتياز · 85%");
    expect(goalLabel(70, false)).toBe("Good · 70%");
  });
});
