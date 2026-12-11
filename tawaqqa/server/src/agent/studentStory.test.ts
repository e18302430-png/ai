import { describe, expect, it } from "vitest";
import { studentStory } from "./studentStory.js";

const now = Date.parse("2026-12-10T12:00:00Z");
const at = (h: number) => new Date(now - h * 3600_000).toISOString();

describe("studentStory", () => {
  it("an analysis problem is solved only when an analysis finishes afterwards, with how long it took", () => {
    const s = studentStory([
      { kind: "problem", path: "processing", code: "timeout", created_at: at(10) },
      { kind: "problem", path: "processing", code: "timeout", created_at: at(9.5) },
      { kind: "visit", path: "home", code: "", created_at: at(9) },
      { kind: "visit", path: "ready", code: "", created_at: at(7) },
    ], [], [{ kind: "stuck_refund", code: "timeout", action: "تحليل علّق ← اترجّعله الرصيد", ok: true, created_at: at(9.4) }], now);
    expect(s.items).toHaveLength(1);
    expect(s.items[0]).toMatchObject({ state: "solved", count: 2, took_ms: 3 * 3600_000, bot: "تحليل علّق ← اترجّعله الرصيد" });
    expect(s.direction.tone).toBe("ok");
  });

  it("the last thing that happened being a problem means he is stuck there; walls are not problems", () => {
    const s = studentStory([
      { kind: "visit", path: "home", code: "", created_at: at(3) },
      { kind: "problem", path: "ask", code: "quota_exceeded", created_at: at(2.5) },
      { kind: "problem", path: "processing", code: "upstream", created_at: at(2) },
    ], [], [], now);
    expect(s.items).toHaveLength(1);
    expect(s.items[0].state).toBe("open");
    expect(s.direction.tone).toBe("bad");
  });

  it("tickets: solved, expired, and waiting on the team", () => {
    const s = studentStory([], [
      { category: "payment", message: "دفعت ومتفعلش", status: "closed", created_at: at(30), context: { thread: [{ by: "admin", at: at(29) }], resolved: { at: at(28) } } },
      { category: "bug", message: "مش بيفتح", status: "closed", created_at: at(60), context: { expired: { at: at(12), reason: "no_solution" } } },
      { category: "analysis", message: "التحليل ناقص", status: "open", created_at: at(1), context: {} },
    ], [], now);
    expect(s.items.map((i) => i.state)).toEqual(["waiting_you", "solved", "expired"]);
    expect(s.items[1].took_ms).toBe(2 * 3600_000);
    expect(s.totals).toMatchObject({ open: 1, solved: 1, avg_ms: 2 * 3600_000 });
    expect(s.direction.text).toContain("ردك");
  });
});

describe("studentStory: nothing stays «open» that is over", () => {
  it("a problem not seen for 3 days fades; a team message he never answered and a reply he went quiet on are done", () => {
    const s = studentStory(
      [{ kind: "problem", path: "processing", code: "timeout", created_at: at(100) }],
      [
        { id: "a", category: "other", message: "شكرًا لاشتراكك", status: "answered", created_at: at(50), updated_at: at(50), context: { from_team: true, thread: [{ by: "admin", text: "x", at: at(50) }] } },
        { id: "b", category: "bug", message: "مش بيحمّل", status: "answered", created_at: at(40), updated_at: at(30), context: { thread: [{ by: "student", text: "x", at: at(40) }, { by: "admin", text: "y", at: at(30) }] } },
      ] as never,
      [],
      now,
    );
    expect(s.items.every((i) => i.ended)).toBe(true);
    expect(s.totals.open).toBe(0);
    expect(s.direction.tone).not.toBe("bad");
  });
});
