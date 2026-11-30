import { toISODate } from "./plan";
import type { Mistake, SavedAnalysis } from "./types";

/** Days until the next try after a correct answer, by box (error-log + spacing; mastered at box 4). */
const GAP = [1, 3, 7, 16];
const hash = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return `m${(h >>> 0).toString(36)}`;
};
const plus = (d: Date, n: number) => toISODate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));

/** Add wrong answers (dedup by question): a repeat mistake resets the card and counts again. */
export function addMistakes(a: SavedAnalysis, wrong: Omit<Mistake, "id" | "added" | "box" | "due" | "wrongCount">[], today = new Date()): SavedAnalysis {
  if (!wrong.length) return a;
  const list = [...(a.extras?.mistakes ?? [])];
  for (const w of wrong) {
    const id = hash(w.stem);
    const i = list.findIndex((m) => m.id === id);
    if (i >= 0) list[i] = { ...list[i], chosen: w.chosen, box: 0, due: plus(today, 1), wrongCount: list[i].wrongCount + 1 };
    else list.push({ ...w, id, added: toISODate(today), box: 0, due: plus(today, 1), wrongCount: 1 });
  }
  return { ...a, extras: { ...(a.extras ?? {}), mistakes: list.slice(-200) } };
}

export const dueMistakes = (a: SavedAnalysis, today = new Date()) => (a.extras?.mistakes ?? []).filter((m) => m.box < 4 && m.due <= toISODate(today));
export const openMistakes = (a: SavedAnalysis) => (a.extras?.mistakes ?? []).filter((m) => m.box < 4);

/** Right → next box (later); wrong → back to tomorrow. */
export function reviewMistake(a: SavedAnalysis, id: string, right: boolean, today = new Date()): SavedAnalysis {
  const list = (a.extras?.mistakes ?? []).map((m) => {
    if (m.id !== id) return m;
    if (!right) return { ...m, box: 0, due: plus(today, 1), wrongCount: m.wrongCount + 1 };
    const box = Math.min(4, m.box + 1);
    return { ...m, box, due: plus(today, GAP[Math.min(box, GAP.length - 1)]) };
  });
  return { ...a, extras: { ...(a.extras ?? {}), mistakes: list } };
}
