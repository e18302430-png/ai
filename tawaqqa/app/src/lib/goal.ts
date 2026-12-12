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

/* ───────── «طريقك للامتحان»: two genuinely different paths ───────── */
/** pass = the fewest lessons, most-repeated questions with answers; understand = from scratch, the "why". */
export type StudyPath = "pass" | "understand";
const PATH_KEY = "tawaqqa.path.v1";
export const PATHS: { id: StudyPath; icon: string; ar: [string, string]; en: [string, string] }[] = [
  { id: "pass", icon: "🟢", ar: ["عايز أعدّي وأخلص", "أقل دروس بالترتيب، والأسئلة اللي بتتكرر بإجاباتها"], en: ["I want to get through it", "The fewest lessons, in order, with the repeated questions answered"] },
  { id: "understand", icon: "🔵", ar: ["عايز أفهم وأجيب مجموع", "شرح من الصفر بالعامية، وأسئلة بتلف الفكرة، و«ليه»"], en: ["I want to understand and score high", "From scratch, in plain words, with the why"] },
];
export function rememberPath(p: StudyPath) {
  try { localStorage.setItem(PATH_KEY, p); } catch { /* private mode */ }
}
export function lastPath(): StudyPath | null {
  try {
    const v = localStorage.getItem(PATH_KEY);
    return v === "pass" || v === "understand" ? v : null;
  } catch {
    return null;
  }
}
/** The pass path aims at the pass mark; understanding keeps the student's own number. */
export const PASS_TARGET = 50;
