/**
 * «الأوتوماتيك» — the platform runs itself; the admin only taps.
 *  - New payment → every admin linked on Telegram gets the receipt + ✅/❌ buttons (one tap activates).
 *  - Approve/reject (panel or Telegram) → the student hears it on Telegram right away (plus the email).
 *  - Daily admin report on Telegram: students, analyses, money, what needs you.
 *  - Subscription ending in ≤ 3 days → a friendly renewal reminder to the student.
 * Every switch lives in app_settings.automation (migration 0025) and is edited from the admin panel.
 * Each send is claimed in telegram_events first, so a retried cron never sends twice.
 */
import * as cloud from "../cloud.js";
import { planLabel, planPrice, type PlanCode } from "../paymob.js";
import { announcementEmail, sendEmail } from "../reminders.js";
import { sendTelegram, sendTelegramPhoto, tgConfigured } from "./telegram.js";
import { pushStudent, pushText } from "./push.js";
import type { OutMsg } from "./whatsapp.js";
import { cairoMidnight, cairoYesterday } from "../limits.js";
import { todayPulse } from "./insights.js";

export interface Automation {
  admin_payment_alerts: boolean;
  daily_admin_report: boolean;
  expiry_reminders: boolean;
  auto_refund_stuck: boolean;
  weekly_digest: boolean;
  /** «🤖 موظف توقّع»: acts on student problems the moment they happen (agent/ops.ts). */
  ops_bot: boolean;
  /** «🌅 سؤال اليوم» in every active batch room + the weekly batch summary. */
  room_daily: boolean;
}
export const AUTOMATION_DEFAULTS: Automation = { admin_payment_alerts: true, daily_admin_report: true, expiry_reminders: true, auto_refund_stuck: true, weekly_digest: true, ops_bot: true, room_daily: true };

export async function automation(): Promise<Automation> {
  const s = await cloud.setting<Partial<Automation>>("automation").catch(() => null);
  return { ...AUTOMATION_DEFAULTS, ...(s ?? {}) };
}

export const egp = (n: number) => `${n.toLocaleString("en-US")} ج`;
export const cairoDay = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(d);

/** Claim a one-time send; false if it was already sent. */
async function claim(id: string, chat: string | null, uid: string | null, kind: string): Promise<boolean> {
  const { error } = await cloud.admin!.from("telegram_events").insert({ id, direction: "out", chat_id: chat, user_id: uid, kind, status: "queued" });
  return !error;
}

/** Telegram chats of every admin who linked the bot. */
export async function adminChats(): Promise<{ uid: string; chat: string }[]> {
  const { data: admins } = await cloud.admin!.from("profiles").select("id").eq("role", "admin");
  const ids = ((admins ?? []) as { id: string }[]).map((a) => a.id);
  if (!ids.length) return [];
  const { data } = await cloud.admin!.from("telegram_links").select("user_id,chat_id").in("user_id", ids).is("opted_out_at", null);
  return ((data ?? []) as { user_id: string; chat_id: string }[]).map((l) => ({ uid: l.user_id, chat: l.chat_id }));
}

/** Message a student on Telegram if they linked it. Never throws. */
export async function tellStudent(uid: string, m: OutMsg): Promise<boolean> {
  return (await tellStudentVia(uid, m)) !== null;
}

/**
 * Reach the student outside the app: Telegram when linked, otherwise a phone notification (Web Push).
 * Says which one worked (null = neither: the message only waits in «📬 صندوق توقّع»).
 */
export async function tellStudentVia(uid: string, m: OutMsg, url?: string): Promise<"telegram" | "push" | null> {
  if (!cloud.cloudMode) return null;
  if (tgConfigured()) {
    try {
      const { data } = await cloud.admin!.from("telegram_links").select("chat_id").eq("user_id", uid).is("opted_out_at", null).maybeSingle();
      if (data) {
        await sendTelegram((data as { chat_id: string }).chat_id, m);
        return "telegram";
      }
    } catch { /* fall through to push */ }
  }
  const { title, text } = pushText(m.body);
  return (await pushStudent(uid, { title, text, url }).catch(() => false)) ? "push" : null;
}

