import { describe, expect, it } from "vitest";
import { WORKFLOWS, advance, flowSteps, startFlow, suggestFlow } from "./workflows";

describe("study workflows", () => {
  it("every workflow has steps with copy in both languages", () => {
    for (const w of WORKFLOWS) {
      expect(w.steps.length).toBeGreaterThanOrEqual(3);
      for (const s of w.steps) expect(s.ar[0] && s.en[0]).toBeTruthy();
    }
  });
  it("advances step by step and finishes after the last one", () => {
    let s = startFlow("review", new Date("2026-01-01"));
    expect(s).toMatchObject({ step: 0, done: [] });
    s = advance(s, 3);
    expect(s).toMatchObject({ step: 1, done: [0], finished: false });
    s = advance(advance(s, 3), 3);
    expect(s).toMatchObject({ step: 2, done: [0, 1, 2], finished: true });
  });
  it("suggests by how close the exam is", () => {
    expect(suggestFlow(0)).toBe("night");
    expect(suggestFlow(6)).toBe("week");
    expect(suggestFlow(20)).toBe("goal");
    expect(suggestFlow(60)).toBe("lesson");
    expect(suggestFlow(null)).toBe("lesson");
  });
  it("follows the term order and drops past papers when none were uploaded", () => {
    expect(WORKFLOWS.map((w) => w.id)).toEqual(["lesson", "review", "goal", "week", "night"]);
    expect(flowSteps("week", false).some((s) => s.tab === "papers")).toBe(false);
    expect(flowSteps("week", true).some((s) => s.tab === "papers")).toBe(true);
    // Understand before practising: the tutor always comes before the question bank.
    for (const w of WORKFLOWS) {
      const t = w.steps.findIndex((s) => s.tab === "tutor"), q = w.steps.findIndex((s) => s.tab === "qbank");
      if (t >= 0 && q >= 0 && w.id !== "review") expect(t).toBeLessThan(q);
    }
  });
});
