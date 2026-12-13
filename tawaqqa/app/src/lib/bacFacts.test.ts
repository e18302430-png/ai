import { describe, expect, it } from "vitest";
import { assessCheck, daysUntil, MODELS } from "./bacFacts";

describe("bac assessments (60% to sit the first attempt)", () => {
  it("6 of 10 is enough, 5 of 10 needs one more", () => {
    expect(assessCheck(6, 10)).toEqual({ pct: 60, ok: true, more: 0 });
    expect(assessCheck(5, 10)).toEqual({ pct: 50, ok: false, more: 1 });
  });
  it("rounds the requirement up (7 assessments → 5 needed)", () => {
    expect(assessCheck(4, 7)?.more).toBe(1);
    expect(assessCheck(5, 7)?.ok).toBe(true);
  });
  it("ignores impossible input", () => {
    expect(assessCheck(3, 0)).toBeNull();
    expect(assessCheck(-1, 5)).toBeNull();
    expect(assessCheck(12, 10)).toEqual({ pct: 100, ok: true, more: 0 });
  });
});

describe("daysUntil", () => {
  it("counts whole days and never goes negative", () => {
    expect(daysUntil("2027-01-09", new Date("2026-12-13T10:00:00+02:00"))).toBe(27);
    expect(daysUntil("2027-01-09", new Date("2027-02-01T10:00:00+02:00"))).toBe(0);
  });
});

describe("MODELS", () => {
  it("says honestly where each sample paper stands, with no download links", () => {
    expect(MODELS.length).toBeGreaterThan(0);
    for (const m of MODELS) {
      expect(["ready", "partial", "soon"]).toContain(m.status);
      expect(m.note).not.toMatch(/https?:|مسرب/);
      if (m.url) expect(m.url).toMatch(/^https:\/\/moe\.gov\.eg\//);
    }
    expect(MODELS.find((m) => /تانية/.test(m.who))?.status).toBe("soon");
  });
});
