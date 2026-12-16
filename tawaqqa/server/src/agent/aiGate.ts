/**
 * «🚦 الدور»: the platform works only on the AI capacity it really has. When every provider is out (free
 * quotas spent, paid cap reached), a request is not left spinning: it is saved in ONE line. Everyone is served,
 * but subscribers go first (Ibrahim, 16 Dec: «الأولوية للمشتركين أو اللي هيشتركوا»), oldest first within each group, the student is told their number and roughly when the capacity comes back, and the
 * answer reaches them (Telegram + in the app) the moment their turn comes.
 */
import * as cloud from "../cloud.js";
import { chainConfigured, chainProviders, resting, restEnds } from "../ai-chain.js";
import { geminiConfigured, geminiHasQuota, nextReset } from "../ai-gemini.js";

/** Some AI can take a request right now. Nothing configured at all → «open» (never lock a dev/mock server). */
export function aiOpen(now = Date.now()): boolean {
  if (!chainConfigured() && !geminiConfigured()) return true;
  if (chainProviders().some((p) => !resting(p.name, now))) return true;
  return geminiConfigured() && geminiHasQuota(now);
}

/** Roughly when capacity comes back: the first provider whose rest ends, or Gemini's daily reset. */
export function reopenAt(now = Date.now()): number {
  if (aiOpen(now)) return now;
  const times = restEnds(now);
  if (geminiConfigured()) times.push(nextReset(now));
  const first = times.length ? Math.min(...times) : now + 3_600_000;
  return Math.max(first, now + 10 * 60_000);
}

/** «الساعة ١٠:٠٠ الصبح» in Cairo time (Arabic digits, morning/evening words). */
export function cairoClock(at: number, lang = "ar"): string {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "numeric", minute: "2-digit", hour12: false }).formatToParts(new Date(at));
  const h24 = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const m = parts.find((p) => p.type === "minute")?.value ?? "00";
  const h12 = h24 % 12 || 12;
  if (lang === "en") return `${h12}:${m} ${h24 < 12 ? "AM" : "PM"} (Cairo time)`;
  const part = h24 < 5 ? "بالليل" : h24 < 12 ? "الصبح" : h24 < 15 ? "الضهر" : h24 < 18 ? "العصر" : "بالليل";
  const ar = (s: string) => s.replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
  return `${ar(`${h12}:${m}`)} ${part}`;
}

/** Everyone waiting, questions and analyses together (the one line). */
export async function waiting(): Promise<number> {
  if (!cloud.cloudMode) return 0;
  const db = cloud.admin!;
  const [a, b] = await Promise.all([
    db.from("ai_queue").select("id", { count: "exact", head: true }).eq("status", "pending").then((r) => r.count ?? 0, () => 0),
    db.from("analysis_queue").select("id", { count: "exact", head: true }).eq("status", "pending").then((r) => r.count ?? 0, () => 0),
  ]);
  return a + b;
}

/** Students whose subscription is running now (paid_until in the future). */
export async function paidSet(uids: string[], now = Date.now()): Promise<Set<string>> {
  const paid = new Set<string>();
  const ids = [...new Set(uids)];
  if (!cloud.cloudMode || !ids.length) return paid;
  const { data } = await cloud.admin!.from("profiles").select("id,paid_until").in("id", ids).then((x) => x, () => ({ data: null }));
  for (const r of (data as { id: string; paid_until: string | null }[] | null) ?? []) if (r.paid_until && Date.parse(r.paid_until) > now) paid.add(r.id);
  return paid;
}

/** Subscribers first, then everyone else; the order inside each group is kept (oldest first). */
export const paidFirst = <T extends { user_id: string }>(rows: T[], paid: Set<string>): T[] =>
  [...rows.filter((r) => paid.has(r.user_id)), ...rows.filter((r) => !paid.has(r.user_id))];

/** A student's place in the line: a subscriber is behind the other subscribers only; everyone else behind all. */
async function placeInLine(uid: string, now = Date.now()): Promise<{ position: number; paid: boolean }> {
  if (!cloud.cloudMode) return { position: 1, paid: false };
  const db = cloud.admin!;
  const [a, b] = await Promise.all([
    db.from("ai_queue").select("user_id").eq("status", "pending").limit(1000).then((r) => (r.data as { user_id: string }[] | null) ?? [], () => []),
    db.from("analysis_queue").select("user_id").eq("status", "pending").limit(1000).then((r) => (r.data as { user_id: string }[] | null) ?? [], () => []),
  ]);
  const rows = [...a, ...b];
  const paid = await paidSet([uid, ...rows.map((r) => r.user_id)], now);
  const mine = paid.has(uid);
  const position = mine ? rows.filter((r) => paid.has(r.user_id)).length : rows.length;
  return { position: Math.max(1, position), paid: mine };
}

async function telegramLinked(uid: string): Promise<boolean> {
  if (!cloud.cloudMode) return false;
  const { data } = await cloud.admin!.from("telegram_links").select("user_id").eq("user_id", uid).is("opted_out_at", null).maybeSingle().then((x) => x, () => ({ data: null }));
  return !!data;
}

