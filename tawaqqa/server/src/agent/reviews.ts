import * as cloud from "../cloud.js";

/**
 * «⭐ آراء المشتركين» — real words from real students, nothing invented.
 * Students who really used it (an analysis) or paid rate توقّع from Home; with their consent a 4–5★ review shows at once
 * on the landing page and the payment page with a «✅ مشترك» badge. 1–3★ goes to the team only.
 */
export const REVIEW_SUBJECT = "اشتراك توقّع";

export interface Testimonial { id: string; first_name: string; subject: string; rating: number; topics_hit: number | null; comment: string | null; subscriber: boolean }
interface FeedbackRow { id: string; user_id: string; subject: string; rating: number; topics_hit: number | null; comment: string | null; created_at: string }

/** Subscribers first (they paid, so they're the proof that matters), then newest; only reviews with words. */
export function pickTestimonials(rows: FeedbackRow[], names: Map<string, string>, subscribers: Set<string>, max = 12): Testimonial[] {
  const seen = new Set<string>();
  return rows
    .filter((r) => (r.comment ?? "").trim().length >= 5)
    .sort((a, b) => Number(subscribers.has(b.user_id)) - Number(subscribers.has(a.user_id)) || b.created_at.localeCompare(a.created_at))
    .filter((r) => (seen.has(r.user_id) ? false : (seen.add(r.user_id), true))) // one voice per student
    .slice(0, max)
    .map((r) => ({
      id: r.id, first_name: (names.get(r.user_id) ?? "").split(/\s+/)[0] || "طالب", subject: r.subject, rating: r.rating,
      topics_hit: r.topics_hit, comment: r.comment, subscriber: subscribers.has(r.user_id),
    }));
}

export interface ReviewStats { count: number; avg: number }
let cache: { at: number; v: Testimonial[]; stats: ReviewStats } | null = null;
/** Real average of every published rating (not only the ones with words). */
export function reviewStats(rows: { rating: number }[]): ReviewStats {
  const n = rows.length;
  return { count: n, avg: n ? Math.round((rows.reduce((a, r) => a + r.rating, 0) / n) * 10) / 10 : 0 };
}
export async function publicReviews(): Promise<{ items: Testimonial[]; stats: ReviewStats }> {
  await testimonials();
  return { items: cache!.v, stats: cache!.stats };
}
export async function testimonials(): Promise<Testimonial[]> {
  if (cache && Date.now() - cache.at < 120_000) return cache.v;
  const db = cloud.admin!;
  const { data, error } = await db.from("exam_feedback").select("id,user_id,subject,rating,topics_hit,comment,created_at").eq("approved", true).eq("public_ok", true).order("created_at", { ascending: false }).limit(300);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as FeedbackRow[];
  const ids = [...new Set(rows.map((r) => r.user_id))];
  const [{ data: profs }, { data: pays }] = ids.length
    ? await Promise.all([
      db.from("profiles").select("id,full_name").in("id", ids),
      db.from("payments").select("user_id").eq("status", "approved").in("user_id", ids),
    ])
    : [{ data: [] }, { data: [] }];
  const names = new Map(((profs ?? []) as { id: string; full_name: string | null }[]).map((p) => [p.id, p.full_name ?? ""]));
  const subs = new Set(((pays ?? []) as { user_id: string }[]).map((p) => p.user_id));
  cache = { at: Date.now(), v: pickTestimonials(rows, names, subs, 24), stats: reviewStats(rows) };
  return cache.v;
}

/** Can this student review now? Only after really using توقّع (an analysis) or paying; once. */
export async function reviewState(uid: string): Promise<{ eligible: boolean; done: boolean; subscriber: boolean }> {
  const db = cloud.admin!;
  const [{ count: paid }, { count: used }, { count: mine }] = await Promise.all([
    db.from("payments").select("id", { count: "exact", head: true }).eq("user_id", uid).eq("status", "approved"),
    db.from("analyses").select("id", { count: "exact", head: true }).eq("user_id", uid),
    db.from("exam_feedback").select("id", { count: "exact", head: true }).eq("user_id", uid).eq("subject", REVIEW_SUBJECT),
  ]);
  return { eligible: (paid ?? 0) > 0 || (used ?? 0) > 0, done: (mine ?? 0) > 0, subscriber: (paid ?? 0) > 0 };
}

export async function saveReview(uid: string, r: { rating: number; comment: string; public_ok: boolean }): Promise<{ ok: boolean; published: boolean; error?: string }> {
  const st = await reviewState(uid);
  if (!st.eligible) return { ok: false, published: false, error: "not_eligible" };
  if (st.done) return { ok: false, published: false, error: "already" };
  const comment = r.comment.trim().slice(0, 600);
  // Auto-publish only real subscribers' words with no links/numbers; everything else waits for an admin.
  const published = r.public_ok && r.rating >= 4 && comment.length >= 5 && st.subscriber && !/(https?:|www\.|\d{8,}|@)/i.test(comment);
  const { error } = await cloud.admin!.from("exam_feedback").insert({
    user_id: uid, analysis_id: null, subject: REVIEW_SUBJECT, rating: r.rating, topics_hit: null,
    comment: comment || null, public_ok: r.public_ok, approved: published,
  });
  if (error) return { ok: false, published: false, error: error.message.slice(0, 160) };
  if (published) cache = null;
  return { ok: true, published };
}