interface PaymentRow { id: string; user_id: string; plan_code?: string | null; amount_egp: number; method: string; sender_phone: string; reference: string | null; receipt_path: string | null; status: string; created_at: string }

/** «فلوس جديدة» — the receipt and one-tap buttons to every admin on Telegram. */
export async function alertNewPayment(paymentId: string, uid: string): Promise<number> {
  if (!tgConfigured() || !(await automation()).admin_payment_alerts) return 0;
  const { data } = await cloud.admin!.from("payments").select("*").eq("id", paymentId).eq("user_id", uid).maybeSingle();
  const p = data as PaymentRow | null;
  if (!p || p.status !== "pending") return 0;
  if (!(await claim(`payalert:${p.id}`, null, uid, "admin_payment"))) return 0;
  const who = await cloud.emailProfile(uid).catch(() => null);
  let photo = "";
  if (p.receipt_path) {
    const { data: signed } = await cloud.admin!.storage.from("receipts").createSignedUrl(p.receipt_path, 7 * 24 * 3600);
    photo = signed?.signedUrl ?? "";
  }
  const receipt = photo ? `🧾 صورة الإيصال فوق 👆 (لو مش ظاهرة: ${photo})` : "🚫 مفيش صورة إيصال — ماتفعّلش غير لما تشوف الفلوس في محفظتك بنفسك.";
  const body = [
    `💰 دفع جديد مستني تأكيدك`,
    ``,
    `👤 ${(who as { full_name?: string | null } | null)?.full_name || (who as { email?: string } | null)?.email || uid.slice(0, 8)}`,
    `💵 ${egp(p.amount_egp)} · ${p.method === "vodafone_cash" ? "فودافون كاش" : p.method === "instapay" ? "InstaPay" : p.method}`,
    // The plan and its price come from the browser: show both, and warn when the money is less than the plan.
    `📦 ${planLabel((p.plan_code ?? "all") as PlanCode)} (سعرها ${egp(planPrice((p.plan_code ?? "all") as PlanCode))})${p.amount_egp < Math.ceil(planPrice((p.plan_code ?? "all") as PlanCode) / 2) ? "\n⚠️ المبلغ أقل من سعر الباقة! ماتوافقش غير لو متأكد." : ""}`,
    `📱 من: ${p.sender_phone}${p.reference ? ` · رقم العملية ${p.reference}` : ""}`,
    receipt,
    ``,
    `اتأكد إن المبلغ وصل محفظتك، وبعدين دوس ✅ — الطالب هيتفعّل ويتبلّغ على طول.`,
  ].join("\n");
  const chats = await adminChats();
  let sent = 0;
  for (const c of chats) {
    try {
      const buttons = [{ id: `pay:ok:${p.id}`, title: "✅ وصل — فعّل الطالب" }, { id: `pay:no:${p.id}`, title: "❌ موصلش — ارفض" }];
      // The screenshot itself in the chat (not a link): check it at a glance, tap ✅ under it.
      const asPhoto = photo ? await sendTelegramPhoto(c.chat, photo, body.replace(/\(لو مش ظاهرة: [^)]*\)/, ""), buttons).then(() => true, () => false) : false;
      if (!asPhoto) await sendTelegram(c.chat, { kind: "buttons", body, buttons });
      sent++;
    } catch (e) {
      console.error("admin payment alert failed", (e as Error).message);
    }
  }
  return sent;
}

