import { describe, expect, it } from "vitest";
import { bandOf, MAX_HIGH, predictGrade, predictionBasis, topicChance, topicEvidence } from "./gradePredict";
import { KNOW, expectedScore } from "./route";
import type { QItem, QSet, RankedTopic, SavedAnalysis } from "./types";

const NOW = new Date("2026-12-16T12:00:00Z");
const topic = (id: string, p: number, marks = 0.5): RankedTopic => ({
  id, name: `درس ${id}`, chapter: "", probability: p, tier: "likely", score: p,
  signals: { frequency: 0, marks_share: marks, recency: 0, emphasis: 0, coverage: 0, gap_bonus: 0 },
  times_asked: 0, exams_seen: 0, last_asked: null, emphasis_evidence: [], key_points: [], why: "", likely_question_forms: [],
});
const TOPICS = [topic("a", 0.9, 1), topic("b", 0.7, 0.6), topic("c", 0.4, 0.2), topic("d", 0.2, 0)];

const q = (topic_id: string): QItem => ({ topic_id, type: "mcq", difficulty: "medium", stem: "?", options: ["1", "2", "3", "4"], correct_option: 0, answer: "", explanation: "" });
/** A question-bank set on one topic: `right` right answers, then `wrong` wrong ones. */
const qset = (topicId: string, right: number, wrong: number, created_at = "2026-12-15T10:00:00Z"): QSet => {
  const questions = Array.from({ length: right + wrong }, () => q(topicId));
  const answers: QSet["answers"] = {};
  questions.forEach((_, i) => { answers[i] = i < right ? 0 : 2; });
  return { id: `${topicId}-${right}-${wrong}`, created_at, questions, answers };
};
const item = (over: Partial<SavedAnalysis> = {}, confidence: "low" | "medium" | "high" = "medium"): SavedAnalysis => ({
  result: { topics: TOPICS, confidence } as SavedAnalysis["result"],
  mastery: {}, done: {}, examDate: "", ...over,
});

