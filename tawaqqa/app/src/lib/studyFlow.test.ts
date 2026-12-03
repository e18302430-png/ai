import { describe, expect, it } from "vitest";
import { contextIsReady, studyFlow, type StudyFlow } from "./studyFlow";

describe("ordered study intake", () => {
  it("does not accept review before a goal or with missing context", () => {
    const start: StudyFlow = { step: "goal" };
    expect(studyFlow(start, { type: "confirm", context: { ready: true }, courseIds: [] })).toBe(start);
    const selected = studyFlow(start, { type: "select", goal: "understand" });
    expect(studyFlow(selected, { type: "confirm", context: { subject: "تجارة" }, courseIds: [] })).toBe(selected);
    const context = { subject: "تجارة", lesson: "نقطة التعادل" };
    const reviewed = studyFlow(selected, { type: "confirm", context, courseIds: [] });
    expect(reviewed).toEqual({ step: "review", goal: "understand", context });
    expect(studyFlow(reviewed, { type: "back" })).toEqual({ step: "context", goal: "understand", context });
  });
  it("requires a current saved course for an exam or flashcards", () => {
    expect(contextIsReady("exam", { courseId: "old" }, ["current"])).toBe(false);
    expect(contextIsReady("cards", { courseId: "current" }, ["current"])).toBe(true);
    expect(contextIsReady("lecture", {}, [])).toBe(false);
  });
});
