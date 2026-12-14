import type { QItem } from "./types";

/**
 * Ch.27 «بطاقة السؤال»: what every practice question carries — topic, type, difficulty (from the model, kept on
 * the question), the source (the set's «🧪 تدريب من مادتك» note, never «وزارة»), and a time guide for pacing.
 * Minutes are a rule of thumb per type × difficulty, not a promise.
 */
const BASE: Record<QItem["type"], number> = { true_false: 0.5, mcq: 1, short_answer: 3, case: 5, problem: 6 };
const MULT: Record<QItem["difficulty"], number> = { easy: 0.75, medium: 1, hard: 1.5 };
export function questionMinutes(q: Pick<QItem, "type" | "difficulty">): number {
  const m = (BASE[q.type] ?? 2) * (MULT[q.difficulty] ?? 1);
  return m < 1 ? 1 : Math.round(m);
}
