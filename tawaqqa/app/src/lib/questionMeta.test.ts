import { describe, expect, it } from "vitest";
import { questionMinutes } from "./questionMeta";

describe("Ch.27 question meta", () => {
  it("time guide by type and difficulty, at least a minute", () => {
    expect(questionMinutes({ type: "true_false", difficulty: "easy" })).toBe(1);
    expect(questionMinutes({ type: "mcq", difficulty: "medium" })).toBe(1);
    expect(questionMinutes({ type: "problem", difficulty: "hard" })).toBe(9);
    expect(questionMinutes({ type: "case", difficulty: "easy" })).toBe(4);
  });
});
