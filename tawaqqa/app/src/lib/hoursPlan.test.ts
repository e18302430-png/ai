import { describe, expect, it } from "vitest";
import { clock, currentStep, examDateFromHours, planForHours } from "./hoursPlan";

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
  it("Ch.26: 3 days = the real days, a night of sleep every 24 h, a look back each morning", () => {
    const p = planForHours(72);
    expect(p.name).toBe("خطة الـ ٣ أيام");
    expect(p.steps.filter((s) => s.tool === "sleep").map((s) => s.at)).toEqual([55, 31, 7]);
    expect(p.steps.filter((s) => s.tool === "quiz").map((s) => s.at)).toEqual([48, 24]);
    expect(planForHours(48).name).toBe("خطة اليومين");
    expect(planForHours(48).steps.filter((s) => s.tool === "sleep").map((s) => s.at)).toEqual([31, 7]);
    expect(planForHours(24).name).toBe("خطة الـ ٢٤ ساعة"); // the video plan stays as is
  });
  it("knows which step is now", () => {
    const p = planForHours(8);
    expect(currentStep(p, 8)).toBe(0);
    expect(currentStep(p, 4.5)).toBe(2);
    expect(currentStep(p, 0.5)).toBe(5);
    expect(clock(3_725_000)).toBe("1:02:05");
  });
});

describe("hours picked on Home → the subject's exam date", () => {
  const at = new Date(2026, 11, 19, 9, 0).getTime(); // 19 Dec 2026, 09:00 local
  it("fills an empty date with the exam's local day", () => {
    expect(examDateFromHours("", at)).toBe("2026-12-19");
    expect(examDateFromHours(undefined, new Date(2026, 0, 5, 23, 30).getTime())).toBe("2026-01-05");
  });
  it("never overwrites a date the student set", () => {
    expect(examDateFromHours("2027-01-10", at)).toBeNull();
    expect(examDateFromHours("2027-01-10", at, "2026-12-25")).toBeNull();
  });
  it("a second pick replaces the date this card filled («أسبوع» → «يومين»)", () => {
    expect(examDateFromHours("2026-12-25", at, "2026-12-25")).toBe("2026-12-19");
    expect(examDateFromHours("2026-12-19", at, "2026-12-19")).toBeNull(); // same day: nothing to change
  });
  it("ignores a missing time", () => {
    expect(examDateFromHours("", NaN)).toBeNull();
    expect(examDateFromHours("", 0)).toBeNull();
  });
});
