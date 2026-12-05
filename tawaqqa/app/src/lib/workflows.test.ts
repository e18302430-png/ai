import { describe, expect, it } from "vitest";
import { WORKFLOWS, advance, startFlow, suggestFlow } from "./workflows";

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
    s = advance(s);
    expect(s).toMatchObject({ step: 1, done: [0], finished: false });
    s = advance(advance(s));
    expect(s).toMatchObject({ step: 2, done: [0, 1, 2], finished: true });
  });
  it("suggests by how close the exam is", () => {
    expect(suggestFlow(0)).toBe("night");
    expect(suggestFlow(6)).toBe("week");
    expect(suggestFlow(null)).toBe("lesson");
  });
});
