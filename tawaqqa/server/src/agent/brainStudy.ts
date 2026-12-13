/**
 * «🧠 المخ بيذاكر»: the AI is used ONCE per material. After the analysis, the brain studies the most important
 * topics one by one (a short lesson, a worked example, a picture of the idea and 5 checked MCQs) and keeps them.
 * From then on every lesson, smart-board explanation and quiz on those topics is served from the brain with zero
 * AI and no quota.
 *
 * - Content-hash keys (ECC «content-hash-cache-pattern»): a pack is keyed by WHAT the topic is (subject, level,
 *   track, name, key points, language), not by the student, so every student with the same material reuses it.
 * - Selection (ECC «recsys-pipeline-architect»: source → filter → score → select): the analysis' topics, minus
 *   the ones already studied, ranked by exam probability; one per call so it fits a serverless request.
 * - Stored in «ai_cache» (0033) under "lp|", 180 days. No new table.
 */
import { createHash } from "node:crypto";
import type { AnalysisResult, RankedTopic, Stage } from "../schemas.js";
import { cacheDrop, cacheGet, cachePut } from "./aiCache.js";

/** How many topics the brain studies per material (paid / free). */
export const STUDY_TOPICS = { paid: 10, free: 3 } as const;
const DAYS = 180;

export function packKey(a: Pick<AnalysisResult, "meta" | "course_title">, t: Pick<RankedTopic, "name" | "key_points">, lang: string): string {
  const h = createHash("sha256")
    .update([a.meta?.subject || a.course_title || "", a.meta?.level ?? "", a.meta?.track ?? "", t.name, ...(t.key_points ?? []).slice(0, 6), lang].join("␞"))
    .digest("hex")
    .slice(0, 32);
  return `lp|${h}`;
}

/**
 * How important a topic is for the exam (pure): its predicted probability, plus how often the doctor already
 * asked it (repeats count most), the exams it showed up in, and whether the lecturer stressed it.
 */
export function importance(t: RankedTopic): number {
  return (t.probability ?? 0) + 0.15 * Math.min(t.times_asked ?? 0, 4) + 0.05 * Math.min(t.exams_seen ?? 0, 4) + (t.emphasis_evidence?.length ? 0.08 : 0);
}

/** The topics the brain studies, most important first (pure). */
export function studyList(a: AnalysisResult, max: number): RankedTopic[] {
  return [...(a.topics ?? [])]
    .filter((t) => t.name?.trim())
    .sort((x, y) => importance(y) - importance(x))
    .slice(0, max);
}

/**
 * The doctor's own questions on a topic from the uploaded past exams (pure, no AI), the most repeated first.
 * These are what the brain studies the topic around.
 */
export function askedOn(a: AnalysisResult, t: Pick<RankedTopic, "id">, n = 4): string[] {
  const seen = new Map<string, { text: string; count: number }>();
  for (const paper of a.examPapers ?? []) {
    for (const q of paper.questions ?? []) {
      if (!q.topic_ids?.includes(t.id)) continue;
      const text = (q.text || q.summary || "").replace(/\s+/g, " ").trim().slice(0, 220);
      if (!text) continue;
      const k = text.replace(/[^\p{L}\p{N}]+/gu, " ").trim().toLowerCase().slice(0, 80);
      const cur = seen.get(k);
      if (cur) cur.count++;
      else seen.set(k, { text, count: 1 });
    }
  }
  return [...seen.values()].sort((x, y) => y.count - x.count).slice(0, n).map((x) => (x.count > 1 ? `${x.text} (×${x.count})` : x.text));
}

export async function getPack(a: AnalysisResult, t: RankedTopic, lang: string): Promise<Stage | null> {
  const raw = await cacheGet(packKey(a, t, lang), DAYS);
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as Stage;
    return p && typeof p.explain === "string" && Array.isArray(p.questions) ? p : null;
  } catch {
    return null;
  }
}

/** The cache keeps ≤ 12000 chars: shrink a pack so its JSON always fits (a cut JSON would never parse). */
export function packJson(p: Stage): string {
  const q = { ...p, questions: p.questions.slice(0, 5) };
  let j = JSON.stringify(q);
  if (j.length <= 11500) return j;
  q.visual = { ...q.visual, rows: q.visual.rows.slice(0, 3), steps: q.visual.steps.slice(0, 4), pairs: q.visual.pairs.slice(0, 2), cards: q.visual.cards.slice(0, 3) };
  j = JSON.stringify(q);
  if (j.length <= 11500) return j;
  q.questions = q.questions.slice(0, 3).map((x) => ({ ...x, why: x.why.slice(0, 300), stem: x.stem.slice(0, 600) }));
  q.explain = q.explain.slice(0, 2500);
  q.example = q.example.slice(0, 800);
  return JSON.stringify(q).slice(0, 11900);
}

