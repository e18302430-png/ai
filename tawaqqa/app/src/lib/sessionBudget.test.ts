import { describe, expect, it } from "vitest";
import type { TodayItem } from "./stats";
import { fitSession } from "./sessionBudget";

describe("fitting a study session", () => {
  it("preserves unfinished work that does not fit and skips completed items", () => {
    const item = (id: string, minutes: number, done = false): TodayItem => ({
      analysisId: "course", subject: "Math", topicName: id, done,
      task: { id, topicId: id, kind: "learn", minutes },
    });
    const long = item("long", 30), short = item("short", 7);
    expect(fitSession([long, item("done", 5, true), short], 7)).toEqual({ selected: [short], deferred: [long] });
  });
});
