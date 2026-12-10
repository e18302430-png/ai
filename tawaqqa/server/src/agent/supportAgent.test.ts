import { describe, expect, it } from "vitest";
import { diagnose, type Account } from "./supportAgent.js";

const now = new Date("2026-12-11T00:00:00Z");
const ago = (m: number) => new Date(now.getTime() - m * 60_000).toISOString();
const base: Account = { now, paidUntil: null, remaining: 1, jobs: [], payments: [], problems: [], telegram: false };

describe("«🕵️ موظف الدعم» reads the account", () => {
  it("a payment waiting → says so with the minutes and nudges the admins", () => {
    const f = diagnose({ ...base, payments: [{ id: "p1", amount_egp: 49, status: "pending", admin_note: null, created_at: ago(40) }] });
    expect(f[0].action).toBe("nudge_payment");
    expect(f[0].paymentId).toBe("p1");
    expect(f[0].fact).toContain("49 ج");
    expect(f[0].fact).toContain("من 40 دقيقة");
  });
  it("a rejected payment shows the reason", () => {
    const f = diagnose({ ...base, payments: [{ id: "p", amount_egp: 39, status: "rejected", admin_note: "المبلغ ماوصلش", created_at: ago(90) }] });
    expect(f[0].fact).toContain("اترفضت");
    expect(f[0].fact).toContain("المبلغ ماوصلش");
  });
  it("a stuck analysis → refund action; a failed one → the playbook, not generic", () => {
    expect(diagnose({ ...base, jobs: [{ status: "running", error: null, created_at: ago(20) }] })[0].action).toBe("refund_stuck");
    const f = diagnose({ ...base, jobs: [{ status: "failed", error: "unreadable: blurry", created_at: ago(30) }] });
    expect(f[0].fact).toContain("الملف ماتقريش");
  });
  it("quota used up → the cheapest plan; active plan → until when", () => {
    expect(diagnose({ ...base, remaining: 0, jobs: [{ status: "done", error: null, created_at: ago(3000) }] }).some((x) => x.fact.includes("خلصت"))).toBe(true);
    expect(diagnose({ ...base, paidUntil: "2026-12-20T00:00:00Z" })[0].fact).toContain("اشتراكك شغّال");
  });
  it("today's phone errors become precise tips, once each", () => {
    const f = diagnose({ ...base, jobs: [{ status: "done", error: null, created_at: ago(3000) }], problems: [{ code: "upload_failed", created_at: ago(10) }, { code: "upload_failed", created_at: ago(12) }, { code: "js_error", created_at: ago(5) }] });
    expect(f.filter((x) => x.fact.includes("الرفع اتقطع")).length).toBe(1);
  });
  it("nothing in the account → nothing invented", () => {
    expect(diagnose({ ...base, jobs: [{ status: "done", error: null, created_at: ago(3000) }] })).toEqual([]);
  });
});