/** Tells the student what happened to their payment (Telegram; the email is sent by the caller). */
export async function tellPaymentResult(uid: string, approved: boolean, note?: string | null): Promise<void> {
  if (approved) {
    const until = (await cloud.profileOf(uid))?.paid_until;
    const day = until ? new Date(until).toLocaleDateString("ar-EG", { day: "numeric", month: "long" }) : "";
    await tellStudent(uid, { kind: "text", menu: true, body: `🎉 اشتراكك اتفعّل!${day ? ` لحد ${day}` : ""}\n\nكل حاجة اتفتحت: الخريطة كاملة، الامتحانات، المدرّس من غير حدود. ابدأ دلوقتي 👇` });
  } else {
    await tellStudent(uid, { kind: "text", body: `⚠️ مقدرناش نأكد التحويل.${note ? `\nالسبب: ${note}` : ""}\n\nلو حوّلت فعلًا، ابعت إيصال تاني واضح من صفحة «اشترك» في الموقع وهنراجعه على طول 🙏` });
  }
}

const REJECT_NOTE = "المبلغ موصلش أو الإيصال مش واضح";

/** An admin tapped ✅/❌ under a payment alert. Returns the reply for that admin. */
export async function handleAdminCallback(chat: string, data: string, after?: (uid: string, approve: boolean, adminId: string, note: string | null) => Promise<unknown>): Promise<string | null> {
  const m = /^pay:(ok|no):([0-9a-f-]{36})$/.exec(data);
  if (!m) return null;
  const { data: link } = await cloud.admin!.from("telegram_links").select("user_id").eq("chat_id", chat).maybeSingle();
  const adminId = (link as { user_id: string } | null)?.user_id;
  if (!adminId || (await cloud.profileOf(adminId))?.role !== "admin") return "🚫 الزرار ده للمشرفين بس.";
  const approve = m[1] === "ok";
  const { data: uid, error } = await cloud.admin!.rpc("review_payment_as", { p_id: m[2], p_admin: adminId, p_approve: approve, p_note: approve ? null : REJECT_NOTE });
  if (error) return `⚠️ ماقدرتش أنفّذ: ${error.message.slice(0, 120)}`;
  if (!uid) return "ℹ️ الدفع ده اتراجع قبل كده (من مشرف تاني أو من اللوحة).";
  if (after) await after(uid as string, approve, adminId, approve ? null : REJECT_NOTE).catch((e: Error) => console.error("after review", e.message));
  else await tellPaymentResult(uid as string, approve, approve ? null : REJECT_NOTE);
  cloud.logActivity(uid as string, approve ? "payment_approved_tg" : "payment_rejected_tg", { by: adminId });
  return approve ? "✅ تمام — الطالب اتفعّل، واتبلّغ على تيليجرام والإيميل. والمشرفين التانيين وصلهم تأكيد." : "❌ اترفض، والطالب اتبلّغ على تيليجرام والإيميل يبعت إيصال تاني.";
}

/** Arabic names of the numbers, so a failed count says *which* number is missing (never raw Postgres text). */
export const STAT_NAME: Record<string, string> = {
  students: "عدد الطلاب", newToday: "اللي سجّلوا النهارده", paidNow: "المشتركين", analysesToday: "تحليلات النهارده", pending: "الدفع المستني",
  openTickets: "رسايل الدعم", tgLinked: "المربوطين بتيليجرام", revenue: "الإيراد", refundedToday: "التحليلات اللي رجع رصيدها",
  visitorsToday: "زوار النهارده", paidToday: "اللي دفعوا النهارده", problemsToday: "مشاكل النهارده",
};

/**
 * Numbers for the panel's overview and the daily Telegram report, for one Cairo day (default: today).
 * A number that couldn't be counted (a missing table / migration) is `null` — shown as «—», never as a fake 0 —
 * and its Arabic name goes in `missing`.
 */
