/**
 * Email reminders («توقّع بيفكّرك»). A Vercel cron calls /api/cron/reminders every 15 minutes;
 * computeDue() decides what is due now (pure, unit-tested), sendEmail() delivers via Resend,
 * and each reminder key is stored in reminders_sent so it goes out exactly once.
 * All times are Africa/Cairo.
 */

export interface LectureRow {
  id: string;
  user_id: string;
  subject: string;
  weekday: number; // 0 = Sunday
  start_time: string; // "HH:MM[:SS]"
  place: string | null;
  remind_min: number;
}
export interface ExamRow {
  id: string;
  user_id: string;
  subject: string;
  exam_at: string; // ISO
  place: string | null;
}
export interface ProfileRow {
  id: string;
  email: string | null;
  full_name: string | null;
  lang: "ar" | "en";
  email_lectures: boolean;
  email_exams: boolean;
  email_daily: boolean;
  email_weekly: boolean;
}
export interface FocusTopic {
  user_id: string;
  subject: string;
  topic: string;
  probability: number;
}
export interface Due {
  key: string;
  user_id: string;
  kind: "lecture" | "exam" | "daily" | "weekly";
  subject: string;
  html: string;
}

const TZ = "Africa/Cairo";
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const LATE_WINDOW = 45 * MIN; // don't send a reminder that is more than 45 min late

/** Cairo wall-clock parts for a UTC instant. */
export function cairo(d: Date) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday);
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), minute: Number(p.minute), weekday };
}

/** UTC instant of a Cairo wall-clock date+time (handles DST by probing the offset). */
export function fromCairo(date: string, time: string): Date {
  const [h, m] = time.split(":").map(Number);
  const guess = new Date(`${date}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00Z`);
  const c = cairo(guess);
  const shown = Date.UTC(Number(c.date.slice(0, 4)), Number(c.date.slice(5, 7)) - 1, Number(c.date.slice(8, 10)), c.hour, c.minute);
  return new Date(guess.getTime() - (shown - guess.getTime()));
}

