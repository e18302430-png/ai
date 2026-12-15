import { describe, expect, it } from "vitest";
import { buildInsights } from "./insights.js";

const now = new Date("2026-12-05T12:00:00Z");
const at = (minAgo: number) => new Date(now.getTime() - minAgo * 60_000).toISOString();

describe("📈 الزيارات ومشاكل الطلاب", () => {
  it("counts visits, unique visitors, the funnel and explains problems", () => {
    const ins = buildInsights({
      events: [
        { kind: "visit", visitor: "aaaa", user_id: null, path: "landing", code: "", detail: null, device: "mobile", created_at: at(2) },
        { kind: "visit", visitor: "aaaa", user_id: null, path: "landing", code: "", detail: null, device: "mobile", created_at: at(60) },
        { kind: "visit", visitor: "bbbb", user_id: "u1", path: "home", code: "", detail: null, device: "desktop", created_at: at(30) },
        { kind: "visit", visitor: "cccc", user_id: null, path: "landing", code: "", detail: null, device: "mobile", created_at: at(60 * 24 * 3) },
        { kind: "problem", visitor: "bbbb", user_id: "u1", path: "home", code: "js_error", detail: { message: "x is undefined" }, device: "desktop", created_at: at(10) },
        { kind: "problem", visitor: "aaaa", user_id: null, path: "landing", code: "network", detail: null, device: "mobile", created_at: at(5) },
      ],
      jobs: [{ user_id: "u2", status: "failed", error: "timeout", created_at: at(100) }, { user_id: "u3", status: "done", error: null, created_at: at(100) }],
      signups: [{ created_at: at(30) }],
      analyses: [{ user_id: "u1", created_at: at(20) }],
      tickets: [{ category: "bug", status: "open" }, { category: "bug", status: "open" }],
      days: 7, now, ready: true,
    });
    expect(ins.today).toEqual({ visitors: 2, signedIn: 1, now: 1 });
    expect(ins.range).toEqual({ opened: 0, visitors: 3, signedIn: 1, signups: 1, analysed: 1, visits: 4 });
    expect(ins.days).toHaveLength(7);
    expect(ins.days.at(-1)!.visits).toBe(3);
    expect(ins.problems.map((p) => p.code)).toEqual(["js_error", "timeout", "network"]);
    expect(ins.problems[0].sample).toBe("x is undefined");
    expect(ins.tickets).toEqual([{ category: "bug", open: 2 }]);
    expect(ins.pages[0]).toEqual({ name: "landing", n: 3 });
  });
  it("⏱️ first value (Ch.19): minutes from sign-up to the first analysis + the first-question answers", () => {
    const v = (who: string, path: string, min: number) => ({ kind: "visit", visitor: who, user_id: who, path, code: "", detail: null, device: "mobile", created_at: at(min) });
    const ins = buildInsights({
      events: [v("n1", "first_ask_shown", 100), v("n1", "first_ask_exam_close", 99), v("n2", "first_ask_shown", 90), v("n2", "first_ask_have_file", 89), v("n2", "first_ask_go_have_file", 88)],
      jobs: [], tickets: [],
      signups: [{ id: "n1", created_at: at(100) }, { id: "n2", created_at: at(90) }, { id: "n3", created_at: at(80) }],
      analyses: [{ user_id: "n1", created_at: at(95) }, { user_id: "n2", created_at: at(60) }, { user_id: "n2", created_at: at(10) }],
      days: 7, now, ready: true,
    } as never);
    expect(ins.firstValue).toMatchObject({ newcomers: 3, reached: 2, medianMin: 30, within10: 1, asked: 2 });
    expect(ins.firstValue!.choices.map((c) => c.id).sort()).toEqual(["exam_close", "have_file"]);
  });
  it("🚪 why they leave: the funnel after the analysis and the students' own reasons (latest per student)", () => {
    const v = (who: string, path: string, min: number) => ({ kind: "visit", visitor: who, user_id: who, path, code: "", detail: null, device: "mobile", created_at: at(min) });
    const x = (who: string, code: string, min: number, note?: string) => ({ kind: "exit", visitor: who, user_id: who, path: "checkout", code, detail: note ? { note } : null, device: "mobile", created_at: at(min) });
    const ins = buildInsights({
      events: [
        v("u1", "home", 60 * 30), v("u1", "home", 10), v("u1", "checkout", 9), v("u2", "checkout", 50), v("u3", "home", 5), v("u3", "checkout", 4),
        x("u1", "later", 200), x("u1", "price", 8), x("u2", "quality", 40, "الملخص كان ناقص"),
        // stored by the live database as a visit to «checkout_exit» (0026 only allows visit/problem)
        { ...x("u3", "price", 3), kind: "visit", path: "checkout_exit" },
      ] as never,
      jobs: [], signups: [], analyses: [], tickets: [],
      payments: [{ user_id: "u3", status: "approved", created_at: at(2) }, { user_id: "u2", status: "pending", created_at: at(1) }],
      days: 7, now, ready: true,
    });
    expect(ins.funnel).toMatchObject({ checkout: 3, requested: 2, paid: 1, returned: 1 });
    expect(ins.exits).toEqual([{ code: "price", ar: expect.stringContaining("غالي"), n: 2 }, { code: "quality", ar: expect.any(String), n: 1 }]);
    expect(ins.exitNotes).toEqual([{ text: "الملخص كان ناقص", at: at(40) }]);
  });
});

