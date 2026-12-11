/**
 * ⏳ 48 ساعة لكل طلب دعم — the team's promise, enforced by the clock.
 *
 *  - Every support conversation has 48 hours (from when it opened, or reopened) to be solved.
 *  - 12 hours before the end, the admins get «⚠️ فاضل 12 ساعة» with a reply button.
 *  - At 48 hours it closes by itself, «اتقفلت لانتهاء المدة من غير حل», and the student is told — with the
 *    right to a formal appeal («📜 تظلم رسمي»): a new, flagged request the admins can't miss (also 48 hours).
 *  - A message the TEAM started («✉️ ابعتله رسالة») that the student never answered just closes quietly.
 *  - One appeal per request; an appeal can't be appealed again.
 *
 * Everything lives in tickets.context (no migration): clock_from, sla_warned, expired, appeal_of, appealed.
 */
import * as cloud from "../cloud.js";
import { tellAdmins, tellStudentEverywhere, ticketLink } from "./notify.js";

export const SLA_MS = 48 * 3_600_000;
export const WARN_MS = 12 * 3_600_000;

type Msg = { by: "student" | "admin"; text: string; at: string };
export interface SlaCtx {
  thread?: Msg[];
  from_team?: boolean;
  clock_from?: string;
  sla_warned?: string;
  resolve_asked_at?: string;
  expired?: { at: string; reason: ExpireReason };
  appeal_of?: string;
  appealed?: string;
  quote_answer?: unknown;
}
export interface SlaTicket { id: string; user_id: string; message: string; status: string; created_at: string; context: SlaCtx | null }
export type ExpireReason = "no_solution" | "not_confirmed" | "no_reply" | "quiet";

const ms = (iso?: string | null) => (iso ? new Date(iso).getTime() : 0);

/** When the 48 hours end. */
export function deadlineOf(t: Pick<SlaTicket, "created_at" | "context">): number {
  return Math.max(ms(t.created_at), ms(t.context?.clock_from)) + SLA_MS;
}

/** Pure: where the clock stands. */
export function slaState(t: SlaTicket, now: Date): "closed" | "overdue" | "warn" | "ok" {
  if (t.status === "closed") return "closed";
  const left = deadlineOf(t) - now.getTime();
  return left <= 0 ? "overdue" : left <= WARN_MS ? "warn" : "ok";
}

/** Pure: why it ends unsolved. */
export function expireReason(t: SlaTicket): ExpireReason {
  const ctx = t.context ?? {};
  const studentSpoke = (ctx.thread ?? []).some((m) => m.by === "student");
  // A chat the team started (thanks, «ليه اشتركت؟») or a «ننشر كلامك؟» that was answered isn't a problem report.
  if (ctx.from_team) return studentSpoke ? "quiet" : "no_reply";
  if (ctx.quote_answer) return "quiet";
  if (ctx.resolve_asked_at) return "not_confirmed";
  return "no_solution";
}

/** Pure: the student may file one formal appeal against a request that expired unsolved. */
export function canAppeal(t: SlaTicket): boolean {
  const ctx = t.context ?? {};
  return t.status === "closed" && !!ctx.expired && (ctx.expired.reason === "no_solution" || ctx.expired.reason === "not_confirmed") && !ctx.appeal_of && !ctx.appealed;
}

/** Pure: is the team the one who owes the next move? (warn only then) */
export function waitingOnTeam(t: SlaTicket): boolean {
  const thread = t.context?.thread ?? [];
  const last = thread[thread.length - 1];
  if (t.context?.from_team) return last?.by === "student";
  return !last || last.by === "student";
}

async function once(key: string): Promise<boolean> {
  const { error } = await cloud.admin!.from("ops_claims").insert({ key: key.slice(0, 200) });
  return !error;
}

const studentText = (t: SlaTicket) => {
  const mine = (t.context?.thread ?? []).filter((m) => m.by === "student");
  return (mine.length ? mine[mine.length - 1].text : t.context?.from_team ? "" : t.message).slice(0, 200);
};

