import { describe, expect, it } from "vitest";
import { addMistakes, dueMistakes, openMistakes, reviewMistake } from "./mistakes";
const base = { result: { id: "a" }, mastery: {}, done: {}, examDate: "", extras: {} } as never;
const w = { source: "mock" as const, topicId: "t1", stem: "Q1?", options: ["a", "b"], correct: 0, chosen: 1, explanation: "" };
describe("mistakes notebook", () => {
  it("comes back tomorrow, then spaces out until mastered", () => {
    const d0 = new Date(2026, 11, 1);
    let a = addMistakes(base, [w], d0);
    expect(dueMistakes(a, d0)).toHaveLength(0);
    const d1 = new Date(2026, 11, 2);
    expect(dueMistakes(a, d1)).toHaveLength(1);
    const id = openMistakes(a)[0].id;
    for (let i = 0; i < 4; i++) a = reviewMistake(a, id, true, d1);
    expect(openMistakes(a)).toHaveLength(0);
  });
  it("a repeated mistake resets and counts", () => {
    let a = addMistakes(base, [w]);
    a = addMistakes(a, [w]);
    expect(openMistakes(a)).toHaveLength(1);
    expect(openMistakes(a)[0].wrongCount).toBe(2);
  });
});

describe("Ch.12 misconception cards", () => {
  it("built from the student's own wrong choice, repeated ones first, topic patterns flagged", async () => {
    const { misconceptions } = await import("./mistakes");
    const b = { result: { id: "a", topics: [{ id: "t1", name: "قانون أوم" }, { id: "t2", name: "كيرشوف" }] }, mastery: {}, done: {}, examDate: "", extras: {} } as never;
    let a = addMistakes(b, [
      { ...w, stem: "R?", options: ["V/I", "V×I"], correct: 0, chosen: 1, explanation: "R = V ÷ I" },
      { ...w, stem: "I?", options: ["V/R", "R/V"], correct: 0, chosen: 1, explanation: "" },
      { ...w, topicId: "t2", stem: "K?", options: ["x", "y"], correct: 1, chosen: 0, explanation: "" },
    ]);
    a = addMistakes(a, [{ ...w, topicId: "t2", stem: "K?", options: ["x", "y"], correct: 1, chosen: 0, explanation: "" }]);
    const m = misconceptions(a);
    expect(m.map((x) => x.topic)).toEqual(["كيرشوف", "قانون أوم", "قانون أوم"]);
    expect(m[0]).toMatchObject({ believed: "x", right: "y", times: 2, pattern: false });
    expect(m.find((x) => x.believed === "V×I")).toMatchObject({ right: "V/I", why: "R = V ÷ I", pattern: true });
  });
});
