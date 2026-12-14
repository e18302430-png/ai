/**
 * «⏳ مراحل التحليل الحقيقية»: what the server says it really did → what the waiting student sees.
 * No made-up percentage: the step list is fixed, the current step and the «part k of n» come from the server.
 */
export interface ServerProgress {
  stage: "received" | "extracting" | "first_part" | "remaining" | "exercises" | "done" | "queued" | "failed" | null;
  part?: number | null;
  parts?: number | null;
  topics?: string[];
  /** Seconds since the server received the material (real). */
  elapsed?: number;
  /** «🔁 محاولة رقم N» from the retry queue. */
  attempt?: number | null;
}

export const REAL_STAGES_AR = [
  "📥 تم استلام المادة",
  "🔎 جارٍ استخراج المحتوى…",
  "✅ أول جزء اتقرا — مواضيعه ظاهرة تحت",
  "📚 جارٍ تحليل بقية الفصول…",
  "📝 جارٍ إعداد التدريبات…",
  "🎉 اكتمل التحليل",
];
export const REAL_STAGES_EN = [
  "📥 Material received",
  "🔎 Extracting the content…",
  "✅ First part read — its topics are below",
  "📚 Analysing the remaining chapters…",
  "📝 Preparing the exercises…",
  "🎉 Analysis complete",
];
const INDEX: Record<string, number> = { received: 0, extracting: 1, first_part: 2, remaining: 3, exercises: 4, done: 5 };

export interface StageView {
  index: number;
  labels: string[];
  /** «الجزء 3 من 7» while a long book is read in parts. */
  detail: string | null;
  topics: { name: string; weight: number }[];
  topicsNote: string | null;
  /** The analysis left the live run: it waits in «⏳ طابور التحليل» (retried automatically) or failed. */
  ended: "queued" | "failed" | null;
}

/** null = the server knows nothing about this job yet (old server, local mode): keep the calm default wording. */
export function stageView(p: ServerProgress | null, ar: boolean): StageView | null {
  if (!p?.stage) return null;
  const labels = (ar ? REAL_STAGES_AR : REAL_STAGES_EN).slice();
  if (p.stage === "queued" || p.stage === "failed") return { index: 1, labels, detail: null, topics: [], topicsNote: null, ended: p.stage };
  let index = INDEX[p.stage] ?? 0;
  // Short material is read in one go: there is no «first part» / «remaining chapters» — those steps are done together.
  const parts = p.parts ?? 0;
  const detail = parts > 1 && p.part != null && (p.stage === "extracting" || p.stage === "first_part" || p.stage === "remaining")
    ? (ar ? `قرينا ${p.part} من ${parts} أجزاء` : `${p.part} of ${parts} parts read`)
    : null;
  // A retry from the queue starts at «received» again: say it continues, so it never looks like a restart from zero.
  const retry = (p.attempt ?? 0) > 1 && index <= 3
    ? (ar ? `🔁 المحاولة رقم ${p.attempt}: بنكمّل من مكان ما وقفنا — اللي اتقرا قبل كده محفوظ ومش بيتقرا تاني` : `🔁 Attempt ${p.attempt}: continuing where it stopped — what was read is kept`)
    : null;
  if (p.stage === "remaining" && parts > 0 && (p.part ?? 0) >= parts) index = 3;
  const names = (p.topics ?? []).filter(Boolean).slice(0, 5);
  // Before the exercises the topics are «found so far» (no order); from «exercises» on they are ranked.
  const ranked = index >= 4;
  const topics = names.map((name, i) => ({ name, weight: ranked ? Math.max(0.2, 1 - i * 0.18) : 0.6 }));
  const topicsNote = !names.length ? null : ranked ? (ar ? "مرتّبة: الأعلى = الأهم" : "ranked: top = most likely") : (ar ? "مواضيع لقيناها لحد دلوقتي" : "topics found so far");
  return { index, labels, detail: retry ? (detail ? `${detail} · ${retry}` : retry) : detail, topics, topicsNote, ended: null };
}
