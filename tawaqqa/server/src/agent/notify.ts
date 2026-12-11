/**
 * «مركز الإشعارات» — every event that matters reaches everyone who needs it, at the same time:
 *   admins  → Telegram (every linked admin) + email (every admin account)
 *   student → Telegram (if linked) + email
 * Events: payment received, payment approved/rejected, account activated/suspended/…,
 * support ticket received, support ticket answered.
 * Nothing here ever throws: a failed channel never blocks the others or the request.
 */
import * as cloud from "../cloud.js";
import { announcementEmail, noticeEmail, sendEmail, type NoticeKind } from "../reminders.js";
import { adminChats, adminStats, cairoDay, egp, reportText, tellStudentVia } from "./automation.js";
import { sendTelegram, tgConfigured } from "./telegram.js";
import type { OutMsg } from "./whatsapp.js";

type Profile = NonNullable<Awaited<ReturnType<typeof cloud.emailProfile>>>;
const siteUrl = (appUrl?: string) => (appUrl || process.env.APP_URL || "").replace(/\/$/, "");
const nameOf = (p: { full_name?: string | null; email?: string | null } | null | undefined, fallback = "طالب") =>
  p?.full_name?.trim() || p?.email || fallback;
const dateAr = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString("ar-EG", { timeZone: "Africa/Cairo", day: "numeric", month: "long", year: "numeric" }) : "";

async function adminProfiles(): Promise<Profile[]> {
  const { data } = await cloud.admin!.from("profiles").select("id,email,full_name,lang,email_lectures,email_exams,email_daily,email_weekly").eq("role", "admin");
  return (data ?? []) as Profile[];
}

/** Every admin: Telegram + email. `skipChat` = the admin who did it from Telegram already got a reply. */
export async function tellAdmins(ev: { subject: string; text: string; appUrl?: string; tg?: OutMsg; cta?: { label: string; url: string }; skipChat?: string; emailOnly?: boolean }): Promise<{ tg: number; email: number }> {
  const out = { tg: 0, email: 0 };
  if (!cloud.cloudMode) return out;
  const url = siteUrl(ev.appUrl);
  await Promise.all([
    (async () => {
      if (!tgConfigured() || ev.emailOnly) return;
      for (const c of await adminChats().catch(() => [])) {
        if (c.chat === ev.skipChat) continue;
        await sendTelegram(c.chat, ev.tg ?? { kind: "text", body: ev.text }).then(() => out.tg++, (e: Error) => console.error("admin tg", e.message));
      }
    })(),
    (async () => {
      for (const a of await adminProfiles().catch(() => [])) {
        if (!a.email) continue;
        const m = announcementEmail({ ...a, lang: "ar" }, ev.subject, ev.text, url, ev.cta ?? { label: "افتح لوحة الإدارة", url: `${url}/` });
        await sendEmail(a.email, m.subject, m.html).then((ok) => ok && out.email++, (e: Error) => console.error("admin email", e.message));
      }
    })(),
  ]);
  return out;
}

/** Where a message to a student really arrived. */
export interface Reach { tg: boolean; push: boolean; email: boolean }
/** «تيليجرام + الإيميل» — only the channels that really delivered. */
export function reachText(r: Partial<Reach> | null | undefined): string {
  return [r?.tg && "تيليجرام", r?.push && "🔔 إشعار الموبايل", r?.email && "الإيميل"].filter(Boolean).join(" + ");
}
/** One student: Telegram (if linked) + email. */
export async function tellStudentEverywhere(uid: string, ev: { subject: string; text: string; appUrl?: string; tg?: OutMsg; html?: { subject: string; html: string }; cta?: { label: string; url: string } }): Promise<Reach> {
  const out: Reach = { tg: false, push: false, email: false };
  if (!cloud.cloudMode) return out;
  const url = siteUrl(ev.appUrl);
  await Promise.all([
    // Telegram only when it really went to their Telegram — a phone notification is told apart (never «تيليجرام ✓» for it).
    tellStudentVia(uid, ev.tg ?? { kind: "text", body: ev.text }, url).then((via) => { out.tg = via === "telegram"; out.push = via === "push"; }, () => {}),
    (async () => {
      const p = await cloud.emailProfile(uid).catch(() => null);
      if (!p?.email) return;
      const m = ev.html ?? announcementEmail(p, ev.subject, ev.text, url, ev.cta);
      out.email = await sendEmail(p.email, m.subject, m.html).catch(() => false);
    })(),
  ]);
  return out;
}

const METHOD: Record<string, string> = { vodafone_cash: "فودافون كاش", instapay: "InstaPay" };