function addDays(date: string, n: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The next start (≥ now − 1h) of a weekly lecture. */
export function nextOccurrence(l: Pick<LectureRow, "weekday" | "start_time">, now: Date): Date {
  const c = cairo(now);
  for (let i = 0; i < 8; i++) {
    const date = addDays(c.date, i);
    const wd = cairo(fromCairo(date, "12:00")).weekday;
    if (wd !== l.weekday) continue;
    const at = fromCairo(date, l.start_time);
    if (at.getTime() > now.getTime() - HOUR) return at;
  }
  return fromCairo(addDays(c.date, 7), l.start_time);
}

const EXAM_STAGES = [
  { id: "d7", before: 7 * DAY },
  { id: "d3", before: 3 * DAY },
  { id: "d1", before: 1 * DAY },
  { id: "h3", before: 3 * HOUR },
] as const;

export function computeDue(args: {
  now: Date;
  profiles: ProfileRow[];
  lectures: LectureRow[];
  exams: ExamRow[];
  focus: FocusTopic[];
  doneLast7: Record<string, number>; // user_id → tasks completed in the last 7 days
  sent: Set<string>;
  appUrl: string;
}): Due[] {
  const { now, sent } = args;
  const byId = new Map(args.profiles.filter((p) => p.email).map((p) => [p.id, p]));
  const out: Due[] = [];
  const push = (d: Omit<Due, "html">, html: string) => {
    if (!sent.has(d.key)) out.push({ ...d, html });
  };
  const c = cairo(now);

  for (const l of args.lectures) {
    const p = byId.get(l.user_id);
    if (!p?.email_lectures) continue;
    const at = nextOccurrence(l, now);
    const remindAt = at.getTime() - l.remind_min * MIN;
    if (now.getTime() >= remindAt && now.getTime() < at.getTime() && now.getTime() - remindAt <= LATE_WINDOW) {
      push({ key: `lecture:${l.id}:${cairo(at).date}`, user_id: p.id, kind: "lecture", subject: subjectLine("lecture", p.lang, l.subject) }, lectureEmail(p, l, at, args.appUrl));
    }
  }

  for (const e of args.exams) {
    const p = byId.get(e.user_id);
    if (!p?.email_exams) continue;
    const at = new Date(e.exam_at).getTime();
    for (const s of EXAM_STAGES) {
      // Wide windows: the daily cron (07:10 Cairo) must still catch the night-before and exam-morning
      // reminders. Day stages: 4 h early → 12 h late. h3: from 6 h before the exam until 1 h before.
      const t = at - s.before;
      const from = t - (s.before >= DAY ? 4 * HOUR : 3 * HOUR);
      const until = Math.min(at - HOUR, s.before >= DAY ? t + 12 * HOUR : at - HOUR);
      if (now.getTime() >= from && now.getTime() < until) {
        push({ key: `exam:${e.id}:${s.id}`, user_id: p.id, kind: "exam", subject: subjectLine(s.id, p.lang, e.subject) }, examEmail(p, e, s.id, args.focus.filter((f) => f.user_id === p.id && f.subject === e.subject), args.appUrl));
      }
    }
  }

  // Daily plan in the 06:00–09:59 morning window, weekly report on Friday mornings (Cairo).
  // Wide windows + per-date keys: works with Vercel Hobby's single daily cron (05:10 UTC = 07:10/08:10 Cairo)
  // and never double-sends when a more frequent pinger is added.
  for (const p of byId.values()) {
    if (p.email_daily && c.hour >= 6 && c.hour <= 9) {
      const todays = args.lectures.filter((l) => l.user_id === p.id && l.weekday === c.weekday);
      const soon = args.exams.filter((e) => e.user_id === p.id && new Date(e.exam_at).getTime() - now.getTime() < 7 * DAY && new Date(e.exam_at) > now);
      const focus = args.focus.filter((f) => f.user_id === p.id).slice(0, 3);
      // Only when there is something today or this week: no identical email every morning (it also
      // spends the email quota the sign-in codes need).
      if (todays.length || soon.length)
        push({ key: `daily:${p.id}:${c.date}`, user_id: p.id, kind: "daily", subject: subjectLine("daily", p.lang, "") }, dailyEmail(p, todays, soon, focus, now, args.appUrl));
    }
    if (p.email_weekly && c.weekday === 5 && c.hour >= 6 && c.hour <= 9) {
      const soon = args.exams.filter((e) => e.user_id === p.id && new Date(e.exam_at) > now && new Date(e.exam_at).getTime() - now.getTime() < 14 * DAY);
      push({ key: `weekly:${p.id}:${c.date}`, user_id: p.id, kind: "weekly", subject: subjectLine("weekly", p.lang, "") }, weeklyEmail(p, args.doneLast7[p.id] ?? 0, soon, now, args.appUrl));
    }
  }
  return out;
}

/* ───────────── templates (inline-styled, RTL, work in Gmail/Outlook) ───────────── */

const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
const first = (p: ProfileRow) => esc((p.full_name || "").split(" ")[0] || (p.lang === "ar" ? "يا بطل" : "there"));
// Students in Saudi Arabia / the Gulf read these too: say which clock it is.
const fmtTime = (d: Date, lang: string) => `${d.toLocaleTimeString(lang === "ar" ? "ar-EG" : "en-GB", { timeZone: TZ, hour: "numeric", minute: "2-digit" })} ${lang === "ar" ? "(بتوقيت القاهرة)" : "(Cairo time)"}`;
const fmtDate = (d: Date, lang: string) => d.toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });

function subjectLine(kind: string, lang: string, subject: string) {
  const ar: Record<string, string> = {
    lecture: `⏰ محاضرة ${subject} قربت`,
    d7: `📅 فاضل أسبوع على امتحان ${subject}`,
    d3: `🔥 فاضل 3 أيام على امتحان ${subject}`,
    d1: `🌙 امتحان ${subject} بكرة — خطة الليلة`,
    h3: `💜 امتحان ${subject} كمان 3 ساعات — بالتوفيق`,
    daily: "☀️ خطة النهارده من توقّع",
    weekly: "📊 تقريرك الأسبوعي من توقّع",
  };
  const en: Record<string, string> = {
    lecture: `⏰ ${subject} lecture soon`,
    d7: `📅 One week to your ${subject} exam`,
    d3: `🔥 3 days to your ${subject} exam`,
    d1: `🌙 ${subject} exam tomorrow — tonight's plan`,
    h3: `💜 ${subject} exam in 3 hours — good luck`,
    daily: "☀️ Today's plan from Tawaqqa",
    weekly: "📊 Your weekly Tawaqqa report",
  };
  return (lang === "ar" ? ar : en)[kind] ?? "Tawaqqa";
}

