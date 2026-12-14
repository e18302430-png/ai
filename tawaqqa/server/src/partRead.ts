/**
 * «📖 القراية على أجزاء» — when the strong Gemini models have used today's free quota, a long subject (a book,
 * a full term of lectures) fits NO free provider in one call (Groq ~24k characters, most others 40–90k): the
 * single «read everything» call used to wait out the 280 s budget and the analysis was cancelled and refunded.
 *
 * Instead the material is cut at lesson/chapter headings into parts that each fit a free provider; every part
 * is read on its own and remembered by its content the moment it is done (a checkpoint), so a retry from
 * «⏳ طابور التحليل» only reads the parts that are still missing. Past exams are read last, against the full
 * list of topics found in the parts, so each question still points at the right lesson. Pure helpers here;
 * the AI calls live in engine.ts.
 */
import { sections } from "./agent/materialBrain.js";
import type { ExtractionOut } from "./schemas.js";
import type { z } from "zod";

type Ex = z.infer<typeof ExtractionOut>;
type Topic = Ex["topics"][number];

/** Characters of material per part: fits Groq/GitHub Models (24k) with the prompt around it. */
export const PART_CHARS = 18_000;
/** Most parts one analysis reads (≈ 290k characters, a long book); the rest is reported, never silently dropped. */
export const MAX_PARTS = 16;

/**
 * Cuts text into parts of at most `max` characters, at lesson/chapter headings first, then at blank lines,
 * then at line ends (never mid-word unless a single line is longer than a part).
 */
export function splitParts(text: string, max = PART_CHARS): string[] {
  const clean = text.replace(/\r/g, "").trim();
  if (!clean) return [];
  if (clean.length <= max) return [clean];
  const units: string[] = [];
  const secs = sections(clean);
  for (const s of secs.length ? secs : [{ heading: "", body: clean }]) {
    const block = `${s.heading ? `${s.heading}\n` : ""}${s.body}`.trim();
    if (!block) continue;
    if (block.length <= max) { units.push(block); continue; }
    // A long lesson: blank-line paragraphs, then lines, then a hard cut.
    for (const para of block.split(/\n\s*\n/)) {
      if (para.length <= max) { units.push(para); continue; }
      let cur = "";
      for (const line of para.split("\n")) {
        if (line.length > max) {
          if (cur) { units.push(cur); cur = ""; }
          for (let i = 0; i < line.length; i += max) units.push(line.slice(i, i + max));
        } else if (cur.length + line.length + 1 > max) { units.push(cur); cur = line; }
        else cur = cur ? `${cur}\n${line}` : line;
      }
      if (cur) units.push(cur);
    }
  }
  // Pack small units together up to `max`.
  const parts: string[] = [];
  let cur = "";
  for (const u of units) {
    if (cur && cur.length + u.length + 2 > max) { parts.push(cur); cur = u; }
    else cur = cur ? `${cur}\n\n${u}` : u;
  }
  if (cur) parts.push(cur);
  return parts;
}

const key = (s: string) => s.normalize("NFKC").replace(/[ًٌٍَُِّْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
  .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const uniq = (xs: string[], n: number) => [...new Map(xs.filter((x) => x?.trim()).map((x) => [key(x), x])).values()].slice(0, n);

/**
 * Joins the readings of the material parts and of the past-exam part into one extraction: topics with the same
 * name (spelling-normalised) become one, ids are renumbered t1…tn, every question keeps pointing at its topic.
 * `examParts` are read with the merged topic ids already given to them, so their ids are mostly those; any new
 * topic they add is merged by name like the rest (and adds no coverage: coverage comes from the material).
 */
export function mergeParts(material: Ex[], examParts: Ex[] = []): Ex {
  const all = [...material, ...examParts];
  if (!all.length) throw new Error("no parts");
  const byName = new Map<string, Topic & { weight: number }>();
  const idMap: Map<string, string>[] = all.map(() => new Map());
  const order: string[] = [];
  all.forEach((part, pi) => {
    const fromExam = pi >= material.length;
    for (const t of part.topics) {
      const k = key(t.name) || `${pi}:${t.id}`;
      const w = fromExam ? 0 : Math.max(0, Number(t.coverage) || 0);
      const had = byName.get(k);
      if (!had) {
        byName.set(k, { ...t, key_points: uniq(t.key_points, 6), emphasis_evidence: uniq(t.emphasis_evidence, 3), weight: w });
        order.push(k);
      } else {
        had.emphasis = Math.max(had.emphasis, t.emphasis);
        had.key_points = uniq([...had.key_points, ...t.key_points], 6);
        had.emphasis_evidence = uniq([...had.emphasis_evidence, ...t.emphasis_evidence], 3);
        had.chapter ||= t.chapter;
        had.weight += w;
      }
      idMap[pi].set(t.id, k);
    }
  });
  // Coverage: each part's shares are weighted by that part's size in topics, then renormalised to sum 1.
  const total = order.reduce((n, k) => n + byName.get(k)!.weight, 0);
  const newId = new Map(order.map((k, i) => [k, `t${i + 1}`]));
  const topics: Topic[] = order.map((k) => {
    const { weight, ...t } = byName.get(k)!;
    return { ...t, id: newId.get(k)!, coverage: total > 0 ? weight / total : 1 / order.length };
  });
  // The exam part was told the merged ids («t1»…); an id it invented resolves by its own topic's name.
  const finalIds = new Set(topics.map((t) => t.id));
  const resolve = (pi: number, id: string) => {
    const k = idMap[pi].get(id);
    if (k) return newId.get(k)!;
    return finalIds.has(id) ? id : null;
  };
  const past_exams = all.flatMap((part, pi) => part.past_exams.map((e) => ({
    ...e,
    questions: e.questions.map((q) => ({ ...q, topic_ids: [...new Set(q.topic_ids.map((id) => resolve(pi, id)).filter((x): x is string => !!x))] })),
  })));
  const files = [...new Map(all.flatMap((p) => p.files ?? []).map((f) => [f.index, f])).values()].sort((a, b) => a.index - b.index);
  const lang = (() => {
    const n = { ar: 0, en: 0, mixed: 0 };
    material.forEach((p) => { n[p.detected_language] += p.topics.length || 1; });
    if (!material.length) return examParts[0].detected_language;
    return (Object.entries(n).sort((a, b) => b[1] - a[1])[0][0]) as Ex["detected_language"];
  })();
  return {
    course_title: all.find((p) => p.course_title.trim())?.course_title ?? "",
    detected_language: lang,
    topics,
    past_exams,
    files,
    examiner_style: (examParts.find((p) => p.past_exams.length) ?? all[0]).examiner_style,
  };
}
