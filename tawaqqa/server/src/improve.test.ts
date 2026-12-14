import { describe, expect, it } from "vitest";
import { weeklyPicks, weeklyText } from "./agent/improve.js";

const prob = (o: object) => ({ code: "x", ar: "مشكلة", fix: "صلّحها", tone: "bad", count: 1, students: 1, last: "", sample: "", ...o });
describe("Ch.39 weekly improvement loop", () => {
  it("picks the worst problem, the biggest in-feature drop, then exits/suggestions — max 3", () => {
    const p = weeklyPicks({
      problems: [prob({ ar: "تحليل وقف", students: 4, count: 9 }), prob({ ar: "نت فصل", tone: "info", students: 20 }), prob({ ar: "اتصلحت", students: 30, fixed: true })],
      features: [{ id: "session", open: 20, start: 18, done: 4 }, { id: "qbank", open: 10, start: 3, done: 3 }, { id: "scan", open: 2, start: 0, done: 0 }],
      exits: [{ code: "price", ar: "💸 غالي", n: 5 }],
      suggestions: [{ title: "وضع ليلي", votes: 9, status: "new" }],
    });
    expect(p.map((x) => x.kind)).toEqual(["problem", "feature", "exit"]);
    expect(p[0].text).toContain("تحليل وقف");
    // Lowest rate wins: the session's 4/18 finished (22%) is worse than the qbank's 3/10 started (30%).
    expect(p[1].text).toContain("جلسة ١٠ دقايق");
    expect(p[1].metric).toBe("4 من 18 كمّلوا (22%)");
    expect(weeklyText(p, "https://x.test/")).toContain("https://x.test/admin");
  });
  it("quiet week → a short «nothing big» note", () => {
    expect(weeklyPicks({ problems: [], features: [], exits: [], suggestions: [] })).toEqual([]);
    expect(weeklyText([])).toContain("مفيش حاجة كبيرة");
  });
});