/** A receipt arrived: the student is told «استلمنا طلبك», every admin gets an email (the Telegram alert with ✅/❌ is sent by alertNewPayment). */
export async function paymentReceived(paymentId: string, uid: string, appUrl?: string): Promise<void> {
  const { data } = await cloud.admin!.from("payments").select("amount_egp,method,sender_phone,reference,status").eq("id", paymentId).eq("user_id", uid).maybeSingle();
  const p = data as { amount_egp: number; method: string; sender_phone: string; reference: string | null; status: string } | null;
  if (!p) return;
  const who = await cloud.emailProfile(uid).catch(() => null);
  await Promise.all([
    tellAdmins({
      appUrl,
      subject: `💰 طلب اشتراك جديد — ${nameOf(who)} (${egp(p.amount_egp)})`,
      text: `وصل طلب اشتراك جديد مستني تأكيدك.\n\nالطالب: ${nameOf(who)}${who?.email ? ` (${who.email})` : ""}\nالمبلغ: ${egp(p.amount_egp)} · ${METHOD[p.method] ?? p.method}\nمن رقم: ${p.sender_phone}${p.reference ? `\nرقم العملية: ${p.reference}` : ""}\n\nاتأكد إن المبلغ وصل، وبعدين فعّله من لوحة الإدارة ← الفلوس، أو بزرار ✅ في تيليجرام.`,
      cta: { label: "راجع الدفع", url: `${siteUrl(appUrl)}/` },
      emailOnly: true, // the Telegram alert (with ✅/❌) goes out from alertNewPayment
    }).catch(() => null),
    tellStudentEverywhere(uid, {
      appUrl,
      subject: "📩 استلمنا طلب اشتراكك في توقّع",
      text: `استلمنا طلب اشتراكك (${egp(p.amount_egp)} · ${METHOD[p.method] ?? p.method}) ✅\n\nبنراجع التحويل دلوقتي، وأول ما يتأكد هيوصلك إشعار هنا وعلى الإيميل إن اشتراكك اتفعّل.`,
    }).catch(() => null),
  ]);
}

const KIND_AR: Record<NoticeKind, { icon: string; done: string; student: (until: string, note: string) => string }> = {
  activated: { icon: "✅", done: "اتفعّل", student: (u) => `🎉 اشتراكك اتفعّل${u ? ` لحد ${u}` : ""}!\n\nكل حاجة اتفتحت: الخريطة كاملة، الامتحانات، المدرّس من غير حدود. ابدأ دلوقتي 👇` },
  rejected: { icon: "❌", done: "اترفض دفعه", student: (_u, n) => `⚠️ مقدرناش نأكد التحويل.${n ? `\nالسبب: ${n}` : ""}\n\nلو حوّلت فعلًا، ابعت إيصال تاني واضح من صفحة «اشترك» في الموقع وهنراجعه على طول 🙏` },
  suspended: { icon: "⛔", done: "اتوقف حسابه مؤقتًا", student: (_u, n) => `⛔ حسابك في توقّع اتوقف مؤقتًا.${n ? `\nالسبب: ${n}` : ""}\n\nلو شايف إن ده غلط، ابعتلنا من «الدعم» في الموقع.` },
  unsuspended: { icon: "🔓", done: "رجع حسابه شغال", student: () => `✅ حسابك رجع شغال عادي، وكل تحليلاتك موجودة. كمّل من مكان ما وقفت 💪` },
  deactivated: { icon: "⏹️", done: "اتلغى اشتراكه", student: () => `اشتراكك في توقّع وقف. تحليلاتك محفوظة، وتقدر تجدد في أي وقت من «اشتراكي».` },
};

/**
 * Any change to a student's account (approve/reject payment, activate, suspend…), from the panel or Telegram:
 * the student gets Telegram + email, and every admin gets a confirmation on Telegram + email.
 */
export async function accountChanged(uid: string, kind: NoticeKind, opts: { appUrl?: string; byAdmin?: string | null; via: "panel" | "telegram"; note?: string | null; skipChat?: string; amount?: number | null }): Promise<{ student: Reach; admins: { tg: number; email: number } }> {
  const [p, by] = await Promise.all([
    cloud.emailProfile(uid).catch(() => null),
    opts.byAdmin ? cloud.emailProfile(opts.byAdmin).catch(() => null) : Promise.resolve(null),
  ]);
  const until = kind === "activated" ? ((await cloud.profileOf(uid).catch(() => null))?.paid_until as string | null) ?? null : null;
  const k = KIND_AR[kind];
  const url = siteUrl(opts.appUrl);
  const studentMsg = k.student(dateAr(until), opts.note ?? "");
  const student = await tellStudentEverywhere(uid, {
    appUrl: url,
    subject: "",
    text: studentMsg,
    tg: { kind: "text", menu: kind === "activated", body: studentMsg },
    html: p ? noticeEmail(p, kind, url, { until, note: opts.note ?? null }) : undefined,
  });
  const told = reachText(student);
  const admins = await tellAdmins({
    appUrl: url,
    skipChat: opts.skipChat,
    subject: `${k.icon} ${nameOf(p)} ${k.done}`,
    text: [
      `${k.icon} ${nameOf(p)} ${k.done}${until ? ` لحد ${dateAr(until)}` : ""}.`,
      p?.email ? `الإيميل: ${p.email}` : "",
      opts.amount ? `المبلغ: ${egp(opts.amount)}` : "",
      opts.note ? `ملاحظة: ${opts.note}` : "",
      `بواسطة: ${nameOf(by, "مشرف")} — من ${opts.via === "telegram" ? "تيليجرام" : "لوحة الإدارة"}.`,
      told ? `📨 الطالب اتبلّغ على: ${told}.` : `⚠️ الطالب مش مربوط بتيليجرام والإيميل ماتبعتش — بلّغه بنفسك.`,
    ].filter(Boolean).join("\n"),
  }).catch(() => ({ tg: 0, email: 0 }));
  return { student, admins };
}

