import { studyServices, type StudyGoal } from "./studyServices";
export type { StudyGoal } from "./studyServices";
export type StudyContext = { courseId?: string; subject?: string; lesson?: string; ready?: boolean };
export type StudyFlow =
  | { step: "goal" }
  | { step: "context"; goal: StudyGoal; context?: StudyContext }
  | { step: "review"; goal: StudyGoal; context: StudyContext };
export type StudyFlowEvent =
  | { type: "select"; goal: StudyGoal }
  | { type: "confirm"; context: StudyContext; courseIds: readonly string[] }
  | { type: "back" };

export const needsCourse = (goal: StudyGoal) => studyServices[goal].input === "course";

export function contextIsReady(goal: StudyGoal, context: StudyContext, courseIds: readonly string[]): boolean {
  if (needsCourse(goal)) return !!context.courseId && courseIds.includes(context.courseId);
  if (studyServices[goal].input === "lesson") return !!context.subject?.trim() && !!context.lesson?.trim();
  return context.ready === true;
}

export function studyFlow(state: StudyFlow, event: StudyFlowEvent): StudyFlow {
  if (event.type === "back") {
    if (state.step === "review") return { step: "context", goal: state.goal, context: state.context };
    if (state.step === "context") return { step: "goal" };
  }
  if (event.type === "select" && state.step === "goal") return { step: "context", goal: event.goal };
  if (event.type === "confirm" && state.step === "context" && contextIsReady(state.goal, event.context, event.courseIds)) {
    return { step: "review", goal: state.goal, context: event.context };
  }
  return state;
}
