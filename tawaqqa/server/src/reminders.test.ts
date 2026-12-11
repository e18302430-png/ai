import { describe, expect, it } from "vitest";
import { cairo, computeDue, fromCairo, nextOccurrence, startEmail, startKey, startTargets, type ProfileRow } from "./reminders.js";

const p: ProfileRow = { id: "u1", email: "s@x.com", full_name: "منى أحمد", lang: "ar", email_lectures: true, email_exams: true, email_daily: true, email_weekly: true };
const base = { profiles: [p], lectures: [], exams: [], focus: [], doneLast7: {}, sent: new Set<string>(), appUrl: "https://app.test" };

describe("reminders", () => {
  it("converts Cairo wall clock to UTC", () => {
    const d = fromCairo("2026-12-01", "09:00"); // winter, UTC+2
    expect(d.toISOString()).toBe("2026-12-01T07:00:00.000Z");
    expect(cairo(d)).toMatchObject({ date: "2026-12-01", hour: 9, minute: 0 });
  });

  it("finds the next weekly lecture", () => {
    const now = fromCairo("2026-12-01", "10:00"); // Tuesday
    const next = nextOccurrence({ weekday: 3, start_time: "11:00" }, now); // Wednesday
    expect(cairo(next)).toMatchObject({ date: "2026-12-02", hour: 11 });
  });

  it("sends a lecture reminder inside the window, once", () => {
    const lectures = [{ id: "l1", user_id: "u1", subject: "Anatomy", weekday: 2, start_time: "12:00", place: "مدرج 3", remind_min: 60 }];
    const now = fromCairo("2026-12-01", "11:10"); // Tuesday 11:10, lecture at 12:00
    const due = computeDue({ ...base, now, lectures });
    expect(due.map((d) => d.key)).toEqual(["lecture:l1:2026-12-01"]);
    expect(due[0].html).toContain("Anatomy");
    expect(due[0].subject).toContain("Anatomy");
    expect(computeDue({ ...base, now, lectures, sent: new Set(["lecture:l1:2026-12-01"]) })).toHaveLength(0);
    expect(computeDue({ ...base, now: fromCairo("2026-12-01", "10:30"), lectures })).toHaveLength(0); // too early
  });

  it("exam countdown stages and daily plan", () => {
    const exams = [{ id: "e1", user_id: "u1", subject: "Physics", exam_at: fromCairo("2026-12-04", "09:00").toISOString(), place: null }];
    const d1 = computeDue({ ...base, now: fromCairo("2026-12-03", "09:10"), exams });
    expect(d1.map((d) => d.key)).toContain("exam:e1:d1");
    // The single 07:10 cron catches the night-before AND the exam-morning reminders.
    expect(computeDue({ ...base, now: fromCairo("2026-12-03", "07:10"), exams }).map((d) => d.key)).toContain("exam:e1:d1");
    expect(computeDue({ ...base, now: fromCairo("2026-12-04", "07:10"), exams }).map((d) => d.key)).toContain("exam:e1:h3");
    expect(computeDue({ ...base, now: fromCairo("2026-12-04", "08:30"), exams }).map((d) => d.key)).not.toContain("exam:e1:h3");
    const morning = computeDue({ ...base, now: fromCairo("2026-12-02", "07:05"), exams, focus: [{ user_id: "u1", subject: "Physics", topic: "Induction", probability: 0.9 }] });
    expect(morning.map((d) => d.key)).toContain("daily:u1:2026-12-02");
    expect(morning.find((d) => d.kind === "daily")!.html).toContain("Induction");
  });

  it("respects email preferences and escapes HTML", () => {
    const lectures = [{ id: "l2", user_id: "u1", subject: "<script>x</script>", weekday: 2, start_time: "12:00", place: null, remind_min: 30 }];
    const now = fromCairo("2026-12-01", "11:40");
    expect(computeDue({ ...base, now, lectures })[0].html).not.toContain("<script>");
    expect(computeDue({ ...base, now, lectures, profiles: [{ ...p, email_lectures: false }] })).toHaveLength(0);
  });
});

