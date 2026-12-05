/** «🔥 سلسلة المذاكرة» — the days the student studied, kept on this device. */
const KEY = "tawaqqa.streak.v1";
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function studyDays(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function markStudyDay(today = new Date()) {
  const days = studyDays();
  const d = iso(today);
  if (days.includes(d)) return;
  try { localStorage.setItem(KEY, JSON.stringify([...days, d].slice(-90))); } catch { /* private mode */ }
}

/** Consecutive days up to today — or up to yesterday, so the streak isn't "lost" before today's session. */
export function streakOf(days: string[], today = new Date()): { count: number; today: boolean } {
  const set = new Set(days);
  const d = new Date(today);
  const done = set.has(iso(d));
  if (!done) d.setDate(d.getDate() - 1);
  let count = 0;
  while (set.has(iso(d))) { count++; d.setDate(d.getDate() - 1); }
  return { count, today: done };
}

/** The last 7 days, oldest first, as [date, studied]. */
export function lastWeek(days: string[], today = new Date()): [string, boolean][] {
  const set = new Set(days);
  return Array.from({ length: 7 }, (_, n) => {
    const d = new Date(today);
    d.setDate(d.getDate() - (6 - n));
    return [iso(d), set.has(iso(d))] as [string, boolean];
  });
}

export const dayKey = iso;
