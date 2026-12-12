/**
 * «🎯 ذاكر المهم بس» pass rules. The server keeps only the questions its checker verified, so a stage can
 * have 3, 4 or 5 questions: a fixed «4 of 5» made a 3-question stage impossible to pass (a dead end).
 * Pure — tested in stagePass.test.ts.
 */

/** Right answers needed to pass a stage of n questions: ~80%, rounded up (5 → 4, 4 → 4, 3 → 3). */
export const passMark = (n: number) => Math.ceil(Math.max(1, n) * 0.8);

/** Saved stage → passed? (old saves without questions count as the original 5). */
export function stagePassed(s: { best: number | null; stage?: { questions?: unknown[] } } | undefined): boolean {
  if (!s || s.best == null) return false;
  return s.best >= passMark(s.stage?.questions?.length || 5);
}

/** Mastery from a stage score: all right = strong, passed = ok, otherwise weak (comes back sooner in the plan). */
export function stageLevel(score: number, n: number): 0 | 1 | 2 {
  return score >= n ? 2 : score >= passMark(n) ? 1 : 0;
}

/**
 * «✨ أسئلة جديدة»: the best score carries over only when the new set has as many questions as the old one
 * (a 3/5 fail must not read as a 3/3 pass on a shorter set). A first build always starts clean.
 */
export function bestAfterNewSet(prevBest: number | null | undefined, prevCount: number | undefined, newCount: number, fresh: boolean): number | null {
  return fresh && prevBest != null && prevCount === newCount ? prevBest : null;
}
