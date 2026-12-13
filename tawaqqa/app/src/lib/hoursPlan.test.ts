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
    expect(p.steps.filter((s) => s.tool === "quiz").map((s) => s.at)).toEqual([47, 23]);
    expect(planForHours(48).name).toBe("خطة اليومين");
    expect(planForHours(24).name).toBe("خطة الـ ٢٤ ساعة"); // the video plan stays as is
  });
  it("Ch.26: with the exam's date, nights are real nights (11 pm → 7 am)", () => {
    const exam = new Date(2026, 11, 19, 9, 0).getTime(); // Sat 09:00
    const p = planForHours(72, exam);
    expect(p.steps.filter((s) => s.tool === "sleep").map((s) => s.at)).toEqual([58, 34, 10]);
    for (const s of p.steps.filter((x) => x.tool === "sleep")) expect(new Date(exam - s.at * 3_600_000).getHours()).toBe(23);
    expect(p.steps.at(-1)?.tool).toBe("food"); // exam morning: breakfast, no new studying
    for (const s of p.steps.filter((x) => x.tool === "quiz")) expect(new Date(exam - s.at * 3_600_000).getHours()).toBe(7);
  });
  it("Ch.26: no study step ever starts inside a night, at any start hour", () => {
    for (const examHour of [8, 9, 13, 18, 22]) {
      const exam = new Date(2026, 11, 19, examHour, 0).getTime();
      for (let h = 30.5; h <= 72; h += 0.5) {
        const p = planForHours(h, exam);
        const nights = p.steps.filter((s) => s.tool === "sleep").map((s) => s.at);
        const at = p.steps.map((s) => s.at);
        for (let i = 1; i < at.length; i++) expect(at[i]).toBeLessThan(at[i - 1]);
        for (const s of p.steps) if (s.tool !== "sleep") for (const n of nights) if (s.at <= n && s.at > n - 8) throw new Error(`${examHour} ${h} ${s.tool}@${s.at} night ${n} :: ${p.steps.map((x) => x.tool + x.at).join(" ")}`);
        if (!p.steps.some((s) => s.tool === "top" || s.tool === "quiz")) throw new Error(`no study ${examHour} ${h} :: ${p.steps.map((x) => x.tool + x.at).join(" ")}`);
      }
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
