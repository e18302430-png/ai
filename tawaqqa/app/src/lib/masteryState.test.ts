import { describe, expect, it } from "vitest";
import { topicState } from "./masteryState";
import type { SavedAnalysis } from "./types";

const q = (topic_id: string, correct: number) => ({ topic_id, type: "mcq" as const, difficulty: "easy" as const, stem: "s", options: ["a", "b"], correct_option: correct, answer: "", explanation: "" });
function item(mastery: Record<string, 0 | 1 | 2>, answers: Record<number, number> = {}, qs = [q("t1", 0), q("t1", 0), q("t1", 0)]): SavedAnalysis {
  return {
    result: { topics: [{ id: "t1", name: "T", probability: 0.5, key_points: [] }], flashcards: [] } as never,
    mastery, done: {}, examDate: "",
    extras: { qbank: [{ id: "s", created_at: "", questions: qs, answers }] } as never,
  };
}
const today = new Date("2026-12-14T10:00:00");

describe("topicState (Ch.22)", () => {
  it("nothing yet → not studied", () => expect(topicState(item({}), "t1", today, new Map()).state).toBe("new"));
  it("rated weak → needs explaining", () => expect(topicState(item({ t1: 0 }), "t1", today, new Map()).state).toBe("explain"));
  it("answers below half override a «strong» self-rating", () => expect(topicState(item({ t1: 2 }, { 0: 1, 1: 1, 2: 0 }), "t1", today, new Map()).state).toBe("explain"));
  it("answered without rating, mostly right → practice until rated", () => expect(topicState(item({}, { 0: 0 }), "t1", today, new Map()).state).toBe("practice"));
  it("strong with due cards → review; without → mastered", () => {
    expect(topicState(item({ t1: 2 }, { 0: 0, 1: 0 }), "t1", today, new Map([["t1", 3]])).state).toBe("review");
    const s = topicState(item({ t1: 2 }, { 0: 0, 1: 0 }), "t1", today, new Map());
    expect(s.state).toBe("mastered");
    expect(s.right).toBe(2);
  });
  it("shown answers don't count as attempts", () => expect(topicState(item({}, { 0: "shown" as never }), "t1", today, new Map()).answered).toBe(0));
});
