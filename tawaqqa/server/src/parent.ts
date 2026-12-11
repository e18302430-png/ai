/**
 * «👨‍👩‍👦 ولي الأمر هو العميل»: a private link the student sends to a parent. The parent opens it without an
 * account, sees what their child really studied this week (from the platform's own records, nothing invented),
 * and can pay for the child from the same page: Vodafone Cash / InstaPay + the transfer screenshot.
 *
 * The link carries the student's id and an HMAC, so it can't be guessed or edited into another student's page.
 */
import crypto from "node:crypto";
import * as cloud from "./cloud.js";

const KEY = () => process.env.PARENT_LINK_SECRET?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY || "tawaqqa-dev-parent";
const sigOf = (raw: Buffer, kind = "parent") => crypto.createHmac("sha256", KEY()).update(`${kind}:${raw.toString("hex")}`).digest().subarray(0, 9);

/** 34 url-safe characters: 16 bytes of id + 9 bytes of signature. */
export function parentToken(uid: string, kind = "parent"): string {
  const raw = Buffer.from(uid.replace(/-/g, ""), "hex");
  return raw.toString("base64url") + sigOf(raw, kind).toString("base64url");
}

/**
 * The sibling-discount link has its OWN signature: forwarded in a family group it gives the discount only,
 * never the child's report (/p/…) or the weekly Telegram report.
 */
export const familyToken = (uid: string) => parentToken(uid, "family");
export const familyUid = (token: string) => parentUid(token, "family");

