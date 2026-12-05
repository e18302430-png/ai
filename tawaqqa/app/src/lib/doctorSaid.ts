import type { DoctorSaid, LectureResult, SavedAnalysis } from "./types";

type Lecture = LectureResult & { id: string; created_at: string };
type Topic = { id: string; name: string };

const norm = (s: string) =>
  s.toLowerCase().replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
const STOP = new Set(["ال", "في", "من", "على", "عن", "مع", "و", "ده", "دي", "the", "of", "and", "in", "a", "to", "is", "مهم", "جدا", "important"]);
const tokens = (s: string) => new Set(norm(s).split(" ").map((w) => w.replace(/^(?:وال|بال|لل|ال)/, "")).filter((w) => w.length > 2 && !STOP.has(w)));

/** Device-side fallback when the server didn't tag a moment: best word overlap with a topic name. */
export function matchTopic(text: string, topics: Topic[]): string | null {
  const a = tokens(text);
  if (!a.size) return null;
  let best: { id: string; score: number } | null = null;
  for (const t of topics) {
    const b = tokens(t.name);
    if (!b.size) continue;
    let hit = 0;
    for (const w of b) if (a.has(w) || [...a].some((x) => x.length > 4 && (x.includes(w) || w.includes(x)))) hit++;
    const score = hit / b.size;
    if (hit > 0 && score >= 0.5 && (!best || score > best.score)) best = { id: t.id, score };
  }
  return best?.id ?? null;
}

/** Merge every lecture's emphasis moments into one index: same point said twice → count 2 (a stronger signal). */
export function buildDoctorSaid(lectures: Lecture[], topics: Topic[]): DoctorSaid[] {
  const ids = new Set(topics.map((t) => t.id));
  const byKey = new Map<string, DoctorSaid>();
  // Oldest first, so «last» ends up as the most recent lecture.
  for (const l of [...lectures].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    for (const e of l.notes.emphasis ?? []) {
      const point = (e.point || e.quote || "").trim();
      if (!point) continue;
      const tagged = e.topic_id && ids.has(e.topic_id) ? e.topic_id : null;
      const topicId = tagged ?? matchTopic(`${e.point} ${e.quote}`, topics);
      // Moments about the same topic merge; untied ones merge by their wording.
      const key = topicId ? `t:${topicId}` : `p:${norm(point).slice(0, 60)}`;
      const quote = { quote: (e.quote || point).slice(0, 200), time: e.time ?? "", lectureId: l.id, title: l.notes.title || "" };
      const cur = byKey.get(key);
      if (cur) {
        cur.count++;
        cur.last = l.created_at;
        cur.quotes = [quote, ...cur.quotes].slice(0, 3);
      } else byKey.set(key, { key, topicId, point: point.slice(0, 160), quotes: [quote], count: 1, last: l.created_at });
    }
  }
  return [...byKey.values()].sort((a, b) => b.count - a.count || b.last.localeCompare(a.last)).slice(0, 80);
}

const cache = new WeakMap<object, DoctorSaid[]>();
/** The saved index, or (for lectures saved before it existed) one built on the fly. */
export function doctorSaidOf(item: SavedAnalysis): DoctorSaid[] {
  if (item.extras?.doctorSaid) return item.extras.doctorSaid;
  const lectures = item.extras?.lectures;
  if (!lectures?.length) return [];
  let ds = cache.get(lectures);
  if (!ds) cache.set(lectures, (ds = buildDoctorSaid(lectures, item.result.topics.map((t) => ({ id: t.id, name: t.name })))));
  return ds;
}

/** The doctor's emphasis on one topic (null if he never stressed it). */
export function doctorOn(item: SavedAnalysis, topicId: string): DoctorSaid | null {
  return doctorSaidOf(item).find((d) => d.topicId === topicId) ?? null;
}

/** Plan/ordering boost: capped, because some doctors call everything «مهم». */
export const boostOf = (d: DoctorSaid | null | undefined) => (d ? 0.15 * Math.min(d.count, 3) : 0);

/** The ONE way a lecture joins a subject: save it, trim the heavy transcript, rebuild the «مهم» index. */
export function attachLecture(item: SavedAnalysis, r: LectureResult): { item: SavedAnalysis; found: number } {
  const entry: Lecture = {
    ...r,
    id: crypto.randomUUID(),
    created_at: new Date().toISOString(),
    ...(r.transcript ? { transcript: { ...r.transcript, segments: r.transcript.segments.slice(0, 600) } } : {}),
  };
  const lectures = [entry, ...(item.extras?.lectures ?? [])].slice(0, 30);
  const topics = item.result.topics.map((t) => ({ id: t.id, name: t.name }));
  const doctorSaid = buildDoctorSaid(lectures, topics);
  return { item: { ...item, extras: { ...(item.extras ?? {}), lectures, doctorSaid } }, found: (r.notes.emphasis ?? []).length };
}

/** Topics for the lecture request (the server ties each «مهم» to one of them). */
export const topicsFor = (item: SavedAnalysis | undefined) => item?.result.topics.slice(0, 40).map((t) => ({ id: t.id, name: t.name.slice(0, 200) }));