/** The link that opens this very conversation in the app (it survives logging in first). */
export const ticketLink = (appUrl: string | undefined, id: string) => `${siteUrl(appUrl)}/?go=support&t=${id}`;

/** A support ticket arrived (website or bot): admins get it on Telegram + email, the student gets «وصلتنا رسالتك». */
export async function ticketReceived(ticketId: string, appUrl?: string): Promise<void> {
  const { data } = await cloud.admin!.from("tickets").select("id,user_id,category,message,status").eq("id", ticketId).maybeSingle();
  const t = data as { id: string; user_id: string; category: string; message: string; status: string } | null;
  if (!t) return;
  const who = await cloud.emailProfile(t.user_id).catch(() => null);
  await Promise.all([
    tellAdmins({
      appUrl,
      subject: `🎧 رسالة دعم جديدة من ${nameOf(who)}`,
      text: `🎧 رسالة دعم جديدة\n\nمن: ${nameOf(who)}${who?.email ? ` (${who.email})` : ""}\nالنوع: ${t.category}\n\n«${t.message.slice(0, 1500)}»\n\nرد عليها من لوحة الإدارة ← الدعم، والرد هيوصل للطالب على تيليجرام والإيميل.`,
      tg: { kind: "buttons", body: `🎧 رسالة دعم جديدة\n\nمن: ${nameOf(who)}\nالنوع: ${t.category}\n\n«${t.message.slice(0, 1500)}»\n\nاضغط «💬 رد» واكتب ردك هنا، وهيوصل للطالب على تيليجرام والإيميل.`, buttons: [{ id: `tk:r:${t.id}`, title: "💬 رد على الطالب" }] },
      cta: { label: "رد على الرسالة", url: `${siteUrl(appUrl)}/` },
    }).catch(() => null),
    tellStudentEverywhere(t.user_id, {
      appUrl,
      subject: "📩 وصلتنا رسالتك — فريق توقّع",
      text: `وصلتنا رسالتك ✅ وهنرد عليك في أسرع وقت. الرد هيوصلك هنا وعلى الإيميل.\n\nرسالتك: «${t.message.slice(0, 300)}»\n\n📍 تابع حالة طلبك خطوة بخطوة: ${ticketLink(appUrl, t.id)}`,
      cta: { label: "تابع حالة طلبك", url: ticketLink(appUrl, t.id) },
    }).catch(() => null),
  ]);
}

/** The admin answered a ticket: the reply reaches the student on Telegram + email; the other admins see it was handled. */
export async function ticketAnswered(ticketId: string, opts: { appUrl?: string; byAdmin?: string | null; skipChat?: string }): Promise<Reach | null> {
  const t = await ticketRow(ticketId);
  if (!t?.admin_reply) return null;
  const asked = !!(t.context as { resolve_asked_at?: string } | null)?.resolve_asked_at;
  const [who, by] = await Promise.all([cloud.emailProfile(t.user_id).catch(() => null), opts.byAdmin ? cloud.emailProfile(opts.byAdmin).catch(() => null) : null]);
  const [student] = await Promise.all([
    tellStudentEverywhere(t.user_id, {
      appUrl: opts.appUrl,
      subject: "✅ تم الرد على رسالتك — توقّع",
      text: `✅ تم الرد على رسالتك.\n\n💬 رد فريق توقّع:\n${t.admin_reply}${lastStudentText(t) ? `\n\n— رسالتك كانت: «${lastStudentText(t).slice(0, 200)}»` : ""}${asked ? "\n\n🔔 الفريق شايف إن مشكلتك اتحلت. أكّدلنا: اتحلت فعلًا ولا لسه؟ المحادثة مش هتتقفل غير لما تأكد إنت." : "\n\nعايز تكمّل الكلام؟ رد في نفس المحادثة."}\n\n👉 ${ticketLink(opts.appUrl, t.id)}`,
      cta: { label: asked ? "أكّد إن مشكلتك اتحلت" : "افتح المحادثة ورد", url: ticketLink(opts.appUrl, t.id) },
    }),
    tellAdmins({
      appUrl: opts.appUrl,
      subject: `✅ اتردّ على رسالة دعم ${nameOf(who)}`,
      text: `✅ ${nameOf(by, "مشرف")} رد على رسالة ${nameOf(who)}:\n\n${t.admin_reply.slice(0, 800)}`,
      skipChat: opts.skipChat,
    }).catch(() => null),
  ]);
  return student;
}

/* ---------------- the ticket as a conversation ----------------
 * Kept in tickets.context (no migration): thread = the messages after the first one, seen_at = when the team
 * opened it. The first message is tickets.message; context.bot is the instant AI answer.
 */