/** Signed one-click unsubscribe link (HMAC of the user id). */
import { isPhoneAlias } from "./phoneLogin.js";
import { createHmac, timingSafeEqual } from "node:crypto";
const unsubSecret = () => process.env.CRON_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "dev-secret";
export function unsubscribeToken(uid: string) {
  return createHmac("sha256", unsubSecret()).update(`unsub:${uid}`).digest("base64url").slice(0, 32);
}
export function verifyUnsubscribe(uid: string, token: string) {
  const a = Buffer.from(unsubscribeToken(uid));
  const b = Buffer.from(String(token));
  return a.length === b.length && timingSafeEqual(a, b);
}
export const unsubscribeUrl = (appUrl: string, uid: string) => `${appUrl}/api/unsubscribe?u=${uid}&t=${unsubscribeToken(uid)}`;

const EMAIL_HEADER = `${(process.env.APP_URL || "https://tawaqqa.gaddedhaeg.com").replace(/\/$/, "")}/brand/email-header.png`;
function layout(p: ProfileRow, title: string, body: string, cta: { label: string; url: string }) {
  const rtl = p.lang === "ar";
  return `<!doctype html><html lang="${p.lang}" dir="${rtl ? "rtl" : "ltr"}"><body style="margin:0;background:#FAF8F3;font-family:Tahoma,Arial,sans-serif;color:#14161F">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FAF8F3;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #E6E2D8">
<tr><td style="background-color:#2445C8;padding:0"><img src="${EMAIL_HEADER}" width="560" alt="${rtl ? "توقّع" : "Tawaqqa"}" style="display:block;width:100%;max-width:560px;height:auto;border:0;color:#ffffff;font-size:22px;font-weight:bold"></td></tr>
<tr><td style="padding:18px 24px 0;font-size:18px;font-weight:bold;color:#14161F;text-align:${rtl ? "right" : "left"}">${esc(title)}</td></tr>
<tr><td style="padding:22px 24px;font-size:15px;line-height:1.8;text-align:${rtl ? "right" : "left"}">${body}
<p style="margin:22px 0 0"><a href="${cta.url}" style="display:inline-block;background:#2445C8;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:12px;font-weight:bold">${esc(cta.label)}</a></p></td></tr>
<tr><td style="padding:14px 24px;background:#F3F0E8;color:#5B6070;font-size:12px;text-align:${rtl ? "right" : "left"}">${rtl ? "بتوصلك الرسالة دي لأنك مفعّل التذكيرات في توقّع." : "You get this because reminders are on in Tawaqqa."} <a href="${cta.url.split("/").slice(0, 3).join("/")}/api/unsubscribe?u=${p.id}&t=${unsubscribeToken(p.id)}" style="color:#5B6070">${rtl ? "إيقاف كل الإيميلات" : "Unsubscribe from all"}</a></td></tr>
</table></td></tr></table></body></html>`;
}

const li = (items: string[]) => (items.length ? `<ul style="padding-${"inline-start"}:18px;margin:8px 0">${items.map((i) => `<li style="margin:4px 0">${i}</li>`).join("")}</ul>` : "");

function lectureEmail(p: ProfileRow, l: LectureRow, at: Date, appUrl: string) {
  const ar = p.lang === "ar";
  const body = ar
    ? `<p>أهلًا ${first(p)} 👋</p><p>محاضرة <b>${esc(l.subject)}</b> الساعة <b>${fmtTime(at, "ar")}</b>${l.place ? ` في <b>${esc(l.place)}</b>` : ""}.</p><p>نصيحة: راجع آخر محاضرة 5 دقايق قبل ما تدخل، وركّز على أي جملة الدكتور يقول عليها «مهم» — اكتبها وضيفها في ملاحظات المادة على توقّع.</p>`
    : `<p>Hi ${first(p)} 👋</p><p><b>${esc(l.subject)}</b> lecture at <b>${fmtTime(at, "en")}</b>${l.place ? ` in <b>${esc(l.place)}</b>` : ""}.</p><p>Tip: skim the last lecture for 5 minutes, and note anything the professor calls "important".</p>`;
  return layout(p, ar ? "تذكير بمحاضرة" : "Lecture reminder", body, { label: ar ? "افتح جدولي" : "Open my schedule", url: `${appUrl}/` });
}

