import { describe, expect, it } from "vitest";
import { buildPlan, daysUntil, toISODate } from "./plan";
import type { RankedTopic } from "./types";

const topic = (id: string, p: number): RankedTopic => ({
  id, name: id, chapter: "", probability: p, tier: "likely", score: p,
  signals: { frequency: 0, marks_share: 0, recency: 0, emphasis: 0, coverage: 0, gap_bonus: 0 },
  times_asked: 0, exams_seen: 0, last_asked: null, emphasis_evidence: [], key_points: [], why: "", likely_question_forms: [],
});
const today = new Date(2026, 10, 1);
const topics = [topic("a", 0.9), topic("b", 0.6), topic("c", 0.2), topic("d", 0.4)];
const inDays = (n: number) => toISODate(new Date(2026, 10, 1 + n));

describe("study plan", () => {
  it("counts days until the exam", () => {
    expect(daysUntil(inDays(10), today)).toBe(10);
  });

  it("schedules every topic, reserves the last day for the mock exam", () => {
    const plan = buildPlan(topics, {}, inDays(10), today);
    expect(plan).toHaveLength(10);
    const learned = plan.flatMap((d) => d.tasks).filter((t) => t.kind === "learn").map((t) => t.topicId);
    expect(new Set(learned)).toEqual(new Set(["a", "b", "c", "d"]));
    expect(plan.at(-1)!.tasks.map((t) => t.kind)).toEqual(["mock", "summary"]);
  });

  it("studies the most likely topic first and reviews after learning", () => {
    const plan = buildPlan(topics, {}, inDays(14), today);
    expect(plan[0].tasks[0].topicId).toBe("a");
    const dayOf = (id: string) => plan.findIndex((d) => d.tasks.some((t) => t.id === id));
    expect(dayOf("review:a:0")).toBeGreaterThan(dayOf("learn:a"));
  });

  it("strong mastery lowers priority and time", () => {
    const weak = buildPlan(topics, {}, inDays(14), today).flatMap((d) => d.tasks).find((t) => t.id === "learn:a")!;
    const strong = buildPlan(topics, { a: 2 }, inDays(14), today).flatMap((d) => d.tasks).find((t) => t.id === "learn:a")!;
    expect(strong.minutes).toBeLessThan(weak.minutes);
  });

  it("crunch mode when the exam is tomorrow still covers all topics", () => {
    const plan = buildPlan(topics, {}, inDays(1), today);
    expect(plan.flatMap((d) => d.tasks).filter((t) => t.kind === "review")).toHaveLength(4);
  });
});

describe("plan continues from real progress", () => {
  it("brings a review due after a past learn session to today", () => {
    const today = new Date(2026, 11, 10);
    const t = [{ id: "a", name: "A", probability: 0.9 }] as never;
    const done = { "learn:a": "2026-12-07" };
    const plan = buildPlan(t, {}, "2026-12-24", today, done);
    const all = plan.flatMap((d) => d.tasks.map((x) => [d.date, x.id]));
    expect(all.find(([, id]) => id === "learn:a")).toBeUndefined();
    expect(plan[0].tasks.map((x) => x.id)).toContain("review:a:0"); // 7th + 2 days is overdue → today
  });
  it("keeps a task ticked today on today's list", () => {
    const today = new Date(2026, 11, 10);
    const t = [{ id: "a", name: "A", probability: 0.9 }] as never;
    const plan = buildPlan(t, {}, "2026-12-24", today, { "learn:a": "2026-12-10" });
    expect(plan[0].tasks.map((x) => x.id)).toContain("learn:a");
  });
});