/** Runs on the ops sweep (every ~5 minutes): warn at 36 h, close at 48 h. */
export async function enforceSla(appUrl: string, now = new Date()): Promise<{ warned: number; expired: number }> {
  const db = cloud.admin!;
  const out = { warned: 0, expired: 0 };
  // Anything older than 36 h that is still open (reopened ones are checked against clock_from below).
  const { data, error } = await db.from("tickets").select("id,user_id,message,status,created_at,context").in("status", ["open", "answered"]).lt("created_at", new Date(now.getTime() - (SLA_MS - WARN_MS)).toISOString()).order("created_at").limit(200);
  if (error) return out;
  for (const t of (data as SlaTicket[]) ?? []) {
    const state = slaState(t, now);
    const ctx: SlaCtx = { ...(t.context ?? {}) };
    if (state === "warn" && !ctx.sla_warned && waitingOnTeam(t) && expireReason(t) !== "quiet") {
      if (!(await once(`slawarn:${t.id}:${deadlineOf(t)}`))) continue;
      const who = await cloud.emailProfile(t.user_id).catch(() => null);
      const name = (who as { full_name?: string | null } | null)?.full_name || "طالب";
      const hours = Math.max(1, Math.round((deadlineOf(t) - now.getTime()) / 3_600_000));
      const appeal = ctx.appeal_of ? "📜 ده تظلم رسمي — " : "";
      const body = `⚠️ ${appeal}فاضل ${hours} ساعة على رسالة دعم ${name} قبل ما تتقفل لوحدها «من غير حل».\n\n«${studentText(t)}»`;
      await tellAdmins({ appUrl, subject: `⚠️ فاضل ${hours} ساعة على رسالة ${name}`, text: `${body}\n\nرد من لوحة الإدارة ← الدعم.`, tg: { kind: "buttons", body, buttons: [{ id: `tk:r:${t.id}`, title: "💬 رد على الطالب" }] } }).catch(() => null);
      await db.from("tickets").update({ context: { ...ctx, sla_warned: now.toISOString() } }).eq("id", t.id);
      out.warned++;
      continue;
    }
    if (state !== "overdue") continue;
    const reason = expireReason(t);
    const at = now.toISOString();
    const closed = { ...ctx, expired: { at, reason } };
    const { error: upErr } = await db.from("tickets").update({ status: "closed", updated_at: at, context: closed }).eq("id", t.id).neq("status", "closed");
    if (upErr) continue;
    out.expired++;
    if (reason === "no_reply" || reason === "quiet") continue; // a team-started chat ending: nothing to tell anyone
    const link = ticketLink(appUrl, t.id);
    const isAppeal = !!ctx.appeal_of;
    const why = reason === "not_confirmed" ? "الفريق قال إن مشكلتك اتحلت، ومأكدتش خلال المدة." : "عدّت 48 ساعة ومشكلتك ماتحلتش.";
    await tellStudentEverywhere(t.user_id, {
      appUrl,
      subject: isAppeal ? "⏱️ التظلم بتاعك اتقفل لانتهاء المدة" : "⏱️ طلب الدعم اتقفل لانتهاء المدة — من حقك تتظلم",
      text: isAppeal
        ? `⏱️ التظلم الرسمي بتاعك اتقفل لانتهاء مدة الـ48 ساعة.\nإحنا آسفين إننا ماوصلناش لحل في الوقت ده 🙏 الإدارة اتبلّغت بيه بالاسم وهتتواصل معاك.\n\n👉 ${link}`
        : `⏱️ طلب الدعم بتاعك اتقفل تلقائيًا لانتهاء المدة.\n${why}\n\n📜 من حقك تقدّم «تظلم رسمي» — بيوصل للإدارة مباشرة كأولوية، وليه 48 ساعة جديدة.\n👉 ${link}`,
      cta: { label: isAppeal ? "افتح الطلب" : "📜 قدّم تظلم رسمي", url: link },
    }).catch(() => null);
    const who = await cloud.emailProfile(t.user_id).catch(() => null);
    const name = (who as { full_name?: string | null } | null)?.full_name || "طالب";
    await tellAdmins({
      appUrl,
      subject: `⏱️ ${isAppeal ? "تظلم رسمي" : "رسالة دعم"} اتقفلت من غير حل — ${name}`,
      text: `⏱️ ${isAppeal ? "📜 التظلم الرسمي" : "رسالة الدعم"} بتاعة ${name} اتقفلت لوحدها بعد 48 ساعة من غير حل.\n\n«${studentText(t)}»\n\n${isAppeal ? "🚨 ده كان تظلم — كلّمه بنفسك." : "الطالب اتبلّغ وعنده حق التظلم الرسمي."}`,
    }).catch(() => null);
  }
  return out;
}

/** «📜 قدّم تظلم رسمي»: a new, flagged request linked to the expired one (once per request). */
export async function appealTicket(id: string, uid: string, text: string, appUrl?: string): Promise<{ ok: boolean; id?: string; error?: string }> {
  const db = cloud.admin!;
  const { data } = await db.from("tickets").select("id,user_id,message,status,created_at,context,category").eq("id", id).maybeSingle();
  const t = data as (SlaTicket & { category: string }) | null;
  if (!t || t.user_id !== uid) return { ok: false, error: "not_found" };
  if (!canAppeal(t)) return { ok: false, error: t.context?.appealed ? "already" : "not_allowed" };
  const body = text.trim().slice(0, 3800);
  const now = new Date().toISOString();
  const { data: made, error } = await db.from("tickets").insert({
    user_id: uid,
    category: t.category,
    message: `📜 تظلم رسمي: ${body}`,
    status: "open",
    context: { appeal_of: t.id, formal: true, original: t.message.slice(0, 500) },
  }).select("id").single();
  if (error || !made) return { ok: false, error: error?.message.slice(0, 160) ?? "insert_failed" };
  const appealId = (made as { id: string }).id;
  await db.from("tickets").update({ context: { ...(t.context ?? {}), appealed: appealId }, updated_at: now }).eq("id", t.id);
  const who = await cloud.emailProfile(uid).catch(() => null);
  const name = (who as { full_name?: string | null } | null)?.full_name || "طالب";
  const msg = `🚨📜 تظلم رسمي من ${name}\n\nطلبه الأصلي اتقفل بعد 48 ساعة من غير حل:\n«${t.message.slice(0, 300)}»\n\nتظلّمه:\n«${body.slice(0, 1200)}»\n\n⏳ قدامك 48 ساعة.`;
  await Promise.all([
    tellAdmins({ appUrl, subject: `🚨 تظلم رسمي من ${name}`, text: `${msg}\n\nرد من لوحة الإدارة ← الدعم.`, tg: { kind: "buttons", body: msg, buttons: [{ id: `tk:r:${appealId}`, title: "💬 رد على التظلم" }] } }).catch(() => null),
    tellStudentEverywhere(uid, {
      appUrl,
      subject: "📜 وصلنا تظلمك الرسمي",
      text: `📜 وصلنا تظلمك الرسمي ✅ ووصل للإدارة مباشرة كأولوية.\nقدامنا 48 ساعة نحلها — وهتتابع كل خطوة من هنا:\n👉 ${ticketLink(appUrl, appealId)}`,
      cta: { label: "تابع التظلم", url: ticketLink(appUrl, appealId) },
    }).catch(() => null),
  ]);
  return { ok: true, id: appealId };
}