export type ThreadMsg = { by: "student" | "admin"; text: string; at: string };
type TicketRow = { id: string; user_id: string; message: string; status: string; admin_reply: string | null; context: Record<string, unknown> | null };
const threadOf = (ctx: Record<string, unknown> | null): ThreadMsg[] => (Array.isArray((ctx as { thread?: unknown })?.thread) ? ((ctx as { thread: ThreadMsg[] }).thread) : []);
/** What the student said last (the first message, or a follow-up). */
export function lastStudentText(t: { message: string; context: Record<string, unknown> | null }): string {
  const mine = threadOf(t.context).filter((m) => m.by === "student");
  return mine.length ? mine[mine.length - 1].text : (t.context as { from_team?: boolean } | null)?.from_team ? "" : t.message;
}
async function ticketRow(id: string): Promise<TicketRow | null> {
  const { data } = await cloud.admin!.from("tickets").select("id,user_id,message,status,admin_reply,context").eq("id", id).maybeSingle();
  return data as TicketRow | null;
}
/** The team opened the ticket: the student sees «👀 فريق الدعم شاف رسالتك». */
export async function markTicketSeen(id: string): Promise<void> {
  const t = await ticketRow(id);
  if (!t || (t.context as { seen_at?: string } | null)?.seen_at) return;
  await cloud.admin!.from("tickets").update({ context: { ...(t.context ?? {}), seen_at: new Date().toISOString() } }).eq("id", id);
}
/** The student writes again in the same ticket: it reopens and the admins get it with a reply button. */
export async function studentFollowUp(id: string, userId: string, text: string, appUrl?: string): Promise<{ ok: boolean; error?: string }> {
  const t = await ticketRow(id);
  if (!t || t.user_id !== userId) return { ok: false, error: "not_found" };
  // Closed by the 48-hour clock: the way forward is a formal appeal, not a quiet reopen.
  if ((t.context as { expired?: unknown } | null)?.expired) return { ok: false, error: "expired" };
  const body = text.trim().slice(0, 4000);
  const now = new Date().toISOString();
  const thread = [...threadOf(t.context), { by: "student" as const, text: body, at: now }].slice(-60);
  const ctx: Record<string, unknown> = { ...(t.context ?? {}), thread, student_read_at: now };
  // A solved conversation that comes back gets a fresh 48 hours.
  if (t.status === "closed") { ctx.clock_from = now; delete ctx.sla_warned; }
  delete ctx.resolve_asked_at;
  delete ctx.resolved;
  const { error } = await cloud.admin!.from("tickets").update({ status: "open", updated_at: now, context: ctx }).eq("id", id);
  if (error) return { ok: false, error: error.message.slice(0, 160) };
  const who = await cloud.emailProfile(userId).catch(() => null);
  await tellAdmins({
    appUrl,
    subject: `💬 ${nameOf(who)} كتب تاني في رسالة الدعم`,
    text: `💬 ${nameOf(who)} كتب تاني في رسالة الدعم:\n\n«${body.slice(0, 1500)}»\n\nرد من لوحة الإدارة ← الدعم أو من تيليجرام.`,
    tg: { kind: "buttons", body: `💬 ${nameOf(who)} كتب تاني في رسالة الدعم:\n\n«${body.slice(0, 1500)}»`, buttons: [{ id: `tk:r:${id}`, title: "💬 رد على الطالب" }] },
    cta: { label: "رد على الرسالة", url: `${siteUrl(appUrl)}/` },
  }).catch(() => null);
  return { ok: true };
}

/** The student opened the conversation: the team sees «👁️ الطالب شاف ردك». */
export async function studentRead(id: string, userId: string): Promise<boolean> {
  const t = await ticketRow(id);
  if (!t || t.user_id !== userId) return false;
  await cloud.admin!.from("tickets").update({ context: { ...(t.context ?? {}), student_read_at: new Date().toISOString() } }).eq("id", id);
  return true;
}

/**
 * The student answers «مشكلتك اتحلت؟». Yes → the conversation closes (with their rating). No → it reopens
 * with what is still wrong, and the team hears it at once.
 */
export async function studentResolve(id: string, userId: string, ans: { solved: boolean; text?: string; rating?: number }, appUrl?: string): Promise<{ ok: boolean; error?: string }> {
  const t = await ticketRow(id);
  if (!t || t.user_id !== userId) return { ok: false, error: "not_found" };
  if (!ans.solved) {
    if (!ans.text || ans.text.trim().length < 2) return { ok: false, error: "say_what" };
    return studentFollowUp(id, userId, `❌ لسه مااتحلتش: ${ans.text.trim()}`, appUrl);
  }
  const now = new Date().toISOString();
  const rating = ans.rating && ans.rating >= 1 && ans.rating <= 5 ? Math.round(ans.rating) : null;
  const ctx: Record<string, unknown> = { ...(t.context ?? {}), resolved: { at: now, rating }, student_read_at: now };
  delete ctx.resolve_asked_at;
  const { error } = await cloud.admin!.from("tickets").update({ status: "closed", updated_at: now, context: ctx }).eq("id", id);
  if (error) return { ok: false, error: error.message.slice(0, 160) };
  const who = await cloud.emailProfile(userId).catch(() => null);
  const stars = rating ? ` — تقييمه للدعم: ${"⭐".repeat(rating)}` : "";
  await tellAdmins({ appUrl, subject: `✅ ${nameOf(who)} أكّد إن مشكلته اتحلت`, text: `✅ ${nameOf(who)} أكّد إن مشكلته اتحلت والمحادثة اتقفلت${stars}.\n\nمشكلته كانت: «${t.message.slice(0, 300)}»` }).catch(() => null);
  return { ok: true };
}