function examEmail(p: ProfileRow, e: ExamRow, stage: string, focus: FocusTopic[], appUrl: string) {
  const ar = p.lang === "ar";
  const at = new Date(e.exam_at);
  const topics = focus.slice(0, 5).map((f) => `${esc(f.topic)} <span style="color:#6a4ce2">(${Math.round(f.probability * 100)}%)</span>`);
  const advice: Record<string, [string, string]> = {
    d7: ["أسبوع كفاية جدًا لو ماشي بالخطة. ابدأ بالمواضيع الأعلى احتمالًا وحل امتحان تجريبي آخر الأسبوع.", "A week is plenty if you follow the plan. Start with the most likely topics."],
    d3: ["وقت المراجعة النشطة: بطاقات المراجعة + امتحان تجريبي كامل في وقته.", "Time for active recall: flashcards + one full timed mock exam."],
    d1: ["الليلة: ورقة الصفحة الواحدة + ملخص ليلة الامتحان، ونام بدري — النوم بيثبّت المذاكرة.", "Tonight: the one-page sheet + night-before summary, then sleep early."],
    h3: ["خد نفس عميق، افطر كويس، وراجع أهم القوانين بس. إنت مذاكر — بالتوفيق 💜", "Breathe, eat well, glance at key formulas only. You've got this 💜"],
  };
  const body = ar
    ? `<p>أهلًا ${first(p)} 👋</p><p>امتحان <b>${esc(e.subject)}</b> يوم <b>${fmtDate(at, "ar")}</b> الساعة <b>${fmtTime(at, "ar")}</b>${e.place ? ` — ${esc(e.place)}` : ""}.</p><p>${advice[stage][0]}</p>${topics.length ? `<p><b>أعلى مواضيع لسه محتاجة شغل:</b></p>${li(topics)}` : ""}`
    : `<p>Hi ${first(p)} 👋</p><p><b>${esc(e.subject)}</b> exam on <b>${fmtDate(at, "en")}</b> at <b>${fmtTime(at, "en")}</b>${e.place ? ` — ${esc(e.place)}` : ""}.</p><p>${advice[stage][1]}</p>${topics.length ? `<p><b>Likely topics that still need work:</b></p>${li(topics)}` : ""}`;
  return layout(p, ar ? "عدّاد الامتحان" : "Exam countdown", body, { label: ar ? "افتح خطة المادة" : "Open my plan", url: `${appUrl}/` });
}

function dailyEmail(p: ProfileRow, lectures: LectureRow[], exams: ExamRow[], focus: FocusTopic[], now: Date, appUrl: string) {
  const ar = p.lang === "ar";
  const L = lectures.map((l) => `${esc(l.subject)} — ${fmtTime(fromCairo(cairo(now).date, l.start_time), p.lang)}${l.place ? ` (${esc(l.place)})` : ""}`);
  const E = exams.map((e) => `${esc(e.subject)} — ${fmtDate(new Date(e.exam_at), p.lang)}`);
  const F = focus.map((f) => `${esc(f.subject)}: ${esc(f.topic)} (${Math.round(f.probability * 100)}%)`);
  const body = ar
    ? `<p>صباح الخير ${first(p)} ☀️</p>${L.length ? `<p><b>محاضرات النهارده:</b></p>${li(L)}` : ""}${E.length ? `<p><b>امتحانات الأسبوع ده:</b></p>${li(E)}` : ""}${F.length ? `<p><b>ركّز النهارده في:</b></p>${li(F)}` : ""}<p>3 حاجات بس النهارده تكفي. خطوة خطوة 💪</p>`
    : `<p>Good morning ${first(p)} ☀️</p>${L.length ? `<p><b>Today's lectures:</b></p>${li(L)}` : ""}${E.length ? `<p><b>Exams this week:</b></p>${li(E)}` : ""}${F.length ? `<p><b>Focus today on:</b></p>${li(F)}` : ""}<p>Three things today are enough 💪</p>`;
  return layout(p, ar ? "خطة النهارده" : "Today's plan", body, { label: ar ? "ابدأ مذاكرة النهارده" : "Start today's study", url: `${appUrl}/` });
}

