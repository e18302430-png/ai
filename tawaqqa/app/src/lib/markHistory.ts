/**
 * «درجتك بتطلع»: one snapshot a day of each subject's expected mark, on the device, so the student
 * sees the number move (+9 this week) instead of a still figure. 45 days kept per subject.
 */
const KEY = "tawaqqa.marks.v1";
type Store = Record<string, Record<string, number>>; // subject → YYYY-MM-DD → mark

const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
function read(): Store {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Store; } catch { return {}; }
}

/** Saves today's mark and returns the change since ~7 days ago (or the first day we saw), or null. */
export function trackMark(subject: string, mark: number, now = new Date(), store: Store = read()): { delta: number; since: number } | null {
  if (!subject || !Number.isFinite(mark)) return null;
  const s = { ...(store[subject] ?? {}) };
  s[day(now)] = Math.round(mark);
  const keep = Object.keys(s).sort().slice(-45);
  const trimmed = Object.fromEntries(keep.map((k) => [k, s[k]]));
  try { localStorage.setItem(KEY, JSON.stringify({ ...store, [subject]: trimmed })); } catch { /* private mode */ }
  const weekAgo = day(new Date(now.getTime() - 7 * 86_400_000));
  const base = keep.filter((k) => k < day(now)).reverse().find((k) => k <= weekAgo) ?? keep.find((k) => k < day(now));
  if (!base) return null;
  const since = Math.max(1, Math.round((+new Date(day(now) + "T12:00") - +new Date(base + "T12:00")) / 86_400_000));
  return { delta: Math.round(mark) - trimmed[base], since };
}
