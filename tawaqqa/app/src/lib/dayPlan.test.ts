import { describe, expect, it } from "vitest";
import { currentStop, roadForDays } from "./dayPlan";

describe("«🗺️ طريقك للامتحان» road of days", () => {
  it("a week: upload → past papers → study parts with a spaced review → mock → mistakes → exam night", () => {
    const r = roadForDays(7);
    expect(r.days).toBe(7);
    expect(r.stops[0].tool).toBe("upload");
    expect(r.stops[1].tool).toBe("papers");
    expect(r.stops.slice(-3).map((s) => s.tool)).toEqual(["mock", "mistakes", "sleep"]);
    expect(r.stops.some((s) => s.tool === "top")).toBe(true);
  });
  it("stops always go forward in time and never pile up on a phone", () => {
    for (const d of [4, 5, 6, 7, 10, 14, 21, 30, 60]) {
      const r = roadForDays(d);
      for (let i = 1; i < r.stops.length; i++) expect(r.stops[i].at).toBeLessThan(r.stops[i - 1].at);
      expect(r.stops.length).toBeLessThanOrEqual(12);
      expect(r.stops[0].at).toBe(r.days);
    }
  });
  it("long roads get spaced reviews", () => {
    expect(roadForDays(14).stops.some((s) => s.review)).toBe(true);
  });
  it("today's stop moves along the road", () => {
    const r = roadForDays(7);
    expect(currentStop(r, 7)).toBe(0);
    expect(currentStop(r, 1.5)).toBe(r.stops.findIndex((s) => s.tool === "mock"));
  });
});
