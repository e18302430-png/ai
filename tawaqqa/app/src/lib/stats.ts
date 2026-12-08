import { buildPlan, toISODate, daysUntil, type PlanDay, type PlanTask } from "./plan";
import { boostOf, doctorSaidOf } from "./doctorSaid";
import type { SavedAnalysis } from "./types";
import type { FocusSession } from "./focus";

export type Range = "day" | "week" | "month" | "all";

export interface TodayItem {
  analysisId: string;
  subject: string;
  task: PlanTask;
  done: boolean;
  topicName: string;
}

const isoDaysAgo = (n: number, from = new Date()) =>
  toISODate(new Date(from.getFullYear(), from.getMonth(), from.getDate() - n));

export function planFor(a: SavedAnalysis, today = new Date()): PlanDay[] {
  // «✍️ خطتي أنا»: the student's own plan wins everywhere (Home, plan tab, progress), from today on.
  if (a.extras?.planMode === "mine") {
    const iso = toISODate(today);
    return (a.extras.myPlan ?? []).filter((d) => d.date >= iso && d.tasks.length).sort((x, y) => x.date.localeCompare(y.date));
  }
  // No exam date: a fixed 14-day horizon from when the analysis was made (not a window that slides forever).
  const created = new Date(a.result.created_at);
  const fallback = toISODate(new Date(created.getFullYear(), created.getMonth(), created.getDate() + 14));
  const exam = a.examDate || (daysUntil(fallback, today) >= 3 ? fallback : isoDaysAgo(-3, today));
  const boost = Object.fromEntries(doctorSaidOf(a).filter((d) => d.topicId).map((d) => [d.topicId!, boostOf(d)]));
  return buildPlan(a.result.topics, a.mastery, exam, today, a.done, boost);
}

/** Everything scheduled for today across all subjects with an upcoming exam. */
export function todayItems(items: SavedAnalysis[], today = new Date()): TodayItem[] {
  const iso = toISODate(today);
  const out: TodayItem[] = [];
  for (const a of items) {
    if (a.examDate && daysUntil(a.examDate, today) < 0) continue;
    const day = planFor(a, today).find((d) => d.date === iso);
    const names = new Map(a.result.topics.map((t) => [t.id, t.name]));
    for (const task of day?.tasks ?? [])
      out.push({ analysisId: a.result.id, subject: a.result.meta.subject, task, done: !!a.done[task.id], topicName: task.topicId ? names.get(task.topicId) ?? task.title ?? "" : task.title ?? "" });
  }
  return out;
}

/** The subject whose exam is closest (and not past). */
export function nextExam(items: SavedAnalysis[], today = new Date()) {
  return items
    .filter((a) => a.examDate && daysUntil(a.examDate, today) >= 0)
    .sort((a, b) => daysUntil(a.examDate, today) - daysUntil(b.examDate, today))[0];
}

interface Completed {
  date: string;
  minutes: number;
  subject: string;
}

/** Completed tasks with their minutes, using each analysis' current plan for durations. */
export function completed(items: SavedAnalysis[], today = new Date()): Completed[] {
  const out: Completed[] = [];
  for (const a of items) {
    const minutes = new Map<string, number>();
    planFor(a, today).forEach((d) => d.tasks.forEach((t) => minutes.set(t.id, t.minutes)));
    for (const [id, v] of Object.entries(a.done)) {
      if (!v) continue;
      const date = typeof v === "string" ? v : a.result.created_at.slice(0, 10);
      out.push({ date, minutes: minutes.get(id) ?? 30, subject: a.result.meta.subject });
    }
  }
  return out;
}

export function rangeStart(range: Range, today = new Date()): string {
  if (range === "day") return isoDaysAgo(0, today);
  if (range === "week") return isoDaysAgo(6, today);
  if (range === "month") return isoDaysAgo(29, today);
  return "0000-00-00";
}

export function overview(items: SavedAnalysis[], range: Range, today = new Date(), focus: FocusSession[] = []) {
  const start = rangeStart(range, today);
  // Focus-mode minutes count as study time too.
  const focusDone: Completed[] = focus.map((f) => ({ date: toISODate(new Date(f.started_at)), minutes: f.minutes, subject: f.subject || "🎧" }));
  const allDone = [...completed(items, today), ...focusDone];
  const done = allDone.filter((c) => c.date >= start);
  const minutes = done.reduce((a, c) => a + c.minutes, 0);

  // Mastery across every topic of every subject: weak 0, ok 50, strong 100.
  let mSum = 0;
  let mCount = 0;
  for (const a of items)
    for (const t of a.result.topics) {
      mSum += (a.mastery[t.id] ?? 0) * 50;
      mCount++;
    }

  // Streak: consecutive days up to today (or yesterday) with at least one completed task.
  const days = new Set(allDone.map((c) => c.date));
  let streak = 0;
  let i = days.has(isoDaysAgo(0, today)) ? 0 : 1;
  while (days.has(isoDaysAgo(i, today))) {
    streak++;
    i++;
  }

  // Bars: one per day for day/week, per day for month (30), per week for all (last 12 weeks).
  const series: { label: string; date: string; minutes: number }[] = [];
  const n = range === "month" ? 30 : 7;
  if (range === "all") {
    for (let w = 11; w >= 0; w--) {
      const from = isoDaysAgo(w * 7 + 6, today);
      const to = isoDaysAgo(w * 7, today);
      series.push({ label: from.slice(5), date: from, minutes: allDone.filter((c) => c.date >= from && c.date <= to).reduce((a, c) => a + c.minutes, 0) });
    }
  } else {
    for (let d = n - 1; d >= 0; d--) {
      const iso = isoDaysAgo(d, today);
      series.push({ label: iso, date: iso, minutes: done.filter((c) => c.date === iso).reduce((a, c) => a + c.minutes, 0) });
    }
  }

  const bySubject = new Map<string, number>();
  done.forEach((c) => bySubject.set(c.subject, (bySubject.get(c.subject) ?? 0) + c.minutes));
  const subjects = [...bySubject.entries()].sort((a, b) => b[1] - a[1]);
  const top = subjects.slice(0, 4);
  const rest = subjects.slice(4).reduce((a, s) => a + s[1], 0);

  return {
    minutes,
    sessions: done.length,
    mastery: mCount ? Math.round(mSum / mCount) : 0,
    streak,
    series,
    breakdown: rest > 0 ? [...top, ["__other", rest] as [string, number]] : top,
  };
}

/** One actionable tip from the student's own data. */
export function tip(items: SavedAnalysis[], today = new Date()) {
  const a = nextExam(items, today) ?? items[0];
  if (!a) return null;
  const weak = a.result.topics.find((t) => (a.mastery[t.id] ?? 0) === 0 && t.probability >= 0.5);
  return weak ? { subject: a.result.meta.subject, topic: weak.name, probability: weak.probability, analysisId: a.result.id } : { subject: a.result.meta.subject, topic: "", probability: 0, analysisId: a.result.id };
}