/**
 * Save an admin's reply (service role, so no browser/RLS surprises) and deliver it: Telegram + an email
 * «✅ تم الرد على رسالتك». Returns where it reached, so the admin always knows.
 */
export async function answerTicket(ticketId: string, reply: string, opts: { appUrl?: string; byAdmin?: string | null; resolve?: boolean; skipChat?: string }): Promise<{ ok: boolean; tg: boolean; push?: boolean; email: boolean; error?: string }> {
  // Only the student closes a conversation: «اتحلت» from the team asks them to confirm it.
  const text = (reply.trim() || (opts.resolve ? "مشكلتك اتحلت ✅ جرّب كده وأكّدلنا." : "")).slice(0, 4000);
  const status = "answered";
  const now = new Date().toISOString();
  const t = await ticketRow(ticketId);
  if (!t) return { ok: false, tg: false, email: false, error: "not_found" };
  // Closed by the 48-hour clock: it stays closed; the student's formal appeal is the live conversation now.
  if ((t.context as { expired?: unknown } | null)?.expired) return { ok: false, tg: false, email: false, error: "expired" };
  const ctx: Record<string, unknown> = { ...(t.context ?? {}), seen_at: (t.context as { seen_at?: string } | null)?.seen_at ?? now };
  if (opts.resolve) ctx.resolve_asked_at = now;
  const patch: Record<string, unknown> = { status, updated_at: now, context: ctx };
  if (text) {
    patch.admin_reply = text;
    ctx.thread = [...threadOf(t.context), { by: "admin" as const, text, at: now }].slice(-60);
  }
  const { data, error } = await cloud.admin!.from("tickets").update(patch).eq("id", ticketId).select("id").maybeSingle();
  if (error) return { ok: false, tg: false, email: false, error: error.message.slice(0, 160) };
  if (!data) return { ok: false, tg: false, email: false, error: "not_found" };
  if (!text) return { ok: true, tg: false, email: false };
  const r = await ticketAnswered(ticketId, { appUrl: opts.appUrl, byAdmin: opts.byAdmin, skipChat: opts.skipChat }).catch(() => null);
  return { ok: true, tg: !!r?.tg, push: !!r?.push, email: !!r?.email };
}

/**
 * The team writes FIRST to one student (thank a new subscriber, ask «ليه اشتركت؟», follow up): it opens a
 * conversation in their «الدعم» (marked from_team, so no fake «student» bubble), reaches only them on
 * Telegram + email, and their answer comes back to the admins like any ticket reply (with a 💬 button).
 */
export async function messageStudent(uid: string, text: string, opts: { appUrl?: string; byAdmin?: string | null }): Promise<{ ok: boolean; tg: boolean; push?: boolean; email: boolean; ticket?: string; error?: string }> {
  const body = text.trim().slice(0, 4000);
  if (body.length < 3) return { ok: false, tg: false, email: false, error: "too_short" };
  const now = new Date().toISOString();
  const { data, error } = await cloud.admin!.from("tickets").insert({
    user_id: uid, category: "other", message: body, status: "answered", admin_reply: body,
    context: { from_team: true, by_admin: opts.byAdmin ?? null, seen_at: now, thread: [{ by: "admin", text: body, at: now }] },
  }).select("id").single();
  if (error || !data) return { ok: false, tg: false, email: false, error: error?.message.slice(0, 160) ?? "insert_failed" };
  const id = (data as { id: string }).id;
  const r = await tellStudentEverywhere(uid, {
    appUrl: opts.appUrl,
    subject: "📩 رسالة ليك من فريق توقّع",
    text: `📩 رسالة ليك من فريق توقّع:\n\n${body}\n\n💬 رد علينا من هنا (الرد بيوصلنا على طول): ${ticketLink(opts.appUrl, id)}`,
    cta: { label: "💬 رد على الفريق", url: ticketLink(opts.appUrl, id) },
  }).catch((): Reach => ({ tg: false, push: false, email: false }));
  return { ok: true, tg: r.tg, push: r.push, email: r.email, ticket: id };
}

/**
 * «⭐ اطلب إذنه ننشر كلامه»: the admin picks what the student wrote (e.g. why they subscribed) and asks, in
 * the same conversation, to show it at the top of توقّع with their first name only. Nothing is published
 * until the student taps «موافق» themselves (studentQuoteAnswer).
 */
export async function askQuoteConsent(ticketId: string, quote: string, opts: { appUrl?: string; byAdmin?: string | null }): Promise<{ ok: boolean; tg: boolean; push?: boolean; email: boolean; error?: string }> {
  const q = quote.trim().slice(0, 600);
  if (q.length < 5) return { ok: false, tg: false, email: false, error: "too_short" };
  const ask = `🙏 كلامك ده فرق معانا جدًا:\n«${q}»\n\nتسمحلنا ننشره في أول صفحة توقّع باسمك الأول بس؟ ده هيساعد طلاب زيك يثقوا ويبدأوا. القرار ليك — دوس «موافق» أو «لأ» تحت.`;
  const r = await answerTicket(ticketId, ask, opts);
  if (!r.ok) return r;
  const t = await ticketRow(ticketId);
  if (t) {
    const ctx: Record<string, unknown> = { ...(t.context ?? {}), quote_ask: { text: q, at: new Date().toISOString() } };
    delete ctx.quote_answer;
    await cloud.admin!.from("tickets").update({ context: ctx }).eq("id", ticketId);
  }
  return r;
}