export async function putPack(a: AnalysisResult, t: RankedTopic, lang: string, p: Stage): Promise<void> {
  await cachePut(packKey(a, t, lang), packJson(p));
}

/** A student reported a lesson from the brain as wrong: forget that pack (for everyone) so it gets studied again. */
export async function forgetPack(a: AnalysisResult, answer: string): Promise<boolean> {
  const head = answer.trim().slice(0, 160);
  if (!head.startsWith("📋")) return false;
  for (const lang of ["ar", "en", "mixed"]) {
    for (const t of studyList(a, STUDY_TOPICS.paid)) {
      const p = await getPack(a, t, lang).catch(() => null);
      if (p && packToBoard(t, p, lang, askedOn(a, t)).slice(0, 160) === head) {
        await cacheDrop(packKey(a, t, lang));
        return true;
      }
    }
  }
  return false;
}

/** Which of the study topics are already in the brain. */
export async function studied(a: AnalysisResult, lang: string, max: number): Promise<{ topic: RankedTopic; ready: boolean }[]> {
  const list = studyList(a, max);
  const got = await Promise.all(list.map((t) => getPack(a, t, lang).catch(() => null)));
  return list.map((topic, i) => ({ topic, ready: !!got[i] }));
}

/**
 * Study the next topic (one AI call), or nothing when all are done.
 * `learn` is the generator (generateLevel in production, a stub in tests).
 */
export async function studyNext(
  a: AnalysisResult,
  lang: string,
  max: number,
  learn: (t: RankedTopic) => Promise<Stage>,
): Promise<{ studied: string | null; done: number; total: number }> {
  const state = await studied(a, lang, max);
  const next = state.find((s) => !s.ready);
  if (!next) return { studied: null, done: state.length, total: state.length };
  const pack = await learn(next.topic);
  await putPack(a, next.topic, lang, pack);
  return { studied: next.topic.name, done: state.filter((s) => s.ready).length + 1, total: state.length };
}

/**
 * A pack as a «📋 السبورة» answer — deterministic, zero AI: title, the lesson in short numbered lines, the
 * picture's steps, the example, the first question as the check question.
 */
export function packToBoard(t: Pick<RankedTopic, "name" | "key_points">, p: Stage, lang = "ar", asked: string[] = []): string {
  const ar = lang !== "en";
  const topic = t.name;
  const sentences = p.explain.split(/(?<=[.!؟?])\s+|\n+/).map((s) => s.trim()).filter(Boolean).slice(0, 6);
  const lines: string[] = [ar ? "📋 السبورة" : "📋 Board", `# ${topic}`];
  sentences.forEach((s, i) => lines.push(`${i + 1}. ${s}`));
  const v = p.visual;
  if (v?.kind === "steps" && v.steps?.length) v.steps.slice(0, 6).forEach((s, i) => lines.push(`${sentences.length + i + 1}. ${s}`));
  if (v?.kind === "compare" && v.rows?.length) v.rows.slice(0, 4).forEach((r) => lines.push(`- ${r.aspect}: ${v.left} ← ${r.left} · ${v.right} ← ${r.right}`));
  if (v?.kind === "analogy" && v.pairs?.length) v.pairs.slice(0, 3).forEach((x) => lines.push(`- ${x.idea} = ${x.like}`));
  if (v?.kind === "poster" && v.cards?.length) v.cards.slice(0, 4).forEach((c) => lines.push(`- ${c.name}: ${c.note}`));
  for (const q of asked.slice(0, 2)) lines.push(`⚠️ ${ar ? "الدكتور سأل فيها قبل كده: " : "The doctor asked: "}«${q}»`);
  if (p.example?.trim()) lines.push(`💡 ${ar ? "مثال: " : "Example: "}${p.example.trim()}`);
  const key = t.key_points?.[0]?.trim();
  if (key) lines.push(`✅ ${ar ? "الخلاصة: " : "Key point: "}${key}`);
  lines.push(ar ? `وجاهز تختبر نفسك في «${topic}»؟` : `Ready to test yourself on "${topic}"?`);
  return lines.join("\n");
}
