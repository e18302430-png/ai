/**
 * Ch.14 «سياق على قد الحاجة»: one cap for every conversation sent to a model. The newest turns are kept
 * whole while they fit; a long older turn keeps its start and end (a pasted essay, a long answer); older
 * turns that don't fit are dropped. The first kept turn is always the student's (models require it).
 */
export type Turn = { role: "user" | "assistant"; content: string };
export const HISTORY_BUDGET = 16_000;
export const TURN_MAX = 5_000;

const clip = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, Math.ceil(max * 0.7))}\n…\n${s.slice(-Math.floor(max * 0.3))}`);

export function fitHistory(turns: Turn[], budget = HISTORY_BUDGET, turnMax = TURN_MAX): Turn[] {
  const out: Turn[] = [];
  let used = 0;
  for (let i = turns.length - 1; i >= 0; i--) {
    const content = clip(turns[i].content, turnMax);
    if (used + content.length > budget) break;
    used += content.length;
    out.unshift({ role: turns[i].role, content });
  }
  while (out.length && out[0].role !== "user") out.shift();
  return out;
}
