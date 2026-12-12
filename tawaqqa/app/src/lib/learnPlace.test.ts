import { describe, expect, it } from "vitest";
import { duelPoints, learnPlace } from "./learnPlace";

describe("quick duel", () => {
  it("scores 100 a right answer plus up to 50 for speed", () => {
    expect(duelPoints([{ correct: true, secondsLeft: 10 }, { correct: true, secondsLeft: 0 }, { correct: false, secondsLeft: 9 }])).toBe(250);
    expect(duelPoints([{ correct: true, secondsLeft: 4.2 }])).toBe(121);
    expect(duelPoints([{ correct: true, secondsLeft: 99 }])).toBe(150);
  });
  it("falls back to a school track when the stage is unknown", () => {
    const p = learnPlace(null);
    expect(p.sys).toBe("thanaweya");
    expect(p.subjects.length).toBeGreaterThan(0);
  });
});