describe("login success by device", () => {
  it("counts who opened sign-in and who got in, per device", () => {
    const ev = (visitor: string, device: string, path: string, user_id: string | null = null) => ({ kind: "visit", visitor, user_id, path, code: "", detail: null, device, created_at: "2026-12-10T10:00:00Z" });
    const ins = buildInsights({
      events: [ev("a", "app", "signin_open"), ev("b", "app", "signin_open"), ev("c", "mobile", "signin_open"), ev("c", "mobile", "home", "u1"), ev("a", "app", "landing")],
      jobs: [], signups: [], analyses: [], tickets: [], days: 7, now: new Date("2026-12-10T12:00:00Z"), ready: true,
    });
    expect(ins.logins).toEqual([{ device: "app", opened: 2, done: 0 }, { device: "mobile", opened: 1, done: 1 }]);
  });
});

describe("problems from older code are marked fixed", () => {
  const ev = (visitor: string, message: string, detail: Record<string, unknown> = {}, device = "mobile") => ({ kind: "problem", visitor, user_id: null, path: "/", code: "js_error", detail: { message, ...detail }, device, created_at: "2026-12-10T23:50:00Z" });
  const run = (events: ReturnType<typeof ev>[]) => buildInsights({ events, jobs: [], signups: [], analyses: [], tickets: [], days: 7, now: new Date("2026-12-11T00:00:00Z"), ready: true, live: { build: "c25a97e", bundle: "DbBsxY55" } }).problems;
  it("an error naming an old bundle → 🟢 fixed, with the devices", () => {
    const p = run([ev("a", "IndexSizeError … @ index-BWUeYsNi.js:37"), ev("b", "IndexSizeError … @ index-DheDLMf8.js:43", {}, "app")]);
    expect(p).toHaveLength(1);
    expect(p[0].fixed).toBe(true);
    expect(p[0].tone).toBe("info");
    expect(p[0].fix).toContain("Google Play");
    expect(p[0].devices).toEqual([{ name: "mobile", n: 1 }, { name: "app", n: 1 }]);
  });
  it("the same code on the live build stays red, apart from the old ones", () => {
    const p = run([ev("a", "boom @ index-DbBsxY55.js:1"), ev("b", "old @ index-BWUeYsNi.js:1"), ev("c", "x", { build: "c25a97e" })]);
    expect(p.map((x) => [x.fixed ?? false, x.count])).toEqual([[false, 2], [true, 1]]);
  });
  it("a report with an older build id is fixed", () => {
    expect(run([ev("a", "x", { build: "aaaaaaa" })])[0].fixed).toBe(true);
  });
  it("in-app escape: one visitor id across Instagram and Chrome counts as signed in; escape steps stay out of «pages»", () => {
    const v = (visitor: string, path: string, user_id: string | null = null) => ({ kind: "visit", visitor, user_id, path, code: "", detail: null, device: "inapp_instagram", created_at: at(5) });
    const ins = buildInsights({
      events: [v("ig1", "inapp_banner"), v("ig1", "inapp_escape"), v("ig1", "inapp_arrived"), v("ig1", "home", "u1"), v("ig2", "inapp_banner"), v("ig2", "landing")] as never,
      jobs: [], signups: [], analyses: [], tickets: [], days: 7, now, ready: true,
    });
    expect(ins.escape).toEqual({ banner: 2, tapped: 1, arrived: 1, movie: 0, signedIn: 1 });
    expect(ins.pages.map((p) => p.name).sort()).toEqual(["home", "landing"]);
  });
});

import { problemLife } from "./insights.js";
describe("problemLife", () => {
  const H = 3_600_000;
  const now = 1_000 * H;
  it("active while it keeps happening, solved after 48 quiet hours or when fixed in live code", () => {
    expect(problemLife([now - 2 * H, now - H], now, false).state).toBe("active");
    expect(problemLife([now - 60 * H, now - 50 * H], now, false)).toMatchObject({ state: "solved", solvedAt: now - 50 * H });
    expect(problemLife([now - H], now, true).state).toBe("solved");
  });
  it("«رجعت» when it was quiet a day and came back; the wave starts at the return", () => {
    const r = problemLife([now - 40 * H, now - 3 * H, now - H], now, false);
    expect(r).toMatchObject({ state: "back", since: now - 3 * H, first: now - 40 * H });
  });
});