/** The student's answer to «ننشر كلامك؟». Yes → it becomes a real, approved testimonial on the landing page. */
export async function studentQuoteAnswer(id: string, userId: string, ans: { ok: boolean; rating?: number }, appUrl?: string): Promise<{ ok: boolean; error?: string }> {
  const t = await ticketRow(id);
  if (!t || t.user_id !== userId) return { ok: false, error: "not_found" };
  const ctx = (t.context ?? {}) as { quote_ask?: { text: string }; quote_answer?: unknown };
  if (!ctx.quote_ask || ctx.quote_answer) return { ok: false, error: "nothing_to_answer" };
  const at = new Date().toISOString();
  let feedbackId: string | null = null;
  if (ans.ok) {
    const { data: a } = await cloud.admin!.from("analyses").select("subject").eq("user_id", userId).order("created_at", { ascending: false }).limit(1).maybeSingle();
    const rating = ans.rating && ans.rating >= 1 && ans.rating <= 5 ? Math.round(ans.rating) : 5;
    const { data, error } = await cloud.admin!.from("exam_feedback").insert({
      user_id: userId, analysis_id: null, subject: ((a as { subject?: string } | null)?.subject || "توقّع").slice(0, 80),
      rating, topics_hit: null, comment: ctx.quote_ask.text.slice(0, 1000), public_ok: true, approved: true,
    }).select("id").single();
    if (error) return { ok: false, error: error.message.slice(0, 160) };
    feedbackId = (data as { id: string }).id;
  }
  const thread = [...threadOf(t.context), { by: "student" as const, text: ans.ok ? "✅ موافق تنشروا كلامي" : "❌ لأ، خليه بيني وبينكم", at }].slice(-60);
  await cloud.admin!.from("tickets").update({ updated_at: at, context: { ...(t.context ?? {}), thread, student_read_at: at, quote_answer: { ok: ans.ok, at, feedback_id: feedbackId } } }).eq("id", id);
  const who = await cloud.emailProfile(userId).catch(() => null);
  await tellAdmins({
    appUrl,
    subject: ans.ok ? `⭐ ${nameOf(who)} وافق ننشر كلامه` : `${nameOf(who)} مش عايز كلامه يتنشر`,
    text: ans.ok ? `⭐ ${nameOf(who)} وافق — كلامه ظهر دلوقتي في أول صفحة توقّع:\n«${ctx.quote_ask.text.slice(0, 400)}»\n\nتقدر تخفيه في أي وقت من الإدارة ← الدعم ← آراء الطلاب.` : `${nameOf(who)} قال لأ — كلامه هيفضل بينك وبينه بس.`,
  }).catch(() => null);
  return { ok: true };
}

/** «💬 رد على الطالب» under a ticket on Telegram: the admin's next message becomes the reply. */
export const TICKET_BUTTON = /^tk:r:([0-9a-f-]{36})$/i;
/** «✅ اتحلت» on Telegram: ask the student to confirm (only the student closes it). */
export const TICKET_SOLVED = /^tk:s:([0-9a-f-]{36})$/i;
export async function askTicketSolved(chat: string, adminId: string, id: string, appUrl?: string): Promise<string> {
  const r = await answerTicket(id, "", { appUrl, byAdmin: adminId, resolve: true, skipChat: chat });
  if (!r.ok) return `⚠️ ماتسجلش (${r.error ?? "خطأ"}).`;
  return "✅ تمام. الطالب اتسأل «مشكلتك اتحلت؟» والمحادثة هتتقفل أول ما يأكد. لو قال لسه، هتوصلك رسالته هنا.";
}
const replyKey = (chat: string) => `tkr|${chat}`;
const REPLY_WINDOW_MS = 30 * 60_000;

export async function startTicketReply(chat: string, ticketId: string): Promise<OutMsg> {
  const t = await ticketRow(ticketId);
  if (!t) return { kind: "text", body: "⚠️ الرسالة دي مش موجودة." };
  await markTicketSeen(t.id).catch(() => {});
  await cloud.admin!.from("ai_cache").upsert({ key: replyKey(chat), answer: JSON.stringify({ id: t.id }), hits: 0, created_at: new Date().toISOString() });
  const who = await cloud.emailProfile(t.user_id).catch(() => null);
  const before = t.admin_reply ? `\n\n(اترد عليها قبل كده: «${t.admin_reply.slice(0, 200)}» — ردك الجديد هيتبعت كمان)` : "";
  return { kind: "text", body: `✍️ اكتب ردك على ${nameOf(who)} في الرسالة الجاية.\n\nآخر رسالة منه: «${lastStudentText(t).slice(0, 400)}»${before}\n\nأول ما تبعت، الرد هيوصله على تيليجرام + إيميل «تم الرد على رسالتك». (اكتب «إلغاء» لو مش عايز ترد)` };
}

