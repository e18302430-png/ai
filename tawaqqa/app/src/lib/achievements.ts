import type { SavedAnalysis } from "./types";
import type { FocusSession } from "./focus";
import { toISODate } from "./plan";

/** Achievements computed from real activity — small wins that build a daily habit. */
export interface Badge {
  id: string;
  emoji: string;
  ar: string;
  en: string;
  descAr: string;
  descEn: string;
  earned: boolean;
  progress: number; // 0..1
}

export function studyDays(items: SavedAnalysis[], focus: FocusSession[]): Set<string> {
  const days = new Set<string>();
  for (const a of items) for (const v of Object.values(a.done)) if (typeof v === "string") days.add(v);
  for (const f of focus) days.add(toISODate(new Date(f.started_at)));
  return days;
}

export function streakOf(days: Set<string>, today = new Date()): number {
  const iso = (n: number) => toISODate(new Date(today.getFullYear(), today.getMonth(), today.getDate() - n));
  let i = days.has(iso(0)) ? 0 : 1;
  let s = 0;
  while (days.has(iso(i))) {
    s++;
    i++;
  }
  return s;
}

export function badges(items: SavedAnalysis[], focus: FocusSession[], today = new Date()): Badge[] {
  const streak = streakOf(studyDays(items, focus), today);
  const focusMin = focus.reduce((a, f) => a + f.minutes, 0);
  const tasksDone = items.reduce((a, x) => a + Object.values(x.done).filter(Boolean).length, 0);
  const cardsMastered = items.reduce((a, x) => a + Object.values(x.srs ?? {}).filter((c) => c.box >= 4).length, 0);
  const strong = items.reduce((a, x) => a + Object.values(x.mastery).filter((m) => m === 2).length, 0);
  const b = (id: string, emoji: string, ar: string, en: string, descAr: string, descEn: string, value: number, goal: number): Badge => ({
    id, emoji, ar, en, descAr, descEn, earned: value >= goal, progress: Math.min(1, value / goal),
  });
  return [
    b("first", "🚀", "أول خطوة", "First step", "أول تحليل مادة", "Your first subject analysis", items.length, 1),
    b("streak3", "🔥", "3 أيام ورا بعض", "3-day streak", "ذاكرت 3 أيام متتالية", "Studied 3 days in a row", streak, 3),
    b("streak7", "⚡", "أسبوع كامل", "7-day streak", "أسبوع مذاكرة من غير ما تقطع", "A full week without a break", streak, 7),
    b("focus5", "🎧", "5 ساعات تركيز", "5 focus hours", "5 ساعات في وضع التركيز", "5 hours in focus mode", focusMin, 300),
    b("tasks25", "✅", "25 مهمة", "25 tasks", "خلّصت 25 مهمة من الخطة", "Completed 25 plan tasks", tasksDone, 25),
    b("cards30", "🧠", "ذاكرة حديد", "Iron memory", "ثبّت 30 بطاقة مراجعة", "Mastered 30 flashcards", cardsMastered, 30),
    b("strong10", "💪", "10 مواضيع قوي فيها", "10 strong topics", "قيّمت نفسك «قوي» في 10 مواضيع", "Rated yourself strong in 10 topics", strong, 10),
    b("subjects3", "📚", "3 مواد", "3 subjects", "حللت 3 مواد", "Analysed 3 subjects", items.length, 3),
  ];
}