/** The message a student gets when their request joins the line (their number = who is ahead of them now). */
export function lineText(a: { lang?: string; position: number; at: number; telegram: boolean; open: boolean; paid?: boolean }): string {
  const lang = a.lang === "en" ? "en" : "ar";
  if (lang === "en") {
    return [
      "🔥 Tawaqqa is packed with students right now!",
      "Your request is saved and was NOT counted.",
      `🎟️ You are number ${a.position} in line.`,
      a.open ? "⏰ It should reach you within minutes." : `⏰ Capacity is back around ${cairoClock(a.at, "en")}.`,
      a.paid ? "⚡ You're a subscriber, so you're ahead of everyone who isn't." : "⚡ Subscribers go first in line. Subscribe (the whole term for 20 EGP) and you move ahead right away.",
      a.telegram ? "📲 You'll get it on Telegram the moment your turn comes." : "📲 Link Telegram from Settings and it reaches you the moment your turn comes.",
    ].join("\n");
  }
  const n = String(a.position).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
  return [
    "🔥 توقّع مليان طلاب دلوقتي!",
    "فيه ضغط رهيب من الطلاب في الوقت الحالي، وطلبك اتحفظ ومش اتحسب عليك.",
    `🎟️ مكانك محجوز: إنت رقم ${n} في الدور.`,
    a.paid
      ? "⚡ إنت مشترك، فإنت قبل كل اللي مش مشتركين في الدور."
      : "⚡ المشتركين ليهم الأولوية في الدور. اشترك (الترم كله بـ٢٠ جنيه) وتتقدم قدام على طول.",
    a.open ? "⏰ هيوصلك خلال دقايق." : `⏰ الطاقة بترجع حوالي الساعة ${cairoClock(a.at)} (بتوقيت القاهرة).`,
    a.telegram
      ? "📲 أول ما ييجي دورك هيوصلك على تليجرام في نفس الثانية. تقدر تقفل وتذاكر أو تنام."
      : "📲 فاضل خطوة واحدة: اربط تليجرام (من الزرار اللي فوق أو من «الإعدادات»)، والإجابة توصلك في نفس الثانية اللي ييجي فيها دورك، حتى لو المنصة مقفولة.\n⚠️ من غير تليجرام هتفضل تفتح المنصة كل شوية تشوف دورك جه ولا لسه.",
  ].join("\n");
}

/** Called right after a request joined the line. */
export async function lineNote(uid: string, lang = "ar", now = Date.now()): Promise<string> {
  const [place, telegram] = await Promise.all([placeInLine(uid, now).catch(() => ({ position: 1, paid: false })), telegramLinked(uid).catch(() => false)]);
  return lineText({ lang, position: place.position, paid: place.paid, at: reopenAt(now), telegram, open: aiOpen(now) });
}

/** Public status for the app's banner (no personal data). */
export async function gateStatus(now = Date.now()) {
  const open = aiOpen(now);
  return { open, reopenAt: open ? null : new Date(reopenAt(now)).toISOString(), reopenText: open ? null : cairoClock(reopenAt(now)), waiting: await waiting().catch(() => 0) };
}

/** Tells the admins once when the platform closes («🚦») and once when it opens again. */
export async function watchGate(tell: (ev: { subject: string; text: string }) => Promise<unknown>, now = Date.now()): Promise<"closed" | "opened" | null> {
  if (!cloud.cloudMode) return null;
  const db = cloud.admin!;
  const open = aiOpen(now);
  const { data } = await db.from("app_meta").select("value").eq("key", "ai_gate").maybeSingle().then((x) => x, () => ({ data: null }));
  let was: { open?: boolean } = {};
  try { was = data ? JSON.parse((data as { value: string }).value) : {}; } catch { /* first run */ }
  if (was.open === open || (was.open === undefined && open)) {
    if (was.open === undefined) await db.from("app_meta").upsert({ key: "ai_gate", value: JSON.stringify({ open, at: new Date(now).toISOString() }), updated_at: new Date(now).toISOString() }).then(() => {}, () => {});
    return null;
  }
  await db.from("app_meta").upsert({ key: "ai_gate", value: JSON.stringify({ open, at: new Date(now).toISOString() }), updated_at: new Date(now).toISOString() }).then(() => {}, () => {});
  const n = await waiting().catch(() => 0);
  if (open) await tell({ subject: "🟢 توقّع فتح تاني", text: `🟢 الذكاء الاصطناعي رجع يشتغل، والدور بيتخدم بالترتيب دلوقتي (${n} طلب مستنيين).` }).catch(() => {});
  else await tell({ subject: "🚦 توقّع اتقفل مؤقتًا", text: `🚦 رصيد الذكاء الاصطناعي خلص عند كل المزوّدين. الطلبات الجديدة بتتحفظ بالدور (${n} مستنيين دلوقتي)، والطاقة بترجع حوالي الساعة ${cairoClock(reopenAt(now))}.` }).catch(() => {});
  return open ? "opened" : "closed";
}
