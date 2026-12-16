import { afterEach, describe, expect, it, vi } from "vitest";

describe("«🚦 الدور»", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("writes Cairo time in Arabic with the part of the day", async () => {
    const { cairoClock } = await import("./agent/aiGate.js");
    expect(cairoClock(Date.UTC(2026, 11, 16, 8, 0))).toBe("١٠:٠٠ الصبح");
    expect(cairoClock(Date.UTC(2026, 11, 16, 13, 30))).toBe("٣:٣٠ العصر");
    expect(cairoClock(Date.UTC(2026, 11, 16, 8, 0), "en")).toBe("10:00 AM (Cairo time)");
  });
  it("tells the student their number, when capacity is back, and about Telegram", async () => {
    const { lineText } = await import("./agent/aiGate.js");
    const t = lineText({ position: 12, at: Date.UTC(2026, 11, 16, 8, 0), telegram: false, open: false });
    expect(t).toContain("رقم ١٢ في الدور");
    expect(t).toContain("حوالي الساعة ١٠:٠٠ الصبح");
    expect(t).toContain("اربط تليجرام");
    expect(t).toContain("مش اتحسب عليك");
    expect(lineText({ position: 3, at: 0, telegram: true, open: true })).toContain("خلال دقايق");
  });
  it("puts subscribers first and keeps the order inside each group", async () => {
    const { paidFirst } = await import("./agent/aiGate.js");
    const rows = [{ user_id: "a", n: 1 }, { user_id: "b", n: 2 }, { user_id: "c", n: 3 }, { user_id: "b", n: 4 }];
    expect(paidFirst(rows, new Set(["b"])).map((r) => r.n)).toEqual([2, 4, 1, 3]);
    expect(paidFirst(rows, new Set()).map((r) => r.n)).toEqual([1, 2, 3, 4]);
  });
  it("tells a non-subscriber that subscribers go first, and a subscriber that they are ahead", async () => {
    const { lineText } = await import("./agent/aiGate.js");
    expect(lineText({ position: 5, at: 0, telegram: true, open: true })).toContain("المشتركين ليهم الأولوية");
    expect(lineText({ position: 1, at: 0, telegram: true, open: true, paid: true })).toContain("إنت مشترك");
  });
  it("never locks a server with no AI configured", async () => {
    for (const k of Object.keys(process.env)) if (/_API_KEY$|_TOKEN$|^GEMINI/.test(k)) vi.stubEnv(k, "");
    const { aiOpen, reopenAt } = await import("./agent/aiGate.js");
    expect(aiOpen()).toBe(true);
    expect(reopenAt(1000)).toBe(1000);
  });
});
