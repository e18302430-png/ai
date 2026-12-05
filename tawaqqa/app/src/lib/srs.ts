import type { AnalysisResult, LectureResult, SavedAnalysis } from "./types";
import { matchTopic } from "./doctorSaid";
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

type SavedLecture = LectureResult & { id: string; created_at: string };

/**
 * Every lecture feeds spaced review by itself: its flashcards, its key terms, and every moment the
 * doctor said «مهم» (those come first) — each linked to the map topic it belongs to.
 */
export function lectureCards(r: AnalysisResult, lectures: SavedLecture[] = []): Card[] {
  const topics = new Map(r.topics.map((t) => [t.id, t]));
  const link = (text: string, given?: string) => {
    const id = (given && topics.has(given) ? given : null) ?? matchTopic(text, r.topics);
    const t = id ? topics.get(id) : undefined;
    return { topicId: t?.id ?? `lecture`, topicName: t?.name ?? "", probability: t?.probability ?? 0.5 };
  };
  return lectures.flatMap((l) => {
    const n = l.notes;
    const title = n.title || "";
    const doctor = (n.emphasis ?? []).filter((e) => e.point?.trim()).slice(0, 8).map((e, i) => {
      const t = link(`${e.point} ${e.quote}`, e.topic_id);
      return { id: `L-${l.id}-d${i}`, front: `⭐ الدكتور قال مهم${title ? ` (${title})` : ""}: إيه هي النقطة دي؟\n«${(e.quote || "").slice(0, 140)}»`, back: e.point, ...t, probability: Math.min(0.98, t.probability + 0.25) };
    });
    const flash = (n.flashcards ?? []).slice(0, 15).map((c, i) => ({ id: `L-${l.id}-f${i}`, front: c.front, back: c.back, ...link(`${c.front} ${c.back}`) }));
    const terms = (n.terms ?? []).slice(0, 10).map((t, i) => ({ id: `L-${l.id}-t${i}`, front: `يعني إيه «${t.term}»؟`, back: t.meaning, ...link(`${t.term} ${t.meaning}`) }));
    return [...doctor, ...flash, ...terms];
  });
}

/** Cards from the AI (new analyses) or derived from key points (older analyses), plus every lecture's cards. Likely topics first. */
export function cardsFor(r: AnalysisResult, lectures?: SavedLecture[]): Card[] {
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
  return [...cards, ...lectureCards(r, lectures)].sort((a, b) => b.probability - a.probability);
}

/**
 * Due cards, interleaved across topics (round-robin, likely topics first), with cards the student just
 * missed («لسه») pushed to the END of the session instead of coming straight back.
 */
export function dueCards(a: SavedAnalysis, today = new Date()): Card[] {
  const iso = toISODate(today);
  const due = cardsFor(a.result, a.extras?.lectures).filter((c) => (a.srs?.[c.id]?.due ?? iso) <= iso);
  const seen = (c: Card) => a.srs?.[c.id]?.seen ?? 0;
  const fresh = due.filter((c) => !seen(c) || toISODate(new Date(seen(c))) !== iso);
  const missedToday = due.filter((c) => !fresh.includes(c)).sort((x, y) => seen(x) - seen(y));
  const byTopic = new Map<string, Card[]>();
  for (const c of fresh) byTopic.set(c.topicId, [...(byTopic.get(c.topicId) ?? []), c]);
  const queues = [...byTopic.values()];
  const mixed: Card[] = [];
  for (let i = 0; mixed.length < fresh.length; i++) for (const q of queues) if (q[i]) mixed.push(q[i]);
  return [...mixed, ...missedToday];
}

export function review(a: SavedAnalysis, cardId: string, knew: boolean, today = new Date()): SavedAnalysis {
  const cur = a.srs?.[cardId]?.box ?? 1;
  const box = knew ? Math.min(5, cur + 1) : 1;
  const due = new Date(today.getFullYear(), today.getMonth(), today.getDate() + INTERVALS[box]);
  return { ...a, srs: { ...(a.srs ?? {}), [cardId]: { box, due: toISODate(due), seen: today.getTime() } } };
}

export function srsStats(a: SavedAnalysis) {
  const cards = cardsFor(a.result, a.extras?.lectures);
  const boxes = [0, 0, 0, 0, 0];
  for (const c of cards) boxes[(a.srs?.[c.id]?.box ?? 1) - 1]++;
  return { total: cards.length, mastered: boxes[3] + boxes[4], boxes };
}
