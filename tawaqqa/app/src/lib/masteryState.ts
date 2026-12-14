/**
 * Ch.22 — five learning states per topic, derived from the evidence already on the device.
 * It never rewrites the stored `mastery` (0|1|2, read in many places); it only reads it plus:
 *   · question-bank answers on that topic (right / wrong),
 *   · spaced-review cards of that topic that are due.
 * Simple and explainable on purpose: there isn't enough data per student for BKT. This is a study
 * state, never an exam mark.
 */
import { dueCards } from "./srs";
import type { SavedAnalysis } from "./types";

export type LearnState = "new" | "explain" | "practice" | "review" | "mastered";

export interface TopicState {
  state: LearnState;
  /** How many answered questions on this topic, and how many right. */
  answered: number;
  right: number;
  due: number;
  /** Did the student rate it themselves (no test answers behind it)? */
  selfOnly: boolean;
}

export function topicAnswers(a: SavedAnalysis, topicId: string): { answered: number; right: number } {
  let answered = 0;
  let right = 0;
  for (const set of a.extras?.qbank ?? []) {
    set.questions.forEach((q, i) => {
      if (q.topic_id !== topicId || q.correct_option === null) return;
      const ans = set.answers?.[i];
      if (typeof ans !== "number") return;
      answered++;
      if (ans === q.correct_option) right++;
    });
  }
  return { answered, right };
}

export function topicState(a: SavedAnalysis, topicId: string, today = new Date(), dueByTopic?: Map<string, number>): TopicState {
  const m = a.mastery[topicId];
  const { answered, right } = topicAnswers(a, topicId);
  const due = dueByTopic ? dueByTopic.get(topicId) ?? 0 : dueCards(a, today).filter((c) => c.topicId === topicId).length;
  const acc = answered ? right / answered : null;
  const base = { answered, right, due, selfOnly: answered === 0 };
  if (m === undefined && answered === 0) return { ...base, state: "new" };
  if (m === 0 || (acc !== null && answered >= 2 && acc < 0.5)) return { ...base, state: "explain" };
  if (m === 1 || m === undefined || (acc !== null && acc < 0.8)) return { ...base, state: "practice" };
  return { ...base, state: due > 0 ? "review" : "mastered" };
}

/** All topics at once (one pass over the cards). */
export function topicStates(a: SavedAnalysis, today = new Date()): Map<string, TopicState> {
  const dueByTopic = new Map<string, number>();
  for (const c of dueCards(a, today)) dueByTopic.set(c.topicId, (dueByTopic.get(c.topicId) ?? 0) + 1);
  return new Map(a.result.topics.map((t) => [t.id, topicState(a, t.id, today, dueByTopic)]));
}

export const STATE_LABEL: Record<LearnState, { emoji: string; ar: string; en: string; cls: string }> = {
  new: { emoji: "⚪", ar: "لسه ماذاكرتهوش", en: "Not studied", cls: "st-new" },
  explain: { emoji: "🔴", ar: "محتاج شرح", en: "Needs explaining", cls: "st-explain" },
  practice: { emoji: "🟡", ar: "محتاج تدريب", en: "Needs practice", cls: "st-practice" },
  review: { emoji: "🔵", ar: "محتاج مراجعة", en: "Needs review", cls: "st-review" },
  mastered: { emoji: "✅", ar: "متقن (حسب اللي عملته لحد دلوقتي)", en: "Mastered (on current evidence)", cls: "st-mastered" },
};

/** One line saying what the state is based on, so it's never a black box. */
export function stateEvidence(s: TopicState, ar: boolean): string {
  const parts: string[] = [];
  if (s.answered) parts.push(ar ? `${s.right} صح من ${s.answered} سؤال` : `${s.right}/${s.answered} questions right`);
  else parts.push(ar ? "من تقييمك لنفسك بس — حل أسئلة عشان يبقى أدق" : "From your own rating only — answer questions to sharpen it");
  if (s.due) parts.push(ar ? `${s.due} بطاقة مراجعة مستحقة` : `${s.due} review cards due`);
  return parts.join(" · ");
}
