import { describe, expect, it } from "vitest";
import { aiCapacity } from "./aiUsage.js";

describe("⚡ سعة الذكاء الاصطناعي", () => {
  const live = [
    { name: "groq", label: "Groq", resting: true, restSeconds: 300, lastError: "429 busy / quota" },
    { name: "cerebras", label: "Cerebras", resting: true, restSeconds: 900, lastError: "401 bad key" },
    { name: "zai", label: "Z.ai", resting: false, restSeconds: 0, lastError: null },
  ];
  it("adds the free capacity, learns a provider's real cap when it runs out, skips bad keys and cache", () => {
    const c = aiCapacity([
      { day: "2026-12-11", provider: "gemini", ok: 100, fail: 20 },
      { day: "2026-12-11", provider: "groq", ok: 300, fail: 5 },
      { day: "2026-12-11", provider: "cache", ok: 50, fail: 0 },
      { day: "2026-12-10", provider: "gemini", ok: 40, fail: 0 },
    ], live, { today: "2026-12-11", geminiOn: true, students: 40, minutesIntoDay: 720 });
    // gemini 500 + groq (ran out after 300) + zai 1000; cerebras has a bad key → not counted
    expect(c.capacity).toBe(1800);
    expect(c.used).toBe(400);
    expect(c.today.cache).toBe(50);
    expect(c.providers.find((p) => p.name === "groq")).toMatchObject({ out: true, est: 300 });
    expect(c.providers.find((p) => p.name === "cerebras")!.est).toBeNull();
    expect(c.perStudent).toBe(10);
    expect(c.roomFor).toBe(140);
    expect(c.projected).toBe(800);
    expect(c.level).toBe("ok");
    expect(c.days.map((d) => d.day)).toEqual(["2026-12-10", "2026-12-11"]);
  });
  it("warns when today's pace will pass the free capacity", () => {
    const c = aiCapacity([{ day: "2026-12-11", provider: "zai", ok: 600, fail: 0 }], [live[2]], { today: "2026-12-11", geminiOn: false, students: 30, minutesIntoDay: 600 });
    expect(c.level).toBe("bad");
  });
});