describe("توقّع درجتك", () => {
  it("with no answers it agrees with the self-rating estimate the rest of the app shows", () => {
    const a = item({ mastery: { a: 2, b: 1 } });
    const g = predictGrade(a, NOW)!;
    expect(g.mid).toBe(Math.round(expectedScore(TOPICS, { a: 2, b: 1 }) * 100));
    expect(g.selfOnly).toBe(g.mid);
    expect(g.answered).toBe(0);
    expect(g.confidence).toBe("low");
    expect(g.low).toBeLessThanOrEqual(g.mid);
    expect(g.high).toBeGreaterThanOrEqual(g.mid);
  });

  it("real answers outweigh the self-rating: a «strong» topic answered badly pulls the mark down", () => {
    const claimed = predictGrade(item({ mastery: { a: 2 } }), NOW)!;
    const tested = predictGrade(item({ mastery: { a: 2 }, extras: { qbank: [qset("a", 1, 7)] } }), NOW)!;
    expect(tested.mid).toBeLessThan(claimed.mid);
    expect(tested.overconfident.map((x) => x.topic.id)).toEqual(["a"]);
    expect(tested.overconfident[0]).toMatchObject({ answered: 8, correct: 1 });
  });

  it("and a weak-rated topic answered well pulls it up", () => {
    const before = predictGrade(item(), NOW)!;
    const after = predictGrade(item({ extras: { qbank: [qset("a", 8, 0)] } }), NOW)!;
    expect(after.mid).toBeGreaterThan(before.mid);
  });

  it("more answers make the range narrower and the confidence higher", () => {
    const few = predictGrade(item({ extras: { qbank: [qset("a", 2, 1)] } }), NOW)!;
    const many = predictGrade(item({ extras: { qbank: [qset("a", 14, 6), qset("b", 10, 5), qset("c", 5, 3)] } }, "high"), NOW)!;
    expect(many.high - many.low).toBeLessThan(few.high - few.low);
    expect(many.confidence).toBe("high");
    expect(many.evidenceShare).toBeGreaterThanOrEqual(60);
  });

  it("an analysis with few past papers gives a wider range than a well-evidenced one", () => {
    const low = predictGrade(item({}, "low"), NOW)!;
    const high = predictGrade(item({}, "high"), NOW)!;
    expect(low.high - low.low).toBeGreaterThan(high.high - high.low);
  });

  it("never promises 100", () => {
    const g = predictGrade(item({ mastery: { a: 2, b: 2, c: 2, d: 2 }, extras: { qbank: [qset("a", 40, 0), qset("b", 40, 0), qset("c", 40, 0), qset("d", 40, 0)] } }), NOW)!;
    expect(g.high).toBeLessThanOrEqual(MAX_HIGH);
    expect(g.mid).toBeLessThan(100);
  });

  it("old answers count for half, so recent progress shows", () => {
    const oldMisses = topicEvidence(item({ extras: { qbank: [qset("a", 0, 6, "2026-11-01T10:00:00Z"), qset("a", 6, 0)] } }), NOW).get("a")!;
    expect(oldMisses).toMatchObject({ answered: 12, correct: 6 });
    expect(oldMisses.n).toBe(9);
    expect(oldMisses.right).toBe(6);
  });

  it("counts the 5-question «مراحل» check, and skips revealed or ungraded questions", () => {
    const set = qset("b", 1, 0);
    set.questions.push({ ...q("b") }, { ...q("b"), correct_option: null });
    set.answers[1] = "shown";
    set.answers[2] = 1;
    const a = item({
      extras: {
        qbank: [set],
        stages: { c: { stage: { explain: "", example: "", visual: {} as never, questions: Array(5).fill({}) as never }, best: 4, last: 3, at: "2026-12-15T10:00:00Z" } },
      },
    });
    const ev = topicEvidence(a, NOW);
    expect(ev.get("b")).toMatchObject({ answered: 1, correct: 1 });
    expect(ev.get("c")).toMatchObject({ answered: 5, correct: 3 });
  });

  it("a topic's chance moves from the self-rating toward the real accuracy", () => {
    expect(topicChance(undefined, undefined).p).toBeCloseTo(KNOW[0]);
    const strongButWrong = topicChance(2, { n: 10, right: 2, answered: 10, correct: 2 }).p;
    expect(strongButWrong).toBeLessThan(KNOW[1]);
    expect(topicChance(0, { n: 10, right: 10, answered: 10, correct: 10 }).p).toBeGreaterThan(KNOW[1]);
  });

  it("tells the student what to study next, best marks per minute first, with the right kind of action", () => {
    const g = predictGrade(item({ mastery: { a: 1, b: 2 }, extras: { qbank: [qset("a", 6, 4), qset("b", 1, 5)] } }), NOW)!;
    expect(g.next.length).toBeGreaterThan(0);
    const rate = g.next.map((s) => s.marks / s.minutes);
    expect(rate[0]).toBeGreaterThanOrEqual(rate[rate.length - 1]);
    expect(g.next.find((s) => s.topic.id === "b")?.kind).toBe("learn"); // 1 of 6 right
    expect(g.next.find((s) => s.topic.id === "a")?.kind).toBe("practice"); // 6 of 10 right
    expect(g.next.find((s) => s.topic.id === "c")?.kind).toBe("learn"); // never studied, never answered
  });

  it("an «ok» topic never answered on asks for a quick test first", () => {
    const g = predictGrade(item({ mastery: { a: 1 } }), NOW)!;
    expect(g.next.find((s) => s.topic.id === "a")?.kind).toBe("test");
  });

  it("counts the fewest steps to the student's goal", () => {
    const g = predictGrade(item({ extras: { goal: { target: 60, set: "" } } }), NOW)!;
    expect(g.goal).toBe(60);
    expect(g.toGoal!.count).toBeGreaterThan(0);
    expect(g.toGoal!.count).toBeLessThanOrEqual(g.next.length);
    expect(g.toGoal!.minutes).toBeGreaterThan(0);
    expect(predictGrade(item(), NOW)!.toGoal).toBeNull();
  });

  it("names the Egyptian grade band", () => {
    expect(bandOf(90).ar).toBe("امتياز");
    expect(bandOf(78).ar).toBe("جيد جدًا");
    expect(bandOf(66).ar).toBe("جيد");
    expect(bandOf(50).ar).toBe("مقبول");
    expect(bandOf(30).tone).toBe("risk");
  });

  it("says what it rests on", () => {
    expect(predictionBasis(predictGrade(item(), NOW)!, true)).toContain("تقييمك لنفسك");
    expect(predictionBasis(predictGrade(item({ extras: { qbank: [qset("a", 3, 2)] } }), NOW)!, true)).toContain("5 سؤال");
  });

  it("returns nothing for an analysis with no topics", () => {
    expect(predictGrade({ ...item(), result: { topics: [], confidence: "low" } as never }, NOW)).toBeNull();
  });
});
