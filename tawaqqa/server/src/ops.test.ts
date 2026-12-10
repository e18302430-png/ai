import { describe, expect, it } from "vitest";
import { PRICES } from "./paymob.js";
import { needsHuman, playbook, spikes } from "./agent/ops.js";

describe("ops bot playbook", () => {
  const ctx = { appUrl: "https://x.test/" };
  it("server-side failures: refunded + try again, with a link", () => {
    for (const c of ["timeout", "internal", "upstream", "rate_limited", "ai_error"]) {
      const m = playbook(c, ctx)!;
      expect(m.title).toContain("الرصيد رجع");
      expect(m.text).toContain("https://x.test/");
    }
  });
  it("file problems get a precise fix", () => {
    expect(playbook("unreadable", ctx)!.text).toMatch(/صوّر|نور/);
    expect(playbook("too_large", ctx)!.text).toContain("لخّص كتاب");
    expect(playbook("upload_fetch", ctx)!.title).toContain("الرفع");
  });
  it("quota: only offers the exam-night pass when an exam is close", () => {
    expect(playbook("quota_exceeded", ctx)).toBeNull();
    expect(playbook("quota_exceeded", { ...ctx, examSoon: true })!.text).toContain(`بـ ${PRICES.exam_pass} جنيه`);
  });
  it("never messages about noise or normal states", () => {
    for (const c of ["js_error", "render_error", "offline", "unauthorized", "cancelled", "whatever"]) expect(playbook(c, ctx)).toBeNull();
  });
  it("never promises grades or leaks", () => {
    for (const c of ["unreadable", "too_large", "timeout", "upload_failed"]) expect(playbook(c, { ...ctx, examSoon: true })!.text).not.toMatch(/مضمون|مسرّب|تسريب/);
  });
});

describe("ops bot: money goes to a human", () => {
  it("flags payments/refunds/account issues", () => {
    for (const t of ["دفعت 250 ومتفعلش", "عايز استرجع فلوسي", "حولت فودافون كاش", "حسابي اتقفل ليه", "I paid but nothing"]) expect(needsHuman(t)).toBe(true);
  });
  it("lets product questions through", () => {
    for (const t of ["الملف مش بيترفع", "إزاي أربط تيليجرام؟", "التحليل وقف"]) expect(needsHuman(t)).toBe(false);
  });
});

describe("ops bot spikes", () => {
  const now = new Date("2026-12-09T20:00:00Z");
  const at = (m: number) => new Date(now.getTime() - m * 60_000).toISOString();
  it("≥ 5 different students in 15 min = spike; repeats by one student don't count", () => {
    const rows = [
      ...["a", "b", "c", "d", "e"].map((who) => ({ code: "timeout", who, at: at(3) })),
      ...Array.from({ length: 9 }, () => ({ code: "render_error", who: "z", at: at(2) })),
      ...["a", "b", "c", "d", "e"].map((who) => ({ code: "internal", who, at: at(40) })),
    ];
    expect(spikes(rows, now)).toEqual([{ code: "timeout", students: 5 }]);
  });
});