/** The ticket this admin chat is replying to right now, if any (30-minute window). */
export async function pendingTicketReply(chat: string): Promise<string | null> {
  if (!cloud.cloudMode) return null;
  const { data } = await cloud.admin!.from("ai_cache").select("answer,created_at").eq("key", replyKey(chat)).maybeSingle();
  const row = data as { answer: string; created_at: string } | null;
  if (!row || Date.now() - new Date(row.created_at).getTime() > REPLY_WINDOW_MS) return null;
  try {
    const id = (JSON.parse(row.answer) as { id?: string }).id;
    return id && /^[0-9a-f-]{36}$/i.test(id) ? id : null;
  } catch {
    return null;
  }
}

export async function finishTicketReply(chat: string, adminId: string, text: string, appUrl?: string): Promise<OutMsg> {
  const id = await pendingTicketReply(chat);
  const body = await finishTicketReplyText(chat, adminId, text, appUrl, id);
  return id && body.startsWith("✅") ? { kind: "buttons", body, buttons: [{ id: `tk:s:${id}`, title: "✅ اتحلت — اطلب تأكيد الطالب" }, { id: `tk:r:${id}`, title: "💬 رد تاني" }] } : { kind: "text", body };
}
async function finishTicketReplyText(chat: string, adminId: string, text: string, appUrl: string | undefined, pending: string | null): Promise<string> {
  const id = pending;
  await cloud.admin!.from("ai_cache").delete().eq("key", replyKey(chat)).then(() => {}, () => {});
  if (!id) return "⚠️ مفيش رسالة دعم مستنية ردك.";
  if (/^(إلغاء|الغاء|الغي|cancel)$/i.test(text.trim())) return "تمام، اتلغى. الرسالة لسه مفتوحة.";
  const r = await answerTicket(id, text, { appUrl, byAdmin: adminId, skipChat: chat });
  if (!r.ok) return `⚠️ الرد ماتحفظش (${r.error ?? "خطأ"}). جرّب تاني أو رد من لوحة الإدارة.`;
  const told = reachText(r);
  return told ? `✅ الرد اتبعت للطالب على ${told}.` : "⚠️ الرد اتحفظ ويظهر للطالب في صفحة الدعم، بس ماوصلوش إشعار (مش مربوط بتيليجرام والإيميل ماتبعتش).";
}

/* ---------------- the admin talking to the bot ---------------- */

/** Is this Telegram chat linked to an admin account? Returns the admin's id. */
export async function adminOfChat(chat: string): Promise<string | null> {
  if (!cloud.cloudMode) return null;
  const { data } = await cloud.admin!.from("telegram_links").select("user_id").eq("chat_id", chat).is("opted_out_at", null).maybeSingle();
  const uid = (data as { user_id: string } | null)?.user_id;
  if (!uid) return null;
  return (await cloud.profileOf(uid).catch(() => null))?.role === "admin" ? uid : null;
}

const ADMIN_WORDS: Record<string, "menu" | "report" | "pending" | "tickets"> = {
  "/admin": "menu", admin: "menu", "ادمن": "menu", "أدمن": "menu", "الادمن": "menu", "لوحة": "menu", "لوحه": "menu", "الاداره": "menu", "الإدارة": "menu",
  "/report": "report", "تقرير": "report", "التقرير": "report",
  "/pending": "pending", "مستني": "pending", "المدفوعات": "pending", "الدفع": "pending",
  "/tickets": "tickets", "تذاكر": "tickets", "الدعم": "tickets", "دعم": "tickets",
};
export const ADMIN_BUTTON = /^adm:(menu|report|pending|tickets)$/;

/** What an admin typed (or tapped) → admin answer, or null to let the normal student bot handle it. */
export function adminIntent(text: string, replyId?: string): "menu" | "report" | "pending" | "tickets" | null {
  const b = replyId ? ADMIN_BUTTON.exec(replyId) : null;
  if (b) return b[1] as "menu";
  const t = text.trim().toLowerCase().replace(/^[^\p{L}/]+/u, "");
  return ADMIN_WORDS[t] ?? null;
}

const MENU_BUTTONS = [
  { id: "adm:report", title: "📊 تقرير دلوقتي" },
  { id: "adm:pending", title: "💰 المدفوعات المستنية" },
  { id: "adm:tickets", title: "🎧 رسائل الدعم المفتوحة" },
];

