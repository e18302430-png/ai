import { describe, expect, it } from "vitest";
import { KNOW, expectedScore, perDayMinutes, rescuePlan, routeTo, weightOf } from "./route";
import type { RankedTopic } from "./types";

const topic = (id: string, p: number, marks = 0.5): RankedTopic => ({
  id, name: id, chapter: "", probability: p, tier: "likely", score: p,
  signals: { frequency: 0, marks_share: marks, recency: 0, emphasis: 0, coverage: 0, gap_bonus: 0 },
  times_asked: 0, exams_seen: 0, last_asked: null, emphasis_evidence: [], key_points: [], why: "", likely_question_forms: [],
});
const topics = [topic("a", 0.9, 1), topic("b", 0.7, 0.6), topic("c", 0.4, 0.2), topic("d", 0.1, 0)];

describe("route to success", () => {
  it("weights a topic by its chance of appearing and its usual marks", () => {
    expect(weightOf(topic("x", 0.9, 1))).toBeCloseTo(0.9);
    expect(weightOf(topic("x", 0.9, 0))).toBeCloseTo(0.36);
    expect(weightOf(topic("x", 0.5, 1))).toBeLessThan(weightOf(topic("y", 0.9, 1)));
  });

  it("estimates today's score from self-ratings, between the weak and strong bounds", () => {
    expect(expectedScore(topics, {})).toBeCloseTo(KNOW[0]);
    expect(expectedScore(topics, { a: 2, b: 2, c: 2, d: 2 })).toBeCloseTo(KNOW[2]);
    const mixed = expectedScore(topics, { a: 2 });
    expect(mixed).toBeGreaterThan(KNOW[0]);
    expect(mixed).toBeLessThan(KNOW[2]);
  });

  it("starts with the topic that adds most marks per minute and stops once the target is reached", () => {
    const r = routeTo(topics, {}, 0.6);
    expect(r.steps[0].topic.id).toBe("a");
    expect(r.reachable).toBe(true);
    expect(r.steps.at(-1)!.after).toBeGreaterThanOrEqual(0.6);
    expect(r.steps.length).toBeLessThan(topics.length);
    // every step raises the estimate, and minutes add up
    r.steps.reduce((prev, s) => (expect(s.after).toBeGreaterThan(prev), s.after), r.now);
    expect(r.minutes).toBe(r.steps.reduce((m, s) => m + s.minutes, 0));
  });

  it("returns no steps when the target is already met, and says when it cannot be met", () => {
    expect(routeTo(topics, { a: 2, b: 2, c: 2, d: 2 }, 0.8).steps).toHaveLength(0);
    const r = routeTo(topics, {}, 0.99);
    expect(r.reachable).toBe(false);
    expect(r.steps).toHaveLength(topics.length);
  });

  it("builds an emergency plan that fits the hours, takes breaks and ends with the one-page sheet", () => {
    const p = rescuePlan(topics, {}, 2);
    const last = p.blocks.at(-1)!;
    expect(last.kind).toBe("sheet");
    expect(last.start + last.minutes).toBeLessThanOrEqual(120);
    expect(p.blocks.find((b) => b.kind === "topic")!.topic!.id).toBe("a");
    expect(p.after).toBeGreaterThan(p.now);
    for (let i = 1; i < p.blocks.length; i++) expect(p.blocks[i].start).toBe(p.blocks[i - 1].start + p.blocks[i - 1].minutes);
  });

  it("leaves the least useful topics out when time is short, and lists them honestly", () => {
    const p = rescuePlan(topics, {}, 0.5);
    expect(p.skipped.length).toBeGreaterThan(0);
    expect(p.skipped.map((t) => t.id)).toContain("d");
  });

  it("spreads minutes over the days left", () => {
    expect(perDayMinutes(300, 10)).toBe(30);
    expect(perDayMinutes(100, 0)).toBe(100);
  });
});
