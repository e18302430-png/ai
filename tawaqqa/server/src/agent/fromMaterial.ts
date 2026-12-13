/**
 * «📖 من ملفاتك على طول»: when every AI is busy, the student still gets an instant answer built from what
 * the analysis already extracted from THEIR files (topics, key points, how it's asked, past-exam questions).
 * Zero tokens. It never invents: every line is copied from the stored analysis. The full AI answer still
 * follows through the queue.
 */
import type { AnalysisResult, RankedTopic } from "../schemas.js";

const STOP = new Set("في من على عن الى إلى الي ما هو هي ده دي دا اللي التي الذي و او أو ثم يا ايه إيه ليه ازاي إزاي يعني هل لو كان كانت مع بين كل اي أي عايز عاوز اشرح اشرحلي شرح فهمني افهم سؤال the a an of to in is what how why explain".split(/\s+/));

/** Arabic-insensitive words: no diacritics, one alef, ة→ه, ى→ي, «ال» dropped. */
export function words(s: string): string[] {
  return s.toLowerCase()
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
    .split(/[^\p{L}\p{N}]+/u)
    .map((w) => (w.length > 4 && w.startsWith("ال") ? w.slice(2) : w))
    .filter((w) => w.length > 1 && !STOP.has(w));
}

function score(q: Set<string>, t: RankedTopic): number {
  const hit = (text: string, weight: number) => words(text).reduce((n, w) => n + (q.has(w) ? weight : 0), 0);
  return hit(t.name, 4) + hit(t.chapter ?? "", 1.5) + t.key_points.reduce((n, k) => n + hit(k, 1), 0) + hit(t.why ?? "", 0.5);
}

/** The topic a question is about, when it clearly names one (score ≥ 4 = the topic's name is in it). */
export function bestTopic(a: AnalysisResult | null, question: string): { topic: RankedTopic; score: number } | null {
  if (!a?.topics?.length) return null;
  const q = new Set(words(question));
  if (!q.size) return null;
  let best: { topic: RankedTopic; score: number } | null = null;
  for (const t of a.topics) { const s = score(q, t); if (!best || s > best.score) best = { topic: t, score: s }; }
  return best && best.score >= 4 ? best : null;
}
/** «اشرحلي X» — a short question about a whole topic (its stored lesson answers it), not a specific detail. */
export const isTopicAsk = (question: string, hit: { score: number } | null) => !!hit && words(question).length <= 6;

const TIER_AR: Record<string, string> = { very_likely: "🔥 هييجي غالبًا", likely: "⚡ محتمل", possible: "💤 احتمال أقل", unlikely: "💤 احتمال أقل" };

/** The best-matching topics of the student's own analysis as a ready answer, or null when nothing matches. */
export function fromMaterial(a: AnalysisResult, question: string, lang = "ar"): string | null {
  const q = new Set(words(question));
  if (!q.size || !a?.topics?.length) return null;
  const ranked = a.topics.map((t) => ({ t, s: score(q, t) })).filter((x) => x.s >= 2).sort((x, y) => y.s - x.s);
  if (!ranked.length) return null;
  const top = ranked.slice(0, ranked.length > 1 && ranked[1].s >= ranked[0].s * 0.7 ? 2 : 1).map((x) => x.t);
  const ar = lang !== "en";
  const out: string[] = [ar ? "📖 **من ملفاتك على طول:**" : "📖 **Straight from your files:**"];
  for (const t of top) {
    out.push("", `### ${t.name}${ar ? ` · ${TIER_AR[t.tier] ?? ""}` : ""}`);
    if (t.key_points.length) {
      out.push(ar ? "**أهم النقط:**" : "**Key points:**");
      for (const k of t.key_points.slice(0, 6)) out.push(`- ${k}`);
    }
    if (t.likely_question_forms?.length) {
      out.push(ar ? "**ممكن ييجي إزاي:**" : "**How it may be asked:**");
      for (const f of t.likely_question_forms.slice(0, 3)) out.push(`- ${f}`);
    }
    if (t.why) out.push(`💡 ${t.why}`);
  }
  return out.join("\n");
}
