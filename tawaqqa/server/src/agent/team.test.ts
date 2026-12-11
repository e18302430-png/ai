import { describe, expect, it } from "vitest";
import { followMessage, nextFollowUp, nextSale, recommendPlan, saleMessage, teamStats, workingHours, WHY_BUTTON, type FollowStudent, type SaleStudent } from "./team.js";

const H = 3_600_000;
const D = 24 * H;
const now = new Date("2026-12-10T12:00:00Z"); // 14:00 Cairo
const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();

const fresh = (o: Partial<FollowStudent> = {}): FollowStudent => ({ id: "u1", name: "يوسف أحمد", createdAt: ago(3 * H), lastSeen: ago(3 * H), paidUntil: null, analyses: [], failedAt: null, touches: [], ...o });
const buyer = (o: Partial<SaleStudent> = {}): SaleStudent => ({ id: "u1", name: "منة", lastSeen: ago(5 * H), paidUntil: null, hadApproved: false, lastCheckout: ago(2 * H), payments: [], touches: [], ...o });

describe("🧲 موظف المتابعة", () => {
  it("walks a signup with no analysis through 4 spaced steps, then stops", () => {
    expect(nextFollowUp(fresh({ createdAt: ago(1 * H) }), now)).toBeNull(); // too early
    expect(nextFollowUp(fresh(), now)).toEqual({ stage: "start", step: 1 });
    const t1 = [{ kind: "follow_up" as const, code: "start:1", at: ago(21 * H) }];
    expect(nextFollowUp(fresh({ createdAt: ago(10 * H), touches: t1 }), now)).toBeNull(); // step 2 waits for day 1
    expect(nextFollowUp(fresh({ createdAt: ago(25 * H), touches: t1 }), now)).toEqual({ stage: "start", step: 2 });
    const t4 = ["start:1", "start:2", "start:3", "start:4"].map((code, i) => ({ kind: "follow_up" as const, code, at: ago((10 - i) * D) }));
    expect(nextFollowUp(fresh({ createdAt: ago(12 * D), touches: t4 }), now)).toBeNull();
  });

  it("never twice in 20 hours (any employee) and never while the student is on the platform", () => {
    expect(nextFollowUp(fresh({ touches: [{ kind: "sales", code: "abandon:1", at: ago(5 * H) }] }), now)).toBeNull();
    expect(nextFollowUp(fresh({ lastSeen: ago(10 * 60_000) }), now)).toBeNull();
  });

  it("brings back a student who analysed and disappeared — with their own subject and top topic", () => {
    const s = fresh({ createdAt: ago(10 * D), lastSeen: ago(4 * D), analyses: [{ at: ago(5 * D), subject: "فسيولوجي", top: "الدورة الدموية" }] });
    const p = nextFollowUp(s, now);
    expect(p).toEqual({ stage: "return", step: 1 });
    const m = followMessage(s, p!, { appUrl: "https://x.app", week: 40 });
    expect(m.text).toContain("فسيولوجي");
    expect(m.text).toContain("الدورة الدموية");
    expect(nextFollowUp({ ...s, paidUntil: new Date(now.getTime() + D).toISOString() }, now)).toBeNull(); // subscribers excluded
  });

  it("step 3 asks «إيه اللي وقفك؟» with one-tap answers; real numbers only when meaningful", () => {
    const s = fresh();
    const m3 = followMessage(s, { stage: "start", step: 3 }, { appUrl: "https://x.app", week: 2 });
    expect(m3.buttons?.length).toBe(4);
    for (const b of m3.buttons!) expect(WHY_BUTTON.test(b.id) && b.id.length <= 64).toBe(true);
    expect(followMessage(s, { stage: "start", step: 2 }, { appUrl: "https://x.app", week: 2 }).text).not.toContain("📊");
    expect(followMessage(s, { stage: "start", step: 2 }, { appUrl: "https://x.app", week: 37 }).text).toContain("37 تحليل");
    expect(followMessage(fresh({ failedAt: ago(H) }), { stage: "start", step: 1 }, { appUrl: "https://x.app", week: 0 }).title).toContain("ماكملش");
  });
});

