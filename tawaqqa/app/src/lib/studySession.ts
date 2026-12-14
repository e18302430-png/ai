/**
 * Ch.24 — one short study session per topic, built only from what the analysis already holds
 * (no model call): goal → recall → explain → example → question → check → fix → retest →
 * update mastery → next step. The place in the session is kept on the device, so leaving and
 * coming back resumes it.
 */
import { masteryFromExam, type Level } from "./examMastery";
import type { RankedTopic, SavedAnalysis } from "./types";

export interface SessionQ { prompt: string; options: string[]; correct: number; explain: string }

export type StepKind = "goal" | "recall" | "explain" | "example" | "question" | "check" | "fix" | "retest" | "mastery" | "next";
export const STEPS: StepKind[] = ["goal", "recall", "explain", "example", "question", "check", "fix", "retest", "mastery", "next"];

/** Multiple-choice questions on this topic: the mock exam's, then the question bank's. */
export function topicQuestions(a: SavedAnalysis, topicId: string): SessionQ[] {
  const ok = (opts: string[] | undefined, c: number | null | undefined) => !!opts && opts.length >= 2 && c !== null && c !== undefined && c >= 0 && c < opts.length;
  const mock = a.result.mock_exam.questions
    .filter((q) => q.topic_id === topicId && ok(q.options, q.correct_option))
    .map((q) => ({ prompt: q.prompt, options: q.options, correct: q.correct_option!, explain: q.model_answer }));
  const bank = (a.extras?.qbank ?? []).flatMap((s) => s.questions)
    .filter((q) => q.topic_id === topicId && ok(q.options, q.correct_option))
    .map((q) => ({ prompt: q.stem, options: q.options, correct: q.correct_option!, explain: q.explanation }));
  const seen = new Set<string>();
  return [...mock, ...bank].filter((q) => (seen.has(q.prompt) ? false : (seen.add(q.prompt), true)));
}

/** A worked example: a written mock answer on the topic if there is one, else the first likely question form. */
export function workedExample(a: SavedAnalysis, tp: RankedTopic): { q: string; a: string } | null {
  const w = a.result.mock_exam.questions.find((q) => q.topic_id === tp.id && q.correct_option === null && q.model_answer);
  if (w) return { q: w.prompt, a: w.model_answer };
  return tp.likely_question_forms[0] ? { q: tp.likely_question_forms[0], a: tp.key_points.slice(0, 2).join(" · ") } : null;
}

export interface SessionState { step: number; first?: number; second?: number }

const key = (analysisId: string, topicId: string) => `tawaqqa.session.${analysisId}.${topicId}`;
export function loadSession(analysisId: string, topicId: string): SessionState {
  try {
    const v = JSON.parse(localStorage.getItem(key(analysisId, topicId)) ?? "null");
    return v && typeof v.step === "number" ? v : { step: 0 };
  } catch { return { step: 0 }; }
}
export function saveSession(analysisId: string, topicId: string, s: SessionState | null) {
  try {
    if (s) localStorage.setItem(key(analysisId, topicId), JSON.stringify(s));
    else localStorage.removeItem(key(analysisId, topicId));
  } catch { /* private mode: the session simply won't resume */ }
}

/** Mastery after the session's two answers — the same rule as the mock exam (one right answer alone never raises it). */
export function sessionMastery(current: Level, topicId: string, answers: boolean[]): Level {
  return masteryFromExam({ [topicId]: current }, answers.map((right) => ({ topicId, right })))[topicId] ?? current;
}
