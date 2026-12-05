/**
 * «هدفك» — the score the student is aiming for. Asked (mandatory) in «ابدأ بموادك» before anything
 * starts, saved with the subject, and used by «طريق النجاح», the journey bar and the plan.
 */
import type { SavedAnalysis, StudyTarget } from "./types";

export const GOAL_PRESETS: { target: number; ar: string; en: string; icon: string }[] = [
  { target: 50, icon: "✅", ar: "أنجح وخلاص", en: "Just pass" },
  { target: 65, icon: "👍", ar: "جيد", en: "Good" },
  { target: 75, icon: "💪", ar: "جيد جدًا", en: "Very good" },
  { target: 85, icon: "🌟", ar: "امتياز", en: "Excellent" },
  { target: 95, icon: "🏆", ar: "الدرجة النهائية", en: "Full marks" },
];

const KEY = "tawaqqa.goal.v1";

export function clampGoal(n: number): number {
  return Math.min(100, Math.max(50, Math.round(n)));
}

export function makeGoal(target: number, today = new Date()): StudyTarget {
  return { target: clampGoal(target), set: today.toISOString().slice(0, 10) };
}

/** The last goal the student chose — the default for subjects that don't have their own yet. */
export function rememberGoal(goal: StudyTarget) {
  try { localStorage.setItem(KEY, JSON.stringify(goal)); } catch { /* private mode */ }
}
export function lastGoal(): StudyTarget | null {
  try {
    const g = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return g && typeof g.target === "number" ? { target: clampGoal(g.target), set: String(g.set ?? "") } : null;
  } catch {
    return null;
  }
}

export function goalOf(item: SavedAnalysis): number | null {
  const t = item.extras?.goal?.target;
  return typeof t === "number" ? clampGoal(t) : null;
}

export function goalLabel(target: number, ar: boolean): string {
  const preset = [...GOAL_PRESETS].reverse().find((p) => target >= p.target);
  return preset ? `${ar ? preset.ar : preset.en} · ${target}%` : `${target}%`;
}
