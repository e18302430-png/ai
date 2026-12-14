/**
 * Test results, not self-ratings, move the readiness indicator («مؤشر استعدادك») and the lesson order: after a mock exam each
 * topic's mastery follows what the student actually answered.
 *   · under 50% right → 0 (weak)   · some wrong → 1 at most   · all right on ≥ 2 questions → 2
 *   · one correct question alone never raises a topic.
 */
export type Level = 0 | 1 | 2;

export function masteryFromExam(
  mastery: Record<string, Level>,
  answered: { topicId: string | null | undefined; right: boolean }[],
): Record<string, Level> {
  const by = new Map<string, { n: number; c: number }>();
  for (const a of answered) {
    if (!a.topicId) continue;
    const s = by.get(a.topicId) ?? { n: 0, c: 0 };
    s.n++;
    if (a.right) s.c++;
    by.set(a.topicId, s);
  }
  const out = { ...mastery };
  for (const [id, { n, c }] of by) {
    if (c / n < 0.5) out[id] = 0;
    else if (c < n) out[id] = 1;
    else if (n >= 2) out[id] = 2;
  }
  return out;
}