export async function adminStats(now = new Date(), opts: { day?: string } = {}) {
  const db = cloud.admin!;
  const day = opts.day ?? cairoDay(now);
  const dayStart = cairoMidnight(day).toISOString();
  const dayEnd = new Date(cairoMidnight(day).getTime() + 36 * 3_600_000); // next Cairo midnight (DST-safe)
  const nextDay = cairoMidnight(cairoDay(dayEnd)).toISOString();
  const monthStart = cairoMidnight(`${day.slice(0, 7)}-01`).toISOString();
  const missing = new Set<string>();
  const count = async (q: PromiseLike<{ count: number | null; error?: { message: string } | null }>, name: string): Promise<number | null> => {
    const r = await q;
    if (r.error) { missing.add(STAT_NAME[name] ?? name); console.error("adminStats", name, r.error.message); return null; }
    return r.count ?? 0;
  };
  const [students, newToday, paidNow, analysesToday, pending, openTickets, tgLinked, refundedToday] = await Promise.all([
    count(db.from("profiles").select("id", { count: "exact", head: true }).neq("role", "admin"), "students"),
    count(db.from("profiles").select("id", { count: "exact", head: true }).neq("role", "admin").gte("created_at", dayStart).lt("created_at", nextDay), "newToday"),
    count(db.from("profiles").select("id", { count: "exact", head: true }).neq("role", "admin").gt("paid_until", now.toISOString()), "paidNow"),
    count(db.from("analyses").select("id", { count: "exact", head: true }).gte("created_at", dayStart).lt("created_at", nextDay), "analysesToday"),
    count(db.from("payments").select("id", { count: "exact", head: true }).eq("status", "pending").neq("method", "paymob"), "pending"),
    count(db.from("tickets").select("id", { count: "exact", head: true }).eq("status", "open"), "openTickets"),
    count(db.from("telegram_links").select("user_id", { count: "exact", head: true }).is("opted_out_at", null), "tgLinked"),
    count(db.from("analysis_jobs").select("id", { count: "exact", head: true }).eq("status", "refunded").gte("updated_at", dayStart).lt("updated_at", nextDay), "refundedToday"),
  ]);
  const approvedQ = await db.from("payments").select("user_id,amount_egp,reviewed_at").eq("status", "approved").gte("reviewed_at", monthStart).lt("reviewed_at", nextDay).limit(5000);
  if (approvedQ.error) missing.add(STAT_NAME.revenue);
  const rows = (approvedQ.data ?? []) as { user_id: string; amount_egp: number; reviewed_at: string }[];
  const todayRows = rows.filter((r) => r.reviewed_at >= dayStart);
  const revenueMonth = approvedQ.error ? null : rows.reduce((a, r) => a + (Number(r.amount_egp) || 0), 0);
  const revenueToday = approvedQ.error ? null : todayRows.reduce((a, r) => a + (Number(r.amount_egp) || 0), 0);
  const paidToday = approvedQ.error ? null : new Set(todayRows.map((r) => r.user_id)).size;
  const pulse = await memoPulse(dayStart, nextDay);
  if (!pulse) { missing.add(STAT_NAME.visitorsToday); }
  return {
    day, students, newToday, paidNow, analysesToday, pending, openTickets, tgLinked, revenueMonth, revenueToday, refundedToday, paidToday,
    visitorsToday: pulse?.visitors ?? null,
    problemsToday: pulse ? pulse.problems : null,
    ...(missing.size ? { errors: [...missing] } : {}),
  };
}
export type AdminStats = Awaited<ReturnType<typeof adminStats>>;

/** The overview is polled every minute from several screens: one pulse per day-window per minute is enough. */
const pulseMemo = new Map<string, { at: number; v: Awaited<ReturnType<typeof dayPulse>> }>();
async function memoPulse(from: string, to: string) {
  const key = `${from}|${to}`;
  const hit = pulseMemo.get(key);
  if (hit && Date.now() - hit.at < 60_000) return hit.v;
  const v = await dayPulse(from, to).catch(() => null);
  if (pulseMemo.size > 8) pulseMemo.clear();
  if (v) pulseMemo.set(key, { at: Date.now(), v });
  return v;
}