function weeklyEmail(p: ProfileRow, done: number, exams: ExamRow[], now: Date, appUrl: string) {
  const ar = p.lang === "ar";
  const E = exams.map((e) => `${esc(e.subject)} — ${fmtDate(new Date(e.exam_at), p.lang)}`);
  void now;
  const body = ar
    ? `<p>أهلًا ${first(p)} 👋</p><p>الأسبوع ده خلّصت <b>${done}</b> مهمة مذاكرة. ${done >= 10 ? "أداء ممتاز 🔥" : done > 0 ? "بداية كويسة، كمّل 💪" : "مفيش مشكلة — الأسبوع الجاي بداية جديدة."}</p>${E.length ? `<p><b>امتحانات خلال أسبوعين:</b></p>${li(E)}` : ""}`
    : `<p>Hi ${first(p)} 👋</p><p>You completed <b>${done}</b> study tasks this week.</p>${E.length ? `<p><b>Exams in the next two weeks:</b></p>${li(E)}` : ""}`;
  return layout(p, ar ? "تقريرك الأسبوعي" : "Weekly report", body, { label: ar ? "شوف تقدّمك" : "See your progress", url: `${appUrl}/` });
}

/* ───────────── delivery ───────────── */

/** Plain-text alternative: mail providers trust multipart emails more (better inbox placement). */
/** An email → a short Telegram message (no unsubscribe footer, no header image). */
export function emailToTelegram(subject: string, html: string): string {
  const text = htmlToText(html).split(/\n(?:بتوصلك الرسالة دي|You get this)/)[0].replace(/^\s*(توقّع|Tawaqqa)\s*$/m, "").replace(/\n{3,}/g, "\n\n").trim();
  return `${subject}\n\n${text}`.slice(0, 1500);
}
export function htmlToText(html: string) {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, "$2: $1")
    .replace(/<(br|\/p|\/li|\/tr|\/div)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n\s*\n+/g, "\n\n")
    .trim();
}

/**
 * «حصة الإيميل خلصت»: Resend answers 429 daily_quota_exceeded once the plan's daily emails are used. Every later
 * send failed the same way (and a batch then retried each email one by one). Now mail rests until the next UTC
 * day: sends are skipped quietly, and the admin sees why.
 */
export const isMailDailyQuota = (status: number, body: string) => status === 429 && /daily_quota|daily quota/i.test(body);
let mailRestUntil = 0;
const nextUtcDay = (now: number) => { const d = new Date(now); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1); };
export const mailResting = (now = Date.now()) => now < mailRestUntil;
export const _resetMailRest = () => void (mailRestUntil = 0);
function noteMailQuota(status: number, body: string): boolean {
  if (!isMailDailyQuota(status, body)) return false;
  if (!mailResting()) console.warn("email: Resend daily quota used up — emails paused until 00:00 UTC");
  mailRestUntil = nextUtcDay(Date.now());
  return true;
}

export async function sendEmail(to: string, subject: string, html: string, opts: { unsubscribeUrl?: string } = {}): Promise<boolean> {
  // «📱 حساب برقم موبايل»: its sign-in address has no mailbox — never spend the shared mail quota on it.
  if (isPhoneAlias(to)) return false;
  if (mailResting()) return false;
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || "Tawaqqa <noreply@example.com>";
  if (!key) {
    console.log(JSON.stringify({ type: "email_dry_run", to: to.replace(/(.).+(@.+)/, "$1***$2"), subject }));
    return true;
  }
  const headers: Record<string, string> = {};
  if (opts.unsubscribeUrl) {
    // Gmail/Yahoo bulk-sender rules: one-click unsubscribe (RFC 8058).
    headers["List-Unsubscribe"] = `<${opts.unsubscribeUrl}>`;
    headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
  }
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, html, text: htmlToText(html), headers, ...(process.env.EMAIL_REPLY_TO ? { reply_to: process.env.EMAIL_REPLY_TO } : {}) }),
  });
  if (!r.ok) {
    const body = (await r.text()).slice(0, 300);
    lastEmailError = `${r.status}: ${body}`;
    if (!noteMailQuota(r.status, body)) console.error("email failed", lastEmailError);
  } else lastEmailError = null;
  return r.ok;
}
/** Resend's raw error from the last failed send (shown to the admin so it can be screenshotted). */
export let lastEmailError: string | null = null;

