import type { AnalysisResult, SavedAnalysis } from "./types";
import { toISODate } from "./plan";

/**
 * Leitner spaced repetition: box 1 → review today, 2 → +1 day, 3 → +3, 4 → +7, 5 → +16.
 * "عرفتها" moves a card up a box; "لسه" sends it back to box 1.
 */
export const INTERVALS = [0, 0, 1, 3, 7, 16];

export interface Card {
  id: string;
  front: string;
  back: string;
  topicId: string;
  topicName: string;
  probability: number;
}

/** Cards from the AI (new analyses) or derived from key points (older analyses). Likely topics first. */
export function cardsFor(r: AnalysisResult): Card[] {
  const topics = new Map(r.topics.map((t) => [t.id, t]));
  const ai = (r.flashcards ?? []).map((c, i) => {
    const t = topics.get(c.topic_id);
    return { id: `c${i}`, front: c.front, back: c.back, topicId: c.topic_id, topicName: t?.name ?? "", probability: t?.probability ?? 0.3 };
  });
  const cards: Card[] = ai.length
    ? ai
    : r.topics.flatMap((t) =>
        t.key_points.slice(0, 3).map((k, j) => {
          const m = k.match(/^(.{2,60}?)\s*[:=：]\s*(.+)$/);
          return { id: `k-${t.id}-${j}`, front: m ? m[1] : t.name, back: m ? m[2] : k, topicId: t.id, topicName: t.name, probability: t.probability };
        }),
      );
  return cards.sort((a, b) => b.probability - a.probability);
}

export function dueCards(a: SavedAnalysis, today = new Date()): Card[] {
  const iso = toISODate(today);
  return cardsFor(a.result).filter((c) => (a.srs?.[c.id]?.due ?? iso) <= iso);
}

export function review(a: SavedAnalysis, cardId: string, knew: boolean, today = new Date()): SavedAnalysis {
  const cur = a.srs?.[cardId]?.box ?? 1;
  const box = knew ? Math.min(5, cur + 1) : 1;
  const due = new Date(today.getFullYear(), today.getMonth(), today.getDate() + INTERVALS[box]);
  return { ...a, srs: { ...(a.srs ?? {}), [cardId]: { box, due: toISODate(due) } } };
}

export function srsStats(a: SavedAnalysis) {
  const cards = cardsFor(a.result);
  const boxes = [0, 0, 0, 0, 0];
  for (const c of cards) boxes[(a.srs?.[c.id]?.box ?? 1) - 1]++;
  return { total: cards.length, mastered: boxes[3] + boxes[4], boxes };
}