describe("💳 موظف الاشتراكات", () => {
  it("abandoned checkout: 1 h → +1 day → +2 days, then stops", () => {
    expect(nextSale(buyer({ lastCheckout: ago(30 * 60_000) }), now)).toBeNull();
    expect(nextSale(buyer(), now)).toEqual({ stage: "abandon", step: 1 });
    const t1 = [{ kind: "sales" as const, code: "abandon:1", at: ago(25 * H) }];
    expect(nextSale(buyer({ lastCheckout: ago(27 * H), touches: t1 }), now)).toEqual({ stage: "abandon", step: 2 });
    const t3 = ["abandon:1", "abandon:2", "abandon:3"].map((code, i) => ({ kind: "sales" as const, code, at: ago((6 - i * 2) * D) }));
    expect(nextSale(buyer({ lastCheckout: ago(6.5 * D), touches: t3 }), now)).toBeNull();
  });

  it("leaves alone anyone who paid, has a transfer under review, or sent one after the visit", () => {
    expect(nextSale(buyer({ paidUntil: new Date(now.getTime() + D).toISOString() }), now)).toBeNull();
    expect(nextSale(buyer({ payments: [{ status: "pending", at: ago(H), note: null }] }), now)).toBeNull();
    expect(nextSale(buyer({ payments: [{ status: "approved", at: ago(H), note: null }] }), now)).toBeNull();
  });

  it("a rejected transfer gets one calm explanation with the admin's reason", () => {
    const s = buyer({ lastCheckout: null, payments: [{ status: "rejected", at: ago(3 * H), note: "الرقم مش مطابق" }] });
    const p = nextSale(s, now);
    expect(p).toEqual({ stage: "rejected", step: 1 });
    expect(saleMessage(s, p!, { appUrl: "https://x.app", vodafone: "010", instapay: "" }).text).toContain("الرقم مش مطابق");
    expect(nextSale({ ...s, touches: [{ kind: "sales", code: "rejected", at: ago(2 * H) }] }, new Date(now.getTime() + D))).toBeNull();
  });

  it("recommends the plan that fits the exam date, with a one-tap code for that exact amount", () => {
    expect(recommendPlan(2)).toBe("exam_pass");
    expect(recommendPlan(7)).toBe("monthly");
    expect(recommendPlan(null)).toBe("all");
    const m = saleMessage(buyer(), { stage: "abandon", step: 2 }, { appUrl: "https://x.app", vodafone: "01012345678", instapay: "", exam: { subject: "تشريح", days: 2 } });
    expect(m.text).toContain("تشريح");
    expect(m.text).toMatch(/\*9\*7\*01012345678\*20#/);
    expect(m.cta?.url).toContain("plan=exam_pass");
  });

  it("hit the free limit while studying → one offer per wall, an hour later, with the plan that fits", () => {
    const wall = { at: ago(3 * H), what: "tutor" as const };
    const s = buyer({ lastCheckout: null, lastPaywall: wall });
    expect(nextSale(s, now)).toEqual({ stage: "paywall", step: 1 });
    expect(nextSale(buyer({ lastCheckout: null, lastPaywall: { ...wall, at: ago(20 * 60_000) } }), now)).toBeNull(); // too soon
    expect(nextSale(buyer({ lastCheckout: null, lastPaywall: wall, touches: [{ kind: "sales", code: "paywall:1", at: ago(30 * H) }] }), now)).toBeNull(); // 20 h rule + already offered
    expect(nextSale(buyer({ lastCheckout: null, lastPaywall: wall, payments: [{ status: "approved", at: ago(H), note: null }] }), now)).toBeNull();
    const m = saleMessage(s, { stage: "paywall", step: 1 }, { appUrl: "https://x.app", vodafone: "01012345678", instapay: "", exam: { subject: "فيزياء", days: 2 } });
    expect(m.text).toContain("أسئلة المدرّس المجانية");
    expect(m.text).toContain("فيزياء");
    expect(m.cta?.url).toContain("plan=exam_pass");
  });
  it("win-back once after a real plan ended", () => {
    const s = buyer({ lastCheckout: null, hadApproved: true, paidUntil: ago(2 * D), payments: [{ status: "approved", at: ago(10 * D), note: null }] });
    expect(nextSale(s, now)).toEqual({ stage: "winback", step: 1 });
    expect(nextSale({ ...s, touches: [{ kind: "sales", code: "winback", at: ago(D) }] }, now)).toBeNull();
  });
});

describe("👥 team report and manners", () => {
  it("counts who each employee reached, who moved within 3 days, and the reasons students tapped", () => {
    const s = teamStats({
      touches: [
        { kind: "follow_up", code: "start:1", user_id: "a", at: ago(4 * D) },
        { kind: "follow_up", code: "start:2", user_id: "a", at: ago(3 * D) },
        { kind: "follow_up", code: "start:1", user_id: "b", at: ago(4 * D) },
        { kind: "follow_up", code: "why:files", user_id: "b", at: ago(3 * D) },
        { kind: "sales", code: "abandon:1", user_id: "c", at: ago(2 * D) },
      ],
      analyses: [{ user_id: "a", at: ago(3.5 * D) }],
      seen: new Map([["b", ago(5 * D)]]),
      payments: [{ user_id: "c", at: ago(D) }],
    });
    expect(s.follow_up).toEqual({ reached: 2, moved: 1, why: { files: 1 } });
    expect(s.sales).toEqual({ reached: 1, moved: 1, why: {} });
  });

  it("works only 10:00–22:00 Cairo", () => {
    expect(workingHours(new Date("2026-12-10T06:00:00Z"))).toBe(false); // 08:00
    expect(workingHours(new Date("2026-12-10T12:00:00Z"))).toBe(true);
    expect(workingHours(new Date("2026-12-10T20:30:00Z"))).toBe(false); // 22:30
  });
});