export function welcomeEmail(p: ProfileRow, appUrl: string) {
  const ar = p.lang === "ar";
  const body = ar
    ? `<p>أهلًا ${first(p)} 👋 نوّرت توقّع!</p><p>من النهارده مذاكرتك بقت بخطة. ابدأ بالـ 3 خطوات دول:</p>${li([
        "<b>ارفع محاضرات مادة وامتحاناتها القديمة</b> — وخلال دقيقتين هتعرف أنهي مواضيع أقرب تيجي.",
        "<b>ضيف جدول محاضراتك وامتحاناتك</b> — وهنفكّرك بكل حاجة هنا على الإيميل.",
        "<b>اسأل توقّع</b> — مدرّسك الذكي اللي بيرد من ملزمتك الساعة 2 بالليل.",
      ])}<p style="color:#6b6886;font-size:13px">لو الرسالة دي وصلت في «Spam» أو «Promotions»، انقلها للـ Inbox عشان تذكيرات الامتحانات توصلك في وقتها.</p>`
    : `<p>Welcome ${first(p)} 👋</p><p>Start with three steps:</p>${li([
        "<b>Upload a subject's lectures and past exams</b> — see the most likely topics in two minutes.",
        "<b>Add your lectures and exams</b> — we'll remind you by email.",
        "<b>Ask Tawaqqa</b> — your AI tutor that answers from your own material.",
      ])}<p style="color:#6b6886;font-size:13px">If this landed in Spam or Promotions, move it to your inbox so exam reminders arrive on time.</p>`;
  return { subject: ar ? "👋 أهلًا بيك في توقّع — ابدأ من هنا" : "👋 Welcome to Tawaqqa — start here", html: layout(p, ar ? "أهلًا بيك" : "Welcome", body, { label: ar ? "ابدأ أول تحليل" : "Start your first analysis", url: `${appUrl}/` }) };
}

export function testEmail(p: ProfileRow, appUrl: string) {
  const ar = p.lang === "ar";
  return { subject: ar ? "✅ تجربة إيميلات توقّع" : "✅ Tawaqqa email test", html: layout(p, ar ? "تجربة الإرسال" : "Delivery test", ar ? "<p>لو الرسالة دي وصلتك في الـ Inbox، يبقى إعدادات الإيميل (SPF وDKIM وDMARC) شغالة صح ✅</p>" : "<p>If this reached your inbox, email (SPF/DKIM/DMARC) is set up correctly ✅</p>", { label: ar ? "افتح توقّع" : "Open Tawaqqa", url: `${appUrl}/` }) };
}

