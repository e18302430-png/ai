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

const EXPLAIN = /(اشرح|إشرح|فهمني|فهّمني|وضحلي|وضّحلي|يعني (ايه|إيه)|explain|what is)/i;
const FILLER = new Set(["لي", "ليا", "لى", "me", "please"]);

/**
 * «اشرحلي قانون أوم»: the question is EXACTLY "explain <this topic>" — every word of the topic's name, an
 * explain verb, and nothing else. Only then is the topic's saved lesson the right answer (a practice
 * question, an example, a summary or a detail about it are different asks and go to the tutor).
 */
export function topicLessonAsk(a: AnalysisResult | null, question: string): RankedTopic | null {
  if (!a?.topics?.length || !EXPLAIN.test(question) || question.length > 120) return null;
  const q = words(question);
  let best: RankedTopic | null = null;
  let bestLen = 0;
  for (const t of a.topics) {
    const name = new Set(words(t.name));
    if (!name.size || ![...name].every((w) => q.includes(w))) continue;
    if (q.some((w) => !name.has(w) && !FILLER.has(w))) continue;
    if (name.size > bestLen) { best = t; bestLen = name.size; }
  }
  return best;
}

const TIER_AR: Record<string, string> = { very_likely: "🔥 الأكتر تكرارًا", likely: "⚡ محتمل", possible: "💤 احتمال أقل", unlikely: "💤 احتمال أقل" };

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
