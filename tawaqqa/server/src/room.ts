/**
 * «💬 أوضة الدفعة»: anonymous rooms. One room per batch (uni: university + faculty + year; school: system + track)
 * and one for everybody. Students never get each other's ids: each author shows as a nickname derived from
 * HMAC(room, user), stable inside a room (so a thread reads naturally) and unlinkable across rooms.
 */
import { createHmac } from "node:crypto";

export type Scope = "batch" | "all";

/** The room key for a profile's track, or null when the track is incomplete (then only «الكل» is open). */
export function roomKey(track: string | null | undefined, scope: Scope): string | null {
  if (scope === "all") return "all";
  const p = (track ?? "").split("|");
  const safe = (x: string | undefined) => (x ?? "").replace(/[^A-Za-z0-9_-]/g, "");
  if (p[0] === "uni" && safe(p[2]) && safe(p[3])) return `uni|${safe(p[2])}|${safe(p[3])}|${Number(p[4]) || 1}`;
  if (p[0] === "school" && (p[1] === "thanaweya" || p[1] === "azhar") && safe(p[2])) return `school|${p[1]}|${safe(p[2])}`;
  return null;
}

const ANIMALS: [string, string][] = [
  ["🦊", "ثعلب"], ["🦁", "أسد"], ["🐼", "باندا"], ["🦉", "بومة"], ["🐬", "دولفين"], ["🦅", "صقر"], ["🐢", "سلحفاة"], ["🐝", "نحلة"],
  ["🦒", "زرافة"], ["🐘", "فيل"], ["🐧", "بطريق"], ["🦋", "فراشة"], ["🐺", "ذئب"], ["🐯", "نمر"], ["🦜", "ببغاء"], ["🐿️", "سنجاب"],
  ["🐨", "كوالا"], ["🦌", "غزال"], ["🐳", "حوت"], ["🦩", "فلامنجو"], ["🐫", "جمل"], ["🦔", "قنفذ"], ["🐙", "أخطبوط"], ["🦭", "فقمة"],
];
const secret = () => process.env.ROOM_SECRET || process.env.CRON_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "dev-secret";

/** «🦊 ثعلب 27» — the same student is the same nickname in one room, a different one in another. */
export function alias(room: string, uid: string | null): { name: string; emoji: string } {
  if (!uid) return { name: "توقّع", emoji: "🤖" };
  const h = createHmac("sha256", secret()).update(`room:${room}:${uid}`).digest();
  const [emoji, name] = ANIMALS[h[0] % ANIMALS.length];
  return { emoji, name: `${name} ${10 + (h.readUInt16BE(1) % 90)}` };
}

/**
 * What a room never carries, checked before anything is saved:
 * - contact details (phones, emails, links, @handles): keeps everyone anonymous and stops scams/selling;
 * - «exam leaks»: we never trade or imply leaked exams;
 * - insults (a short list; reports hide the rest).
 */
const PHONE = /(?:\+?2)?0?1[0125][\s.-]?\d{3,4}[\s.-]?\d{4}|\d{9,}/;
const ARABIC_DIGITS = /[٠-٩]/g;
const LINK = /https?:\/\/|www\.|\.(?:com|net|org|me|io|ly|link)\b|t\.me|wa\.me|chat\.whatsapp|@[A-Za-z0-9_]{3,}|[\w.+-]+@[\w-]+\.\w+/i;
const LEAK = /(?:تسري?ب|مسرّ?ب|متسرّ?ب|leak(?:ed)?|هبيع|للبيع)/i;
const RUDE = /(?:\bكس\b|\bعرص|خول|متناك|شرموط|يلعن\s*(?:أبو|ابو|دين)|\bwtf\b|fuck|bitch)/i;

export type Refusal = "contact" | "leak" | "rude" | "short" | "long";
export function moderate(text: string, max = 1200): { ok: true; text: string } | { ok: false; why: Refusal } {
  const clean = text.replace(/[​-‏‪-‮⁦-⁩]/g, "").replace(/\n{3,}/g, "\n\n").trim();
  if (clean.length < 3) return { ok: false, why: "short" };
  if (clean.length > max) return { ok: false, why: "long" };
  const western = clean.replace(ARABIC_DIGITS, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  if (PHONE.test(western.replace(/(?<=\d)[\s.-](?=\d)/g, "")) || LINK.test(western)) return { ok: false, why: "contact" };
  if (LEAK.test(clean)) return { ok: false, why: "leak" };
  if (RUDE.test(clean)) return { ok: false, why: "rude" };
  return { ok: true, text: clean };
}

/** Three reports from different students hide a post/reply until an admin looks. */
export const HIDE_AT = 3;

/** «🔥 الأكتر سؤالًا في دفعتك»: subjects by number of questions this week. */
export function hotSubjects(posts: { subject: string; created_at: string }[], now: Date, top = 5): { subject: string; n: number }[] {
  const since = now.getTime() - 7 * 86_400_000;
  const counts = new Map<string, { subject: string; n: number }>();
  for (const p of posts) {
    const s = p.subject.trim();
    if (!s || new Date(p.created_at).getTime() < since) continue;
    const k = s.toLowerCase();
    const c = counts.get(k) ?? { subject: s, n: 0 };
    c.n++;
    counts.set(k, c);
  }
  return [...counts.values()].sort((a, b) => b.n - a.n).slice(0, top);
}

/**
 * 🏅 Helper points (pure): 2 per answer, +1 per «👍 مفيد» it got, +5 when the asker picked it as the solution.
 * Asking never scores (so nobody farms points by posting), and the AI's replies (user_id null) never count.
 */
export function heroPoints(posts: { id: string; user_id: string; solved: string | null }[], replies: { id: string; post_id: string; user_id: string | null; votes: number }[]) {
  const owner = new Map(posts.map((p) => [p.id, p.user_id]));
  const best = new Set(posts.map((p) => p.solved).filter(Boolean) as string[]);
  const pts = new Map<string, number>();
  for (const r of replies) {
    if (!r.user_id || owner.get(r.post_id) === r.user_id) continue; // answering your own question doesn't count
    pts.set(r.user_id, (pts.get(r.user_id) ?? 0) + 2 + Math.max(0, r.votes) + (best.has(r.id) ? 5 : 0));
  }
  return [...pts].map(([uid, points]) => ({ uid, points })).sort((a, b) => b.points - a.points);
}