import { htmlToText, unsubscribeToken, verifyUnsubscribe, welcomeEmail } from "./reminders.js";
describe("deliverability", () => {
  it("unsubscribe tokens are per user and verifiable", () => {
    const t = unsubscribeToken("11111111-1111-4111-8111-111111111111");
    expect(verifyUnsubscribe("11111111-1111-4111-8111-111111111111", t)).toBe(true);
    expect(verifyUnsubscribe("22222222-2222-4222-8222-222222222222", t)).toBe(false);
    expect(verifyUnsubscribe("11111111-1111-4111-8111-111111111111", "x")).toBe(false);
  });
  it("plain-text alternative keeps links and list items", () => {
    const text = htmlToText('<p>أهلًا</p><ul><li>واحد</li></ul><a href="https://x.test">افتح</a>');
    expect(text).toContain("• واحد");
    expect(text).toContain("افتح: https://x.test");
    expect(text).not.toContain("<");
  });
  it("welcome email has an unsubscribe footer", () => {
    const m = welcomeEmail({ id: "11111111-1111-4111-8111-111111111111", email: "a@b.c", full_name: "منى", lang: "ar", email_lectures: true, email_exams: true, email_daily: true, email_weekly: true }, "https://app.test");
    expect(m.html).toContain("/api/unsubscribe?u=11111111-1111-4111-8111-111111111111");
    expect(m.subject).toContain("توقّع");
  });
});

import { announcementEmail, noticeEmail } from "./reminders";
describe("account notice & announcement emails", () => {
  const p = { id: "00000000-0000-0000-0000-000000000001", email: "a@b.co", full_name: "منى أحمد", lang: "ar" as const, email_lectures: true, email_exams: true, email_daily: true, email_weekly: true };
  it("activation email names the end date", () => {
    const m = noticeEmail(p, "activated", "https://x.test", { until: "2027-01-31T00:00:00Z" });
    expect(m.subject).toContain("اتفعّل");
    expect(m.html).toContain("منى");
    expect(m.html).toMatch(/2027|٢٠٢٧/);
  });
  it("announcement escapes admin text and keeps paragraphs", () => {
    const m = announcementEmail(p, "جديد", "سطر <b>1</b>\n\nفقرة 2", "https://x.test");
    expect(m.html).toContain("&lt;b&gt;1&lt;/b&gt;");
    expect(m.html.match(/<p>/g)!.length).toBeGreaterThanOrEqual(3);
  });
});

describe("activation nudge (signed up, never uploaded)", () => {
  const now = new Date("2026-12-09T05:10:00Z");
  const base = { email: "a@b.c", full_name: "منى علي", lang: "ar" as const, email_lectures: true, email_exams: true, email_daily: true, email_weekly: true, role: "student" };
  const ago = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString();
  it("picks yesterday's signups that never started, once", () => {
    const ps = [
      { ...base, id: "fresh", created_at: ago(2) }, // too soon
      { ...base, id: "y", created_at: ago(20) }, // ✅
      { ...base, id: "old", created_at: ago(24 * 9) }, // too late
      { ...base, id: "did", created_at: ago(30) }, // already analysed
      { ...base, id: "nudged", created_at: ago(40) }, // already sent
      { ...base, id: "adm", created_at: ago(30), role: "admin" },
      { ...base, id: "off", created_at: ago(30), email_daily: false },
    ];
    const got = startTargets(ps, new Set(["did"]), new Set([startKey("nudged")]), now).map((p) => p.id);
    expect(got).toEqual(["y"]);
  });
  it("the email names the student, says one photo is enough and links to upload", () => {
    const m = startEmail({ ...base, id: "y" }, "https://x.test");
    expect(m.subject).toContain("صورة واحدة");
    expect(m.html).toContain("منى");
    expect(m.html).toContain("https://x.test/?start=upload");
    expect(m.html).not.toMatch(/مضمون|مسرّب/);
  });
});