export async function adminReply(adminId: string, what: "menu" | "report" | "pending" | "tickets"): Promise<OutMsg[]> {
  const db = cloud.admin!;
  if (what === "menu") {
    const me = await cloud.emailProfile(adminId).catch(() => null);
    return [{ kind: "buttons", body: `👑 أهلًا يا ${nameOf(me, "مدير")} — إنت متسجّل هنا كـ «أدمن» في توقّع ✅\n\nهيوصلك هنا لوحده:\n• 💰 كل طلب اشتراك جديد بزرار ✅ فعّل / ❌ ارفض\n• ✅ تأكيد كل تفعيل أو رفض (منك أو من مشرف تاني)\n• 🎧 كل رسالة دعم جديدة\n• 📊 تقرير يومي\n\nونفس الكلام بيوصلك على الإيميل كمان.\nاكتب «ادمن» في أي وقت عشان القايمة دي.`, buttons: MENU_BUTTONS }];
  }
  if (what === "report") return [{ kind: "buttons", body: reportText(await adminStats(), cairoDay()), buttons: MENU_BUTTONS.slice(1) }];
  if (what === "pending") {
    const { data } = await db.from("payments").select("id,user_id,amount_egp,method,sender_phone,reference,created_at").eq("status", "pending").neq("method", "paymob").order("created_at", { ascending: true }).limit(5);
    const rows = (data ?? []) as { id: string; user_id: string; amount_egp: number; method: string; sender_phone: string; reference: string | null }[];
    if (!rows.length) return [{ kind: "text", body: "✅ مفيش أي دفع مستني تأكيدك دلوقتي." }];
    const out: OutMsg[] = [{ kind: "text", body: `💰 ${rows.length === 5 ? "أقدم 5" : rows.length} مدفوعات مستنية:` }];
    for (const r of rows) {
      const who = await cloud.emailProfile(r.user_id).catch(() => null);
      out.push({ kind: "buttons", body: `👤 ${nameOf(who)}\n💵 ${egp(r.amount_egp)} · ${METHOD[r.method] ?? r.method}\n📱 من: ${r.sender_phone}${r.reference ? ` · ${r.reference}` : ""}`, buttons: [{ id: `pay:ok:${r.id}`, title: "✅ وصل — فعّل" }, { id: `pay:no:${r.id}`, title: "❌ موصلش — ارفض" }] });
    }
    return out;
  }
  const { data } = await db.from("tickets").select("id,user_id,category,message,created_at").eq("status", "open").order("created_at", { ascending: true }).limit(5);
  const rows = (data ?? []) as { id: string; user_id: string; category: string; message: string }[];
  if (!rows.length) return [{ kind: "text", body: "✅ مفيش رسائل دعم مفتوحة." }];
  const cards = await Promise.all(rows.map(async (r, i): Promise<OutMsg> => ({ kind: "buttons", body: `${i + 1}. ${nameOf(await cloud.emailProfile(r.user_id).catch(() => null))}\n«${r.message.slice(0, 300)}»`, buttons: [{ id: `tk:r:${r.id}`, title: "💬 رد على الطالب" }] })));
  return [{ kind: "text", body: "🎧 رسائل الدعم المفتوحة — اضغط «💬 رد» تحت أي رسالة واكتب ردك هنا:" }, ...cards];
}


/** An analysis died mid-way and its credit came back on its own: the student hears it on Telegram + email. */
export async function analysisRefunded(uid: string, appUrl?: string): Promise<void> {
  await tellStudentEverywhere(uid, {
    appUrl,
    subject: "↩️ رجّعنالك رصيد التحليل",
    text: "التحليل الأخير وقف في النص لسبب عندنا 🙏 ورجّعنالك رصيده تلقائي — مخصمناش منك حاجة.\n\nارفع الملفات تاني من الموقع وهيكمّل عادي.",
  }).catch(() => null);
}

/**
 * Admin announcement on Telegram: every linked student in the audience (independent of email settings),
 * or only the admin's own chat for a test.
 */
export async function broadcastTelegram(target: { audience: "all" | "paid" | "free" } | { onlyUser: string }, subject: string, text: string, appUrl?: string): Promise<{ sent: number; total: number }> {
  if (!tgConfigured()) return { sent: 0, total: 0 };
  const db = cloud.admin!;
  let chats: string[] = [];
  if ("onlyUser" in target) {
    const { data } = await db.from("telegram_links").select("chat_id").eq("user_id", target.onlyUser).is("opted_out_at", null);
    chats = ((data ?? []) as { chat_id: string }[]).map((l) => l.chat_id);
  } else {
    const { data } = await cloud.allRows((a, b) => db.from("telegram_links").select("user_id,chat_id").is("opted_out_at", null).order("user_id").range(a, b), 50000);
    const links = (data ?? []) as { user_id: string; chat_id: string }[];
    if (links.length) {
      const now = new Date().toISOString();
      const allowed = new Set<string>();
      for (let i = 0; i < links.length; i += 500) {
        const { data: ps } = await db.from("profiles").select("id,paid_until,status").in("id", links.slice(i, i + 500).map((l) => l.user_id));
        for (const p of (ps ?? []) as { id: string; paid_until: string | null; status: string | null }[]) {
          if (p.status && p.status !== "active") continue;
          const paid = !!p.paid_until && p.paid_until > now;
          if (target.audience === "all" || (target.audience === "paid" ? paid : !paid)) allowed.add(p.id);
        }
      }
      chats = links.filter((l) => allowed.has(l.user_id)).map((l) => l.chat_id);
    }
  }
  const body = `📣 ${subject}\n\n${text}${siteUrl(appUrl) ? `\n\n${siteUrl(appUrl)}` : ""}`.slice(0, 4000);
  let sent = 0;
  for (let i = 0; i < chats.length; i += 10) {
    const r = await Promise.allSettled(chats.slice(i, i + 10).map((c) => sendTelegram(c, { kind: "text", body })));
    sent += r.filter((x) => x.status === "fulfilled").length;
  }
  return { sent, total: chats.length };
}
