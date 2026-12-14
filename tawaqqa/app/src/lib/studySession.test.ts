import { describe, expect, it } from "vitest";
import { sessionMastery, topicQuestions } from "./studySession";
import type { SavedAnalysis } from "./types";

const a = {
  result: { mock_exam: { questions: [
    { n: 1, topic_id: "t1", type: "mcq", prompt: "Q1", options: ["a", "b"], correct_option: 1, model_answer: "b", marks: 1 },
    { n: 2, topic_id: "t1", type: "essay", prompt: "W", options: [], correct_option: null, model_answer: "x", marks: 5 },
    { n: 3, topic_id: "t2", type: "mcq", prompt: "Q3", options: ["a", "b"], correct_option: 0, model_answer: "a", marks: 1 },
  ] } },
  extras: { qbank: [{ id: "s", created_at: "", answers: {}, questions: [
    { topic_id: "t1", type: "mcq", difficulty: "easy", stem: "Q1", options: ["a", "b"], correct_option: 1, answer: "", explanation: "" },
    { topic_id: "t1", type: "mcq", difficulty: "easy", stem: "B2", options: ["a", "b", "c"], correct_option: 2, answer: "", explanation: "c" },
  ] }] },
} as unknown as SavedAnalysis;

describe("study session (Ch.24)", () => {
  it("takes the topic's MCQs from the mock then the bank, no duplicates, no essays", () => {
    expect(topicQuestions(a, "t1").map((q) => q.prompt)).toEqual(["Q1", "B2"]);
  });
  it("updates mastery like the mock: both right → strong, a miss → at most ok, one alone never raises", () => {
    expect(sessionMastery(0, "t1", [true, true])).toBe(2);
    expect(sessionMastery(2, "t1", [false, true])).toBe(1);
    expect(sessionMastery(0, "t1", [true])).toBe(0);
    expect(sessionMastery(1, "t1", [])).toBe(1);
  });
});
