import { describe, expect, it } from "vitest";
import { clock, currentStep, planForHours } from "./hoursPlan";

describe("«فاضلّك كام ساعة؟» plans match the videos", () => {
  it("8 hours = «معاك ٨ ساعات» hour by hour", () => {
    const p = planForHours(8);
    expect(p.video).toBe("ep2");
    expect(p.steps.map((s) => s.at)).toEqual([8, 7, 5, 4, 3, 1]);
    expect(p.steps.map((s) => s.tool)).toEqual(["upload", "papers", "quiz", "podcast", "mistakes", "sleep"]);
  });
  it("24 hours = «معاك ٢٤ ساعة»: 24, 22, 18, 12, 8, 7", () => {
    const p = planForHours(24);
    expect(p.video).toBe("ep5");
    expect(p.steps.map((s) => s.at)).toEqual([24, 22, 18, 12, 8, 7]);
  });
  it("3 hours = «معاك ٣ ساعات»: paper, solve, no studying, worries", () => {
    const p = planForHours(3);
    expect(p.video).toBe("ep6");
    expect(p.steps.map((s) => s.tool)).toEqual(["paper", "papers", "food", "worry"]);
  });
  it("steps always count down, whatever the hours", () => {
    for (let h = 1; h <= 72; h += 0.5) {
      const at = planForHours(h).steps.map((s) => s.at);
      for (let i = 1; i < at.length; i++) expect(at[i]).toBeLessThan(at[i - 1]);
    }
  });
  it("knows which step is now", () => {
    const p = planForHours(8);
    expect(currentStep(p, 8)).toBe(0);
    expect(currentStep(p, 4.5)).toBe(2);
    expect(currentStep(p, 0.5)).toBe(5);
    expect(clock(3_725_000)).toBe("1:02:05");
  });
});
