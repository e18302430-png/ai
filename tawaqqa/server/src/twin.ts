/**
 * Ch.8 «🧬 صورة الطالب» — one read-model of where a student stands, built from what is already saved on
 * their analyses (mastery 0/1/2 per topic, the mistakes notebook, exam dates). No new table, no AI, read-only.
 * First consumer: the admin's student page (support answers «هو واقف فين؟» in one look).
 */
type Topic = { id: string; name: string; probability?: number };
export interface TwinRow {
  id: string; subject: string; exam_date: string | null; created_at: string;
  topics: Topic[] | null; mastery: Record<string, number> | null; mistakes: { topicId: string; box: number }[] | null;
}
export interface TwinSubject {
  analysisId: string; subject: string; examInDays: number | null;
  /** Share of the exam weight the student has studied (mastery 2 = 1, 1 = ½), 0–100. A study index, not a mark. */
  readiness: number;
  counts: { new: number; learning: number; mastered: number };
  /** The likeliest topics not mastered yet, likeliest first. */
  weakest: string[];
  openMistakes: number;
}
export interface Twin { subjects: TwinSubject[]; total: { topics: number; mastered: number; openMistakes: number }; nextExam: { subject: string; days: number } | null }

const DAY = 86_400_000;
export function buildTwin(rows: TwinRow[], now = new Date()): Twin {
  // Newest analysis per subject.
  const latest = new Map<string, TwinRow>();
  for (const r of rows) { const c = latest.get(r.subject); if (!c || r.created_at > c.created_at) latest.set(r.subject, r); }
  const subjects = [...latest.values()].map((r): TwinSubject => {
    const topics = [...(r.topics ?? [])].sort((a, b) => (b.probability ?? 0) - (a.probability ?? 0));
    const m = r.mastery ?? {};
    const lvl = (t: Topic) => Math.max(0, Math.min(2, Number(m[t.id] ?? 0) || 0));
    const weight = topics.reduce((s, t) => s + (t.probability ?? 0.5), 0) || 1;
    const got = topics.reduce((s, t) => s + (t.probability ?? 0.5) * (lvl(t) / 2), 0);
    const exam = r.exam_date ? new Date(`${r.exam_date}T09:00:00+02:00`).getTime() : NaN;
    return {
      analysisId: r.id, subject: r.subject,
      examInDays: Number.isFinite(exam) && exam > now.getTime() ? Math.ceil((exam - now.getTime()) / DAY) : null,
      readiness: topics.length ? Math.round((got / weight) * 100) : 0,
      counts: { new: topics.filter((t) => lvl(t) === 0).length, learning: topics.filter((t) => lvl(t) === 1).length, mastered: topics.filter((t) => lvl(t) === 2).length },
      weakest: topics.filter((t) => lvl(t) < 2).slice(0, 3).map((t) => t.name),
      openMistakes: (r.mistakes ?? []).filter((x) => (x?.box ?? 0) < 4).length,
    };
  }).sort((a, b) => (a.examInDays ?? 1e9) - (b.examInDays ?? 1e9) || a.subject.localeCompare(b.subject));
  const next = subjects.find((s) => s.examInDays !== null);
  return {
    subjects,
    total: { topics: subjects.reduce((n, s) => n + s.counts.new + s.counts.learning + s.counts.mastered, 0), mastered: subjects.reduce((n, s) => n + s.counts.mastered, 0), openMistakes: subjects.reduce((n, s) => n + s.openMistakes, 0) },
    nextExam: next ? { subject: next.subject, days: next.examInDays! } : null,
  };
}
