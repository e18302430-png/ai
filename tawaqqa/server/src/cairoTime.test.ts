import { describe, expect, it } from "vitest";
import { cairoDayStart, cairoMidnight, cairoMonthStart, cairoOffsetMin, cairoYesterday } from "./limits.js";

describe("Cairo day boundaries (DST-aware)", () => {
  it("winter is UTC+2", () => {
    expect(cairoOffsetMin(new Date("2026-12-12T10:00:00Z"))).toBe(120);
    expect(cairoMidnight("2026-12-12").toISOString()).toBe("2026-12-11T22:00:00.000Z");
  });
  it("summer is UTC+3 — a hard-coded +02:00 starts the day an hour late", () => {
    expect(cairoOffsetMin(new Date("2026-07-15T10:00:00Z"))).toBe(180);
    expect(cairoMidnight("2026-07-15").toISOString()).toBe("2026-07-14T21:00:00.000Z");
  });
  it("day / month / yesterday follow Cairo, not the server clock", () => {
    // 23:30 UTC on Jul 31 is already Aug 1 in Cairo.
    const now = new Date("2026-07-31T23:30:00Z");
    expect(cairoDayStart(now).toISOString()).toBe("2026-07-31T21:00:00.000Z");
    expect(cairoMonthStart(now).toISOString()).toBe("2026-07-31T21:00:00.000Z");
    expect(cairoYesterday(now)).toBe("2026-07-31");
    expect(cairoMonthStart(new Date("2026-12-12T10:00:00Z")).toISOString()).toBe("2026-11-30T22:00:00.000Z");
  });
});
