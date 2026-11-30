import type { RankedTopic } from "./types";

/**
 * Day-by-day study plan, computed on the device (no AI cost, updates instantly
 * when the student changes the exam date or their mastery).
 *
 * priority = probability × weakness   (weak 1.0, ok 0.6, strong 0.3)
 * Each topic gets a "learn" session, then spaced reviews (+2 and +5 days),
 * fewer for strong topics. The day before the exam is reserved for the
 * mock exam + last-night summary. Nothing is ever dropped: low-priority topics
 * are scheduled later and shorter, never removed.
 */

export type TaskKind = "learn" | "review" | "mock" | "summary";
export interface PlanTask {
  id: string;
  kind: TaskKind;
  topicId: string | null;
  minutes: number;
}
export interface PlanDay {
  date: string; // YYYY-MM-DD
  tasks: PlanTask[];
}

const WEAKNESS = [1, 0.6, 0.3] as const;
const DAY = 86_400_000;

export const toISODate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function daysUntil(examDate: string, today = new Date()): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(examDate)) return 14;
  const [y, m, d] = examDate.split("-").map(Number);
  const exam = new Date(y, m - 1, d).getTime();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  return Math.round((exam - start) / DAY);
}

export function priorityOf(t: RankedTopic, mastery: 0 | 1 | 2 = 0) {
  return t.probability * WEAKNESS[mastery];
}

export function buildPlan(
  topics: RankedTopic[],
  mastery: Record<string, 0 | 1 | 2>,
  examDate: string,
  today = new Date(),
): PlanDay[] {
  const left = daysUntil(examDate, today);
  const D = Math.max(1, Math.min(90, left)); // study days before the exam day
  // Calendar arithmetic (not +24h) so daylight-saving changes never skip or repeat a day.
  const dates = Array.from({ length: D }, (_, i) => toISODate(new Date(today.getFullYear(), today.getMonth(), today.getDate() + i)));
  const days: PlanDay[] = dates.map((date) => ({ date, tasks: [] }));
  const finalDay = days[D - 1];

  const order = [...topics].sort((a, b) => priorityOf(b, mastery[b.id]) - priorityOf(a, mastery[a.id]));

  if (D <= 2) {
    // Crunch mode: quick reviews of everything by priority, then mock.
    order.forEach((t) => {
      const m = mastery[t.id] ?? 0;
      days[0].tasks.push({ id: `review:${t.id}:0`, kind: "review", topicId: t.id, minutes: minutesFor(t, m, "review") });
    });
    finalDay.tasks.push({ id: "mock", kind: "mock", topicId: null, minutes: 90 });
    finalDay.tasks.push({ id: "summary", kind: "summary", topicId: null, minutes: 30 });
    return days;
  }

  const studyDays = D - 1; // last day reserved
  const learnWindow = Math.max(1, Math.ceil(studyDays * 0.7));
  const load = new Array(studyDays).fill(0);

  const place = (target: number, minDay: number, task: PlanTask) => {
    // Nearest day at/after target with the least load, within [minDay, studyDays).
    let best = Math.min(studyDays - 1, Math.max(minDay, target));
    for (let d = best; d < Math.min(studyDays, best + 3); d++) if (load[d] < load[best]) best = d;
    days[best].tasks.push(task);
    load[best] += task.minutes;
    return best;
  };

  order.forEach((t, i) => {
    const m = mastery[t.id] ?? 0;
    const target = Math.floor((i / Math.max(1, order.length)) * learnWindow);
    const learnDay = place(target, 0, { id: `learn:${t.id}`, kind: "learn", topicId: t.id, minutes: minutesFor(t, m, "learn") });
    const reviews = m === 2 ? [3] : t.probability >= 0.5 ? [2, 5] : [4];
    reviews.forEach((gap, k) => {
      if (learnDay + gap < studyDays || k === 0)
        place(learnDay + gap, learnDay + 1, { id: `review:${t.id}:${k}`, kind: "review", topicId: t.id, minutes: minutesFor(t, m, "review") });
    });
  });

  finalDay.tasks.push({ id: "mock", kind: "mock", topicId: null, minutes: 120 });
  finalDay.tasks.push({ id: "summary", kind: "summary", topicId: null, minutes: 30 });
  return days;
}

function minutesFor(t: RankedTopic, mastery: 0 | 1 | 2, kind: "learn" | "review") {
  const base = kind === "learn" ? 30 + 60 * t.probability : 15 + 15 * t.probability;
  const factor = mastery === 2 ? 0.5 : mastery === 1 ? 0.75 : 1;
  return Math.max(10, Math.round((base * factor) / 5) * 5);
}