/* ---------- account notices (sent instantly on admin actions) ---------- */
export type NoticeKind = "activated" | "rejected" | "suspended" | "unsuspended" | "deactivated";
export function noticeEmail(p: ProfileRow, kind: NoticeKind, appUrl: string, extra: { until?: string | null; note?: string | null } = {}) {
  const ar = p.lang !== "en";
  const until = extra.until ? new Date(extra.until).toLocaleDateString(ar ? "ar-EG" : "en-GB", { timeZone: TZ, day: "numeric", month: "long", year: "numeric" }) : "";
  const note = extra.note ? `<p style="background:#F3F0E8;border-radius:12px;padding:10px 14px">${esc(extra.note)}</p>` : "";
  const M: Record<NoticeKind, { s: [string, string]; t: [string, string]; b: [string, string]; c: [string, string] }> = {
    activated: {
      s: ["🎉 اشتراكك في توقّع اتفعّل", "🎉 Your Tawaqqa subscription is active"], t: ["اشتراكك شغال", "You're all set"],
      b: [`<p>أهلًا ${first(p)} 🎉</p><p>اشتراكك اتفعّل${until ? ` لحد <b>${until}</b>` : ""}. كل الأدوات بقت مفتوحة ليك: تحليل كل موادك، امتحانات تجريبية، المدرّس الذكي، واستوديو المحاضرات.</p><p>ابدأ دلوقتي بأقرب امتحان عندك 💪</p>`, `<p>Hi ${first(p)} 🎉</p><p>Your subscription is active${until ? ` until <b>${until}</b>` : ""}. Every tool is now unlocked.</p>`],
      c: ["ابدأ المذاكرة", "Start studying"],
    },
    rejected: {
      s: ["بخصوص طلب اشتراكك في توقّع", "About your Tawaqqa payment"], t: ["الدفع محتاج مراجعة", "Payment needs attention"],
      b: [`<p>أهلًا ${first(p)}،</p><p>مقدرناش نأكد التحويل بتاعك. السبب:</p>${note}<p>تقدر تبعت الإيصال الصح من «اشتراكي» جوه المنصة، أو تكلمنا واتساب ونحلها فورًا.</p>`, `<p>Hi ${first(p)},</p><p>We couldn't confirm your transfer:</p>${note}<p>Re-send the right receipt from inside the app or contact us on WhatsApp.</p>`],
      c: ["افتح اشتراكي", "Open subscription"],
    },
    suspended: {
      s: ["تنبيه: حسابك في توقّع اتوقف مؤقتًا", "Your Tawaqqa account is paused"], t: ["الحساب متوقف مؤقتًا", "Account paused"],
      b: [`<p>أهلًا ${first(p)}،</p><p>حسابك اتوقف مؤقتًا.</p>${note}<p>لو شايف إن ده غلط، كلّمنا واتساب من صفحة الدخول وهنراجعه بسرعة.</p>`, `<p>Hi ${first(p)},</p><p>Your account has been paused.</p>${note}<p>If you think this is a mistake, contact us on WhatsApp.</p>`],
      c: ["افتح توقّع", "Open Tawaqqa"],
    },
    unsuspended: {
      s: ["✅ حسابك في توقّع رجع شغال", "✅ Your Tawaqqa account is back"], t: ["رجعنا!", "Welcome back"],
      b: [`<p>أهلًا ${first(p)} 👋</p><p>حسابك رجع شغال عادي، وكل تحليلاتك وملفاتك موجودة زي ما هي. كمّل من مكان ما وقفت.</p>`, `<p>Hi ${first(p)},</p><p>Your account is active again and all your work is still there.</p>`],
      c: ["كمّل المذاكرة", "Continue"],
    },
    deactivated: {
      s: ["اشتراكك في توقّع خلص", "Your Tawaqqa subscription ended"], t: ["الاشتراك خلص", "Subscription ended"],
      b: [`<p>أهلًا ${first(p)}،</p><p>اشتراكك وقف. تحليلاتك محفوظة، وتقدر تجدد في أي وقت من «اشتراكي».</p>`, `<p>Hi ${first(p)},</p><p>Your subscription has ended. Your work is saved; renew any time.</p>`],
      c: ["جدّد الاشتراك", "Renew"],
    },
  };
  const m = M[kind];
  const i = ar ? 0 : 1;
  return { subject: m.s[i], html: layout({ ...p, lang: ar ? "ar" : "en" }, m.t[i], m.b[i], { label: m.c[i], url: `${appUrl}/` }) };
}

/** Admin announcement («إعلان لكل الطلاب»): plain text from the admin → safe HTML. */
export function announcementEmail(p: ProfileRow, subject: string, text: string, appUrl: string, cta?: { label: string; url: string }) {
  const ar = p.lang !== "en";
  const body = `<p>أهلًا ${first(p)} 👋</p>` + esc(text).split(/\n{2,}/).map((para) => `<p>${para.replace(/\n/g, "<br>")}</p>`).join("");
  return { subject, html: layout({ ...p, lang: ar ? "ar" : "en" }, ar ? "جديد في توقّع" : "News from Tawaqqa", body, cta ?? { label: ar ? "افتح توقّع" : "Open Tawaqqa", url: `${appUrl}/` }) };
}

