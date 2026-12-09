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
});
