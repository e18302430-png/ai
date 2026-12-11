import { describe, expect, it } from "vitest";
import { masteryFromExam } from "./examMastery";

describe("mock exam results drive mastery", () => {
  it("weak, ok, strong from real answers", () => {
    const m = masteryFromExam({ a: 2, b: 0, c: 0, d: 1 }, [
      { topicId: "a", right: false }, { topicId: "a", right: false },
      { topicId: "b", right: true }, { topicId: "b", right: false },
      { topicId: "c", right: true }, { topicId: "c", right: true },
      { topicId: "d", right: true },
    ]);
    expect(m).toEqual({ a: 0, b: 1, c: 2, d: 1 });
  });
});