describe("📈 funnel & pulse — numbers that add up", () => {
  const now = new Date("2026-12-05T12:00:00Z");
  const at = (minAgo: number) => new Date(now.getTime() - minAgo * 60_000).toISOString();
  const v = (who: string, uid: string | null, path: string, min: number) => ({ kind: "visit", visitor: who, user_id: uid, path, code: "", detail: null, device: "mobile", created_at: at(min) });
  it("cohort: an old student paying today never pushes a step above 100% of the one before", () => {
    const ins = buildInsights({
      events: [v("a", null, "landing", 300), v("b", "new1", "home", 200), v("b", "new1", "checkout", 100), v("c", "old1", "checkout", 90)],
      jobs: [], tickets: [],
      signups: [{ id: "new1", created_at: at(250) }],
      analyses: [{ user_id: "new1", created_at: at(150) }, { user_id: "old1", created_at: at(140) }, { user_id: "old2", created_at: at(130) }],
      payments: [
        { user_id: "old1", status: "approved", created_at: at(80), method: "vodafone_cash" },
        { user_id: "new1", status: "pending", created_at: at(70), method: "paymob" }, // left the Paymob page: not «sent»
      ],
      days: 7, now, ready: true, cohort: true,
    });
    expect(ins.funnel).toMatchObject({ signups: 1, analysed: 1, checkout: 1, requested: 0, paid: 0 });
    const steps = [ins.funnel.signups, ins.funnel.analysed, ins.funnel.checkout!, ins.funnel.requested!, ins.funnel.paid!];
    steps.slice(1).forEach((n, i) => expect(n).toBeLessThanOrEqual(steps[i]));
  });
  it("no visits recorded yet: sign-ups still count (the funnel starts at the window, not at «now»)", () => {
    const ins = buildInsights({ events: [], jobs: [], tickets: [], signups: [{ id: "u1", created_at: at(60) }], analyses: [], days: 7, now, ready: false, cohort: true });
    expect(ins.funnel.signups).toBe(1);
    expect(ins.funnel.visitors).toBe(0);
  });
  it("today's pulse: distinct visitors without the admin, real problems only", async () => {
    const { todayPulse } = await import("./insights.js");
    const p = todayPulse(
      [
        { kind: "visit", visitor: "a", user_id: null, path: "landing", code: "" },
        { kind: "visit", visitor: "a", user_id: null, path: "home", code: "" },
        { kind: "visit", visitor: "b", user_id: "s1", path: "home", code: "" },
        { kind: "visit", visitor: "adm", user_id: "admin1", path: "admin", code: "" },
        { kind: "visit", visitor: "x", user_id: null, path: "try_served", code: "" },
        { kind: "problem", visitor: "b", user_id: "s1", path: "home", code: "js_error" },
        { kind: "problem", visitor: "a", user_id: null, path: "home", code: "network" }, // the student's own wifi
        { kind: "problem", visitor: "b", user_id: "s1", path: "home", code: "quota_exceeded" }, // a wall, not a bug
      ],
      [{ user_id: "s2", error: "upstream: 503" }, { user_id: "s3", error: "cancelled" }],
      new Set(["admin1"]),
    );
    expect(p.visitors).toBe(2);
    expect(p.problems).toMatchObject({ kinds: 2, students: 2 });
  });
});

describe("Ch.35 featureFunnel", () => {
  it("counts unique visitors per step, a start/done implies open, busiest first", async () => {
    const { featureFunnel } = await import("./insights.js");
    const v = (visitor: string, path: string) => ({ visitor, path });
    const f = featureFunnel([
      v("a", "f_session_open"), v("a", "f_session_start"), v("a", "f_session_done"), v("a", "f_session_open"),
      v("b", "f_session_open"), v("c", "f_session_start"),
      v("a", "f_qbank_open"), v("x", "home"), v("y", "f_bad_step"),
    ]);
    expect(f).toEqual([{ id: "session", open: 3, start: 2, done: 1 }, { id: "qbank", open: 1, start: 0, done: 0 }]);
  });

  it("«👥 النشطين»: people per day, who came back, and regulars (3+ days this week)", () => {
    const v = (user_id: string, minAgo: number) => ({ kind: "visit", visitor: `v-${user_id}-${minAgo}`, user_id, path: "home", code: "", detail: null, device: "mobile", created_at: at(minAgo) });
    const D = 60 * 24;
    const ins = buildInsights({
      events: [v("old", 5), v("old", 50), v("old", D + 5), v("old", 2 * D + 5), v("new", 10), v("once", 3 * D + 5)],
      jobs: [], signups: [{ id: "new", created_at: at(20) }], analyses: [], tickets: [], days: 7, now, ready: true,
    } as never);
    expect(ins.active).toEqual({ today: 2, returning: 1, week: 3, regulars: 1 });
    expect(ins.days.at(-1)!.active).toBe(2);
  });
});