export function parentUid(token: string, kind = "parent"): string | null {
  if (!/^[A-Za-z0-9_-]{34}$/.test(token)) return null;
  const raw = Buffer.from(token.slice(0, 22), "base64url");
  const sig = Buffer.from(token.slice(22), "base64url");
  if (raw.length !== 16 || sig.length !== 9 || !crypto.timingSafeEqual(sig, sigOf(raw, kind))) return null;
  const h = raw.toString("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export interface ParentReport {
  name: string;
  paid: boolean;
  paidUntil: string | null;
  pending: boolean;
  week: { minutes: number; activeDays: number; questions: number; mastered: number };
  subjects: { subject: string; top: string[]; mastered: number; total: number }[];
  nextExam: { subject: string; days: number } | null;
  since: string | null;
  pay?: { vodafone_cash: string; instapay: string };
}

const cairoDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
type Topic = { id: string; name: string; probability?: number };

/** Pure: turns the rows into the parent's report (unit-tested). */
export function buildParentReport(input: {
  profile: { full_name: string | null; paid_until: string | null } | null;
  analyses: { subject: string; result: { topics?: Topic[] } | null; mastery: Record<string, number> | null; exam_date: string | null; created_at: string; updated_at: string }[];
  focus: { minutes: number; started_at: string }[];
  attempts: { answers: unknown[] | null; submitted_at: string | null }[];
  visits: { created_at: string }[];
  exams: { subject: string; exam_at: string }[];
  pending: boolean;
  now: Date;
}): ParentReport {
  const { now } = input;
  const weekAgo = now.getTime() - 7 * 86_400_000;
  const inWeek = (iso: string | null) => !!iso && new Date(iso).getTime() >= weekAgo;
  const first = (input.profile?.full_name ?? "").trim().split(/\s+/)[0] ?? "";
  const paidUntil = input.profile?.paid_until ?? null;
  // Newest analysis per subject.
  const bySubject = new Map<string, (typeof input.analyses)[number]>();
  for (const a of input.analyses) { const cur = bySubject.get(a.subject); if (!cur || a.created_at > cur.created_at) bySubject.set(a.subject, a); }
  const subjects = [...bySubject.values()].map((a) => {
    const topics = [...(a.result?.topics ?? [])].sort((x, y) => (y.probability ?? 0) - (x.probability ?? 0));
    const mastery = a.mastery ?? {};
    return { subject: a.subject, top: topics.slice(0, 3).map((t) => t.name), mastered: topics.filter((t) => (mastery[t.id] ?? 0) >= 2).length, total: topics.length };
  });
  const minutes = input.focus.filter((f) => inWeek(f.started_at)).reduce((s, f) => s + (f.minutes || 0), 0);
  const days = new Set([...input.visits.filter((v) => inWeek(v.created_at)).map((v) => cairoDay(new Date(v.created_at))), ...input.focus.filter((f) => inWeek(f.started_at)).map((f) => cairoDay(new Date(f.started_at)))]);
  const questions = input.attempts.filter((a) => inWeek(a.submitted_at)).reduce((s, a) => s + (Array.isArray(a.answers) ? a.answers.length : 0), 0);
  // Next exam: the exams table first, else an analysis exam date.
  const upcoming = [
    ...input.exams.map((e) => ({ subject: e.subject, at: new Date(e.exam_at).getTime() })),
    ...input.analyses.filter((a) => a.exam_date).map((a) => ({ subject: a.subject, at: new Date(`${a.exam_date}T09:00:00+02:00`).getTime() })),
  ].filter((e) => e.at > now.getTime()).sort((a, b) => a.at - b.at)[0];
  const since = input.analyses.reduce<string | null>((m, a) => (!m || a.created_at < m ? a.created_at : m), null);
  return {
    name: first,
    paid: !!paidUntil && new Date(paidUntil).getTime() > now.getTime(),
    paidUntil,
    pending: input.pending,
    week: { minutes, activeDays: days.size, questions, mastered: subjects.reduce((s, x) => s + x.mastered, 0) },
    subjects: subjects.slice(0, 6),
    nextExam: upcoming ? { subject: upcoming.subject, days: Math.max(0, Math.ceil((upcoming.at - now.getTime()) / 86_400_000)) } : null,
    since,
  };
}

export async function parentReport(uid: string, now = new Date()): Promise<ParentReport> {
  const db = cloud.admin!;
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString();
  const [profile, analyses, focus, attempts, visits, exams, pending] = await Promise.all([
    db.from("profiles").select("full_name,paid_until").eq("id", uid).maybeSingle(),
    db.from("analyses").select("subject,result,mastery,exam_date,created_at,updated_at").eq("user_id", uid).order("created_at", { ascending: false }).limit(20),
    db.from("focus_sessions").select("minutes,started_at").eq("user_id", uid).gte("started_at", weekAgo).limit(500),
    db.from("learning_attempts").select("answers,submitted_at").eq("user_id", uid).gte("submitted_at", weekAgo).limit(500),
    db.from("app_events").select("created_at").eq("user_id", uid).eq("kind", "visit").gte("created_at", weekAgo).limit(2000),
    db.from("exams").select("subject,exam_at").eq("user_id", uid).gte("exam_at", now.toISOString()).order("exam_at").limit(5),
    db.from("payments").select("id").eq("user_id", uid).eq("status", "pending").limit(1),
  ]);
  const { data: settings } = await db.from("app_settings").select("value").eq("key", "public.payments").maybeSingle();
  const v = ((settings as { value?: Record<string, string> } | null)?.value ?? {}) as Record<string, string>;
  const pay = { vodafone_cash: (v.vodafone_cash || process.env.PAY_VODAFONE_CASH || "").trim(), instapay: (v.instapay || process.env.PAY_INSTAPAY || "").trim() };
  const report = buildParentReport({
    profile: profile.data as never,
    analyses: (analyses.data ?? []) as never,
    focus: (focus.data ?? []) as never,
    attempts: (attempts.data ?? []) as never,
    visits: (visits.data ?? []) as never,
    exams: (exams.data ?? []) as never,
    pending: !!(pending.data ?? []).length,
    now,
  });
  return { ...report, pay };
}

/** The parent sends the transfer: store the screenshot and a pending payment for the child. */
export async function parentPayment(uid: string, p: { plan_code: string; amount_egp: number; method: "vodafone_cash" | "instapay"; sender: string; receipt: Buffer; type: string }): Promise<string> {
  const db = cloud.admin!;
  const ext = p.type === "image/png" ? "png" : p.type === "image/webp" ? "webp" : "jpg";
  const path = `${uid}/parent-${crypto.randomUUID()}.${ext}`;
  const up = await db.storage.from("receipts").upload(path, p.receipt, { contentType: p.type });
  if (up.error) throw new Error(`receipt upload: ${up.error.message}`);
  const { data, error } = await db.from("payments").insert({ user_id: uid, plan_code: p.plan_code, amount_egp: p.amount_egp, method: p.method, sender_phone: p.sender, reference: "👨‍👩‍👦 ولي الأمر دفع من صفحة التقرير", receipt_path: path }).select("id").single();
  if (error) throw new Error(`payment insert: ${error.message}`);
  return (data as { id: string }).id;
}

/* ───────── «📩 تقرير الجمعة»: the parent subscribes once on Telegram, the report comes every Friday ───────── */
const subKey = (uid: string) => `parent.tg.${uid}`;

/** Telegram deep-link payload for a parent: «P» + the report token (35 chars, inside Telegram's 64). */
export const PARENT_START = /^P([A-Za-z0-9_-]{34})$/;

export async function subscribeParent(uid: string, chatId: string): Promise<boolean> {
  const db = cloud.admin!;
  const { data } = await db.from("app_settings").select("value").eq("key", subKey(uid)).maybeSingle();
  const chats = new Set<string>(((data as { value?: { chats?: string[] } } | null)?.value?.chats ?? []).slice(0, 4));
  const fresh = !chats.has(chatId);
  chats.add(chatId);
  const { error } = await db.from("app_settings").upsert({ key: subKey(uid), value: { chats: [...chats], at: new Date().toISOString() }, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
  return fresh;
}

/** The Friday message (pure). */
export function parentWeeklyText(r: ParentReport, url: string): string {
  const who = r.name || "ابنك/بنتك";
  const hm = (m: number) => (m < 60 ? `${m} دقيقة` : `${Math.floor(m / 60)} ساعة${m % 60 ? ` و${m % 60} دقيقة` : ""}`);
  const quiet = !r.week.minutes && !r.week.questions && !r.week.activeDays;
  return [
    `📩 تقرير ${who} الأسبوعي من «توقّع»`,
    "",
    quiet
      ? `${who} مافتحش المذاكرة على المنصة الأسبوع ده. ممكن تسأله بهدوء محتاج إيه عشان يرجع 💜`
      : [`⏱ وقت مذاكرة مركّزة: ${hm(r.week.minutes)}`, `📅 ذاكر ${r.week.activeDays} أيام من ٧`, `✍️ حل ${r.week.questions} سؤال`, `✅ أتقن ${r.week.mastered} درس`].join("\n"),
    r.nextExam ? `\n⏳ امتحان ${r.nextExam.subject} ${r.nextExam.days <= 1 ? "بكرة" : `بعد ${r.nextExam.days} يوم`}` : "",
    r.subjects.length ? `\n📚 ${r.subjects.map((s) => `${s.subject}${s.total ? ` (${s.mastered}/${s.total})` : ""}`).join(" · ")}` : "",
    "",
    r.paid ? "✅ الاشتراك شغال." : `💜 ${who} لسه مش مشترك. تقدر تشترك له من هنا (من ٢٠ جنيه، وفيه ضمان استرجاع ٧ أيام):`,
    `🔗 التقرير كامل: ${url}`,
    "",
    "عشان توقف التقرير ابعت «وقف التقرير».",
  ].filter((x) => x !== "").join("\n");
}

export async function unsubscribeParentChat(chatId: string): Promise<number> {
  const db = cloud.admin!;
  const { data } = await db.from("app_settings").select("key,value").like("key", "parent.tg.%").limit(5000);
  let n = 0;
  for (const row of (data ?? []) as { key: string; value: { chats?: string[] } }[]) {
    const chats = (row.value?.chats ?? []).filter((c) => c !== chatId);
    if (chats.length === (row.value?.chats ?? []).length) continue;
    n++;
    if (chats.length) await db.from("app_settings").upsert({ key: row.key, value: { ...row.value, chats }, updated_at: new Date().toISOString() });
    else await db.from("app_settings").delete().eq("key", row.key);
  }
  return n;
}

/** Every Friday morning (Cairo), once per parent chat per week. */
export async function sendParentWeeklies(send: (chat: string, text: string) => Promise<unknown>, appUrl: string, now = new Date(), force = false): Promise<number> {
  const db = cloud.admin!;
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "Africa/Cairo", weekday: "short", hour: "2-digit", hourCycle: "h23" }).formatToParts(now).map((p) => [p.type, p.value]));
  if (!force && (parts.weekday !== "Fri" || Number(parts.hour) < 6 || Number(parts.hour) > 13)) return 0;
  const day = cairoDay(now);
  const { data } = await db.from("app_settings").select("key,value").like("key", "parent.tg.%").limit(2000);
  let sent = 0;
  for (const row of (data ?? []) as { key: string; value: { chats?: string[] } }[]) {
    const uid = row.key.slice("parent.tg.".length);
    const chats = row.value?.chats ?? [];
    if (!chats.length) continue;
    const report = await parentReport(uid, now).catch(() => null);
    if (!report) continue;
    const text = parentWeeklyText(report, `${appUrl}/p/${parentToken(uid)}`);
    for (const chat of chats) {
      const { error: dup } = await db.from("telegram_events").insert({ id: `pweekly:${uid}:${chat}:${day}`, direction: "out", chat_id: chat, user_id: uid, kind: "parent_weekly", status: "queued" });
      if (dup) continue;
      await send(chat, text).then(() => sent++, (e: Error) => console.error("parent weekly", e.message));
    }
  }
  return sent;
}
