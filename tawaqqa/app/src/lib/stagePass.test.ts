import { describe, expect, it } from "vitest";
import { passMark, stageLevel, stagePassed } from "./stagePass";

const saved = (best: number | null, n: number) => ({ best, stage: { questions: Array.from({ length: n }, () => ({})) } });

describe("stage pass mark follows the real number of questions", () => {
  it("4 of 5, 4 of 4, 3 of 3", () => {
    expect(passMark(5)).toBe(4);
    expect(passMark(4)).toBe(4);
    expect(passMark(3)).toBe(3);
  });
  it("a 3-question stage can be passed (it used to need 4)", () => {
    expect(stagePassed(saved(3, 3))).toBe(true);
    expect(stagePassed(saved(2, 3))).toBe(false);
  });
  it("5 questions: 4 passes, 3 doesn't; nothing tried = not passed", () => {
    expect(stagePassed(saved(4, 5))).toBe(true);
    expect(stagePassed(saved(3, 5))).toBe(false);
    expect(stagePassed(saved(null, 5))).toBe(false);
    expect(stagePassed(undefined)).toBe(false);
  });
  it("mastery: all right = strong, passed = ok, else weak", () => {
    expect(stageLevel(5, 5)).toBe(2);
    expect(stageLevel(4, 5)).toBe(1);
    expect(stageLevel(3, 5)).toBe(0);
    expect(stageLevel(3, 3)).toBe(2);
    expect(stageLevel(2, 3)).toBe(0);
  });
});