/** Today's distinct visitors (admins' own devices left out) and the real problems students hit (app_events, 0026). */
async function dayPulse(from: string, to: string) {
  const db = cloud.admin!;
  const [ev, jobs, admins] = await Promise.all([
    cloud.allRows<{ kind: string; visitor: string; user_id: string | null; path: string; code: string }>((a, b) => db.from("app_events").select("kind,visitor,user_id,path,code").gte("created_at", from).lt("created_at", to).order("id").range(a, b), 30000),
    db.from("analysis_jobs").select("user_id,error").in("status", ["failed", "refunded"]).gte("created_at", from).lt("created_at", to).limit(2000),
    db.from("profiles").select("id").eq("role", "admin").limit(50),
  ]);
  if (ev.error) return null;
  return todayPulse(ev.data, ((jobs.data ?? []) as { user_id: string; error: string | null }[]), new Set(((admins.data ?? []) as { id: string }[]).map((a) => a.id)));
}

/** The report text (also answered on demand when an admin types «تقرير» to the bot). */
export function reportText(s: AdminStats, day: string, team?: { follow_up: { reached: number; moved: number }; sales: { reached: number; moved: number } } | null, opts: { yesterday?: boolean } = {}): string {
  const n = (x: number | null | undefined) => (x === null || x === undefined ? "—" : String(x));
  const money = (x: number | null | undefined) => (x === null || x === undefined ? "—" : egp(x));
  const when = opts.yesterday ? "امبارح" : "النهارده";
  const todo = [
    s.pending ? `💰 ${s.pending} دفع مستني تأكيدك` : "",
    s.openTickets ? `🎧 ${s.openTickets} رسالة دعم مفتوحة` : "",
    s.refundedToday ? `↩️ ${s.refundedToday} تحليل وقع ${when} ورجّعنا رصيده لوحده` : "",
  ].filter(Boolean);
  return [
    `📊 تقرير توقّع — ${opts.yesterday ? `يوم امبارح (${day})` : day}`,
    ``,
    `👀 زوار ${when}: ${n(s.visitorsToday)}`,
    `👥 الطلاب: ${n(s.students)} (سجّل ${when} ${n(s.newToday)})`,
    `⭐ مشتركين دلوقتي: ${n(s.paidNow)}${s.paidToday ? ` (دفع ${when} ${s.paidToday})` : ""}`,
    `🔮 تحليلات ${when}: ${n(s.analysesToday)}`,
    `💵 إيراد ${when}: ${money(s.revenueToday)} · الشهر: ${money(s.revenueMonth)}`,
    `✈️ مربوطين بتيليجرام: ${n(s.tgLinked)}`,
    ...(team && (team.follow_up.reached || team.sales.reached)
      ? [``, `👥 الفريق (آخر 7 أيام):`, `🧲 المتابعة كلّم ${team.follow_up.reached} ← اتحرك منهم ${team.follow_up.moved}`, `💳 الاشتراكات كلّم ${team.sales.reached} ← دفع منهم ${team.sales.moved}`]
      : []),
    ...(s.errors?.length ? [``, `⚠️ مقدرناش نحسب: ${s.errors.join("، ")}`] : []),
    ``,
    todo.length ? `👈 محتاج منك:\n${todo.map((t) => `• ${t}`).join("\n")}` : `✅ مفيش حاجة مستنياك — كل حاجة ماشية لوحدها.`,
  ].join("\n");
}

/**
 * «تقرير اليوم» to every admin on Telegram, once a day. The daily cron runs in the morning (≈ 7 AM Cairo), so
 * before noon it reports *yesterday* (a full day) instead of a nearly empty «today».
 */
