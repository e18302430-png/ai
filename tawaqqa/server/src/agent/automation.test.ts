import { describe, expect, it } from "vitest";
import { AUTOMATION_DEFAULTS, handleAdminCallback } from "./automation.js";

describe("automation", () => {
  it("everything is on by default", () => {
    expect(Object.values(AUTOMATION_DEFAULTS).every(Boolean)).toBe(true);
  });
  it("ignores callback data that isn't a payment action", async () => {
    expect(await handleAdminCallback("1", "pay:maybe:abc")).toBeNull();
    expect(await handleAdminCallback("1", "cmd:خطة")).toBeNull();
  });
});

describe("📊 daily report text", () => {
  it("a number that couldn't be counted reads «—», never «null», and says which one", async () => {
    const { reportText } = await import("./automation.js");
    const t = reportText({ day: "2026-12-11", students: 40, newToday: 3, paidNow: null, analysesToday: 5, pending: 1, openTickets: 0, tgLinked: null, revenueMonth: 900, revenueToday: 0, refundedToday: 0, paidToday: 0, visitorsToday: null, problemsToday: null, errors: ["المشتركين"] }, "2026-12-11", null, { yesterday: true });
    expect(t).not.toMatch(/null|undefined|NaN/);
    expect(t).toContain("امبارح");
    expect(t).toContain("مقدرناش نحسب: المشتركين");
  });
});
