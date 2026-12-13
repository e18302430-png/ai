/**
 * «⚡ إجابات جاهزة»: the same first question, in the same batch and subject, answered instantly and free
 * from an earlier answer instead of calling the AI again. Only questions with no personal context are stored.
 */
import * as cloud from "../cloud.js";

/** Pure: a question reduced to what matters (Arabic letter variants, diacritics, punctuation, spacing). */
export function normQ(q: string): string {
  return q
    .toLowerCase()
    .replace(/[ً-ْٰـ]/g, "")
    .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}
/** Pure: worth caching — a real question, short enough to be generic, and no phone-number-like digits. */
export function cacheable(q: string): boolean {
  const n = normQ(q);
  return n.length >= 8 && n.length <= 300 && n.split(" ").length >= 2 && !/\d{7,}/.test(n.replace(/\s/g, ""));
}
export const cacheKey = (...parts: (string | null | undefined)[]) => parts.map((p) => normQ(p ?? "")).join("|").slice(0, 600);

export async function cacheGet(key: string, maxDays = 30): Promise<string | null> {
  if (!cloud.cloudMode) return null;
  try {
    const { data } = await cloud.admin!.from("ai_cache").select("answer,hits,created_at").eq("key", key).maybeSingle();
    const row = data as { answer: string; hits: number; created_at: string } | null;
    if (!row || Date.now() - new Date(row.created_at).getTime() > maxDays * 86_400_000) return null;
    void cloud.admin!.from("ai_cache").update({ hits: row.hits + 1 }).eq("key", key).then(() => {}, () => {});
    return row.answer;
  } catch {
    return null; // 0033 not run yet → no cache, the AI answers as before
  }
}
export async function cachePut(key: string, answer: string) {
  if (!cloud.cloudMode || answer.length < 40) return;
  await cloud.admin!.from("ai_cache").upsert({ key, answer: answer.slice(0, 12000), hits: 0, created_at: new Date().toISOString() }).then(() => {}, () => {});
}

/** «⚠️ الإجابة دي غلط»: a reported answer is never served again from the subject's brain. */
/** Drop one cached entry (a wrong lesson pack the student reported). */
export async function cacheDrop(key: string): Promise<void> {
  if (!cloud.cloudMode) return;
  await cloud.admin!.from("ai_cache").delete().eq("key", key).then(() => {}, () => {});
}

export async function forgetBrain(analysisId: string, answer: string): Promise<void> {
  if (!cloud.cloudMode || !analysisId || !answer.trim()) return;
  const head = answer.trim().slice(0, 120).replace(/[%_\\]/g, "_");
  const id = normQ(analysisId);
  for (const kind of ["bq", "bl"]) {
    await cloud.admin!.from("ai_cache").delete().like("key", `${kind}|${id}|%`).like("answer", `${head}%`).then(() => {}, () => {});
  }
}