/** Resend batch API: up to 100 emails per request — fast enough for thousands of students. */
export async function sendBatch(all: { to: string; subject: string; html: string; unsubscribeUrl?: string }[]): Promise<number> {
  const msgs = all.filter((m) => !isPhoneAlias(m.to)); // phone accounts have no mailbox
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || "Tawaqqa <noreply@example.com>";
  if (!key) {
    console.log(JSON.stringify({ type: "email_dry_run_batch", count: msgs.length }));
    return msgs.length;
  }
  let sent = 0;
  lastBatchError = null;
  if (mailResting()) { lastBatchError = lastEmailError ?? "429: daily_quota_exceeded"; return 0; }
  for (let i = 0; i < msgs.length; i += 100) {
    const part = msgs.slice(i, i + 100);
    const chunk = part.map((m) => ({
      from, to: [m.to], subject: m.subject, html: m.html, text: htmlToText(m.html),
      ...(m.unsubscribeUrl ? { headers: { "List-Unsubscribe": `<${m.unsubscribeUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } } : {}),
      ...(process.env.EMAIL_REPLY_TO ? { reply_to: process.env.EMAIL_REPLY_TO } : {}),
    }));
    const r = await fetch("https://api.resend.com/emails/batch", { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify(chunk) });
    if (r.ok) {
      sent += chunk.length;
      continue;
    }
    const body = (await r.text()).slice(0, 300);
    lastBatchError = `${r.status}: ${body}`;
    // Today's quota is gone: one-by-one would only fail the same way for every student.
    if (noteMailQuota(r.status, body)) break;
    console.error("batch email failed", lastBatchError);
    // The batch endpoint refused: fall back to one-by-one so the announcement still goes out.
    for (const m of part) if (await sendEmail(m.to, m.subject, m.html, { unsubscribeUrl: m.unsubscribeUrl }).catch(() => false)) sent++;
    if (sent) lastBatchError = null;
    else lastBatchError = lastEmailError ?? lastBatchError;
  }
  return sent;
}
/** Resend's error from the last failed batch (shown in the panel). */
export let lastBatchError: string | null = null;

/* ---------- activation: signed up, never uploaded («ابدأ بصورة واحدة») ---------- */
export interface StartCandidate extends ProfileRow {
  created_at: string;
  role?: string | null;
}
export const startKey = (uid: string) => `start:${uid}`;
/**
 * Who gets the one-time «ارفع أول صورة» nudge: signed up 18 h – 7 days ago (Hobby's cron runs once a day,
 * so this catches yesterday's signups), still nothing uploaded, not an admin, not opted out, never nudged.
 */
export function startTargets(profiles: StartCandidate[], started: Set<string>, sent: Set<string>, now: Date): StartCandidate[] {
  const t = now.getTime();
  return profiles.filter((p) => {
    const age = t - new Date(p.created_at).getTime();
    return !!p.email && p.role !== "admin" && p.email_daily !== false && age >= 18 * HOUR && age <= 7 * DAY && !started.has(p.id) && !sent.has(startKey(p.id));
  });
}
export function startEmail(p: ProfileRow, appUrl: string) {
  const ar = p.lang !== "en";
  const body = ar
    ? `<p>${first(p)}، حسابك على توقّع جاهز بس لسه مارفعتش أي حاجة 👀</p><p>مش محتاج ملزمة كاملة — <b>صورة واحدة من ورقة امتحان قديم أو صفحة من محاضرة</b> كفاية تبدأ:</p>${li([
        "📸 صوّرها من الموبايل وارفعها (PDF وWord وPowerPoint كمان شغالين).",
        "⏱️ في دقيقتين هتعرف أنهي مواضيع أقرب تيجي في الامتحان، مرتبة بالنسبة.",
        "🎁 أول تحليل مجاني — من غير فيزا ولا أي دفع.",
      ])}<p style="color:#6b6886;font-size:13px">مش معاك ملفات دلوقتي؟ اسأل توقّع في أي درس باسمه، وارفع لما تجهز.</p>`
    : `<p>${first(p)}, your Tawaqqa account is ready but you haven't uploaded anything yet 👀</p><p>One photo of an old exam or a lecture page is enough to start:</p>${li([
        "📸 Snap it with your phone and upload (PDF, Word and PowerPoint work too).",
        "⏱️ In two minutes you'll see the most likely topics, ranked.",
        "🎁 Your first analysis is free — no card needed.",
      ])}`;
  return {
    subject: ar ? "📸 صورة واحدة وتعرف المتوقّع في امتحانك" : "📸 One photo and you'll know what's likely on your exam",
    html: layout(p, ar ? "ابدأ بصورة واحدة" : "Start with one photo", body, { label: ar ? "ارفع أول صورة" : "Upload your first photo", url: `${appUrl}/?start=upload` }),
  };
}