export async function dailyAdminReport(now = new Date(), force = false): Promise<number> {
  if (!tgConfigured() || (!force && !(await automation()).daily_admin_report)) return 0;
  const day = cairoDay(now);
  const chats = await adminChats();
  if (!chats.length) return 0;
  const { teamReport } = await import("./team.js");
  const yesterday = !force && cairoHourNow(now) < 12;
  const statsDay = yesterday ? cairoYesterday(now) : day;
  const body = reportText(await adminStats(now, { day: statsDay }), statsDay, await teamReport(now).catch(() => null), { yesterday });
  let sent = 0;
  for (const c of chats) {
    if (!force && !(await claim(`adminreport:${c.uid}:${day}`, c.chat, c.uid, "admin_report"))) continue;
    await sendTelegram(c.chat, { kind: "text", body }).then(() => sent++, () => {});
  }
  return sent;
}
/** Ch.39 «🔁 حلقة التحسين»: Saturdays (start of the Egyptian week), once per admin per week, from the last 7 days. */
export async function weeklyImprovement(now = new Date(), appUrl = "", force = false): Promise<number> {
  if (!tgConfigured() || (!force && !(await automation()).daily_admin_report)) return 0;
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "Africa/Cairo", weekday: "short" }).format(now);
  if (!force && weekday !== "Sat") return 0;
  const chats = await adminChats();
  if (!chats.length) return 0;
  const { insights } = await import("./insights.js");
  const { weeklyPicks, weeklyText } = await import("./improve.js");
  const ins = await insights(7, now, appUrl);
  const { data: sug } = await cloud.admin!.from("suggestions").select("title,votes,status").eq("hidden", false).in("status", ["new", "reviewing"]).order("votes", { ascending: false }).limit(5).then((r) => r, () => ({ data: null }));
  const body = weeklyText(weeklyPicks({ problems: ins.problems, features: ins.features ?? [], exits: ins.exits ?? [], suggestions: (sug ?? []) as { title: string; votes: number; status: string }[] }), appUrl);
  let sent = 0;
  for (const c of chats) {
    if (!force && !(await claim(`improve:${c.uid}:${cairoDay(now)}`, c.chat, c.uid, "admin_improve"))) continue;
    await sendTelegram(c.chat, { kind: "text", body }).then(() => sent++, () => {});
  }
  return sent;
}
const cairoHourNow = (d: Date) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", hourCycle: "h23" }).format(d));

/** Subscription ends in ≤ 3 days → one renewal reminder per subscription period. */
export async function expiryReminders(now = new Date(), appUrl = ""): Promise<number> {
  if (!(await automation()).expiry_reminders) return 0;
  const soon = new Date(now.getTime() + 3 * 86_400_000).toISOString();
  const { data } = await cloud.admin!.from("profiles").select("id,full_name,paid_until,provisional_used").gt("paid_until", now.toISOString()).lt("paid_until", soon).neq("role", "admin").limit(200);
  let sent = 0;
  for (const p of (data ?? []) as { id: string; full_name: string | null; paid_until: string }[]) {
    // Skip the 24-hour provisional window (the payment is still being reviewed).
    const { count } = await cloud.admin!.from("payments").select("id", { count: "exact", head: true }).eq("user_id", p.id).eq("status", "approved");
    if (!count) continue;
    if (!(await claim(`expiry:${p.id}:${p.paid_until.slice(0, 10)}`, null, p.id, "expiry"))) continue;
    const days = Math.max(1, Math.ceil((new Date(p.paid_until).getTime() - now.getTime()) / 86_400_000));
    const first = (p.full_name ?? "").trim().split(/\s+/)[0];
    const text = `⏳ ${first ? `يا ${first}، ` : ""}اشتراكك فاضله ${days} ${days === 1 ? "يوم" : "أيام"}.\n\nجدّده دلوقتي عشان خطتك وتقدّمك ومدرّسك يفضلوا شغالين من غير ما يقفوا 👇`;
    // Telegram + email, both.
    const [tg, mail] = await Promise.all([
      tellStudent(p.id, { kind: "text", body: `${text}${appUrl ? `\n${appUrl}` : ""}` }),
      (async () => {
        const ep = await cloud.emailProfile(p.id).catch(() => null);
        if (!ep?.email) return false;
        const m = announcementEmail(ep, `⏳ اشتراكك في توقّع فاضله ${days} ${days === 1 ? "يوم" : "أيام"}`, text, appUrl, { label: "جدّد الاشتراك", url: `${appUrl}/` });
        return sendEmail(ep.email, m.subject, m.html).catch(() => false);
      })(),
    ]);
    if (tg || mail) sent++;
  }
  return sent;
}
