import { describe, expect, it } from "vitest";
import { mistakeEpisodes } from "./agent/orchestrator.js";

describe("Ch.7 episodic memory — mistakes as tutor context", () => {
  it("open mistakes, most repeated first, with what was chosen vs right", () => {
    const t = [{ id: "t1", name: "قانون أوم" }];
    const s = mistakeEpisodes([
      { topicId: "t1", stem: "الجهد؟", options: ["5", "20"], correct: 1, chosen: 0, box: 0, wrongCount: 1 },
      { topicId: "t1", stem: "التيار؟", options: ["3", "48"], correct: 0, chosen: 1, box: 1, wrongCount: 3 },
      { topicId: "t1", stem: "اتقنها", options: ["a", "b"], correct: 0, chosen: 1, box: 4, wrongCount: 5 },
    ], t);
    expect(s.split("\n")).toEqual([
      "- قانون أوم: on «التيار؟» chose «48», right is «3» (missed 3 times)",
      "- قانون أوم: on «الجهد؟» chose «5», right is «20»",
    ]);
  });
  it("missing or broken data → nothing", () => {
    expect(mistakeEpisodes(null, [])).toBe("");
    expect(mistakeEpisodes([{ options: ["a"], correct: 0, chosen: 3 }], [])).toBe("");
  });
});
