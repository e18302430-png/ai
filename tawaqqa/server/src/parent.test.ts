import { describe, expect, it } from "vitest";
import { buildParentReport, familyToken, familyUid, parentToken, parentUid, parentWeeklyText } from "./parent.js";

describe("parent link", () => {
  const uid = "3f2b8c1a-9d4e-4f6a-8b2c-1d2e3f4a5b6c";
  it("round-trips the student id", () => {
    const t = parentToken(uid);
    expect(t).toMatch(/^[A-Za-z0-9_-]{34}$/);
    expect(parentUid(t)).toBe(uid);
  });
  it("the sibling link never opens the report, and the report link is not a sibling link", () => {
    expect(familyUid(familyToken(uid))).toBe(uid);
    expect(parentUid(familyToken(uid))).toBeNull();
    expect(familyUid(parentToken(uid))).toBeNull();
  });
  it("rejects an edited or guessed link", () => {
    const t = parentToken(uid);
    const other = parentToken("00000000-0000-4000-8000-000000000000");
    expect(parentUid(other.slice(0, 22) + t.slice(22))).toBeNull();
    expect(parentUid(t.slice(0, -1) + (t.endsWith("A") ? "B" : "A"))).toBeNull();
    expect(parentUid("short")).toBeNull();
  });
});

describe("parent report", () => {
  const now = new Date("2026-12-11T12:00:00Z");
  const day = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();
  it("counts only this week, keeps the newest analysis per subject, and finds the next exam", () => {
    const r = buildParentReport({
      profile: { full_name: "أحمد محمد علي", paid_until: null },
      analyses: [
        { subject: "أحياء", result: { topics: [{ id: "a", name: "الوراثة", probability: 0.9 }, { id: "b", name: "الإنزيمات", probability: 0.7 }, { id: "c", name: "الخلية", probability: 0.4 }, { id: "d", name: "النبات", probability: 0.2 }] }, mastery: { a: 2, b: 1 }, exam_date: "2026-12-20", created_at: day(3), updated_at: day(1) },
        { subject: "أحياء", result: { topics: [] }, mastery: {}, exam_date: null, created_at: day(20), updated_at: day(20) },
      ],
      focus: [{ minutes: 50, started_at: day(1) }, { minutes: 30, started_at: day(2) }, { minutes: 90, started_at: day(9) }],
      attempts: [{ answers: [1, 2, 3], submitted_at: day(1) }, { answers: [1], submitted_at: day(10) }],
      visits: [{ created_at: day(1) }, { created_at: day(4) }],
      exams: [],
      pending: false,
      now,
    });
    expect(r.name).toBe("أحمد");
    expect(r.paid).toBe(false);
    expect(r.week).toEqual({ minutes: 80, activeDays: 3, questions: 3, mastered: 1 });
    expect(r.subjects).toEqual([{ subject: "أحياء", top: ["الوراثة", "الإنزيمات", "الخلية"], mastered: 1, total: 4 }]);
    expect(r.nextExam).toEqual({ subject: "أحياء", days: 9 });
  });
});

describe("friday parent message", () => {
  const base = { name: "أحمد", paid: false, paidUntil: null, pending: false, week: { minutes: 125, activeDays: 4, questions: 30, mastered: 5 }, subjects: [{ subject: "أحياء", top: [], mastered: 5, total: 12 }], nextExam: { subject: "أحياء", days: 9 }, since: null };
  it("tells the real week and offers the subscription when not paid", () => {
    const t = parentWeeklyText(base, "https://x/p/T");
    expect(t).toContain("2 ساعة و5 دقيقة");
    expect(t).toContain("ذاكر 4 أيام من ٧");
    expect(t).toContain("لسه مش مشترك");
    expect(t).toContain("https://x/p/T");
    expect(parentWeeklyText({ ...base, paid: true }, "u")).toContain("الاشتراك شغال");
    expect(parentWeeklyText({ ...base, week: { minutes: 0, activeDays: 0, questions: 0, mastered: 0 } }, "u")).toContain("مافتحش المذاكرة");
  });
});
