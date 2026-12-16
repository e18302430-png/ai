/**
 * «🤖 موظف توقّع» — the admin's assistant. It doesn't wait for a complaint: the moment a student hits a
 * problem it acts, inside the same request (so it scales with traffic, no queue), and logs what it did.
 *
 *  - A failed analysis      → the credit is already refunded; the student hears what happened + what to do.
 *  - Upload/file problems   → a precise tip (compress, split, clearer photo, «لخّص الكتاب»).
 *  - Free analyses used up  → close to an exam: the 39 EGP pass, one tap.
 *  - Support message        → an instant first answer from the FAQ + the student's own account state;
 *                             money/refund questions go to a human (the ticket stays open for the admin).
 *  - Heartbeat sweep (≤ every 5 min, driven by the app's own pings — no cron needed):
 *      stuck analyses refunded within minutes · payments waiting > 30 min → admin nudge + «طلبك بيتراجع»
 *      · the same error for ≥ 5 students in 15 min → 🚨 Telegram alert to the admins with the likely cause.
 *
 * Never: approve a payment, change a plan, or message the same student twice about the same thing in a day.
 */
import { runTeam } from "./team.js";
import { enforceSla } from "./ticketSla.js";
import * as cloud from "../cloud.js";
import { cairoDay } from "../limits.js";
import { notAFailure } from "../jobCodes.js";
import { supportAnswer } from "../engine.js";
import { drain } from "./aiQueue.js";
import { watchGate } from "./aiGate.js";
import { examRush } from "./examRush.js";
import { automation, tellStudent, tellStudentVia } from "./automation.js";
import { analysisRefunded, tellAdmins, tellStudentEverywhere } from "./notify.js";
import { PRICES } from "../paymob.js";
import { investigate, type Finding } from "./supportAgent.js";

export type OpsKind = "queue_answer" | "analysis_failed" | "problem" | "ticket" | "payment_wait" | "spike" | "stuck_refund" | "follow_up" | "sales" | "aftercare";

/* ───────────── pure: what to tell the student for each problem ───────────── */

/** The message for a problem code, or null when the student shouldn't be bothered (our side, noise, normal). */
export function playbook(code: string, ctx: { appUrl: string; examSoon?: boolean } = { appUrl: "" }): { title: string; text: string } | null {
  const u = ctx.appUrl.replace(/\/$/, "");
  switch (code) {
    case "unreadable":
      return { title: "📸 الملف ماتقريش", text: `الملف اللي رفعته ماعرفناش نقراه (صورة مش واضحة أو PDF متشفّر) — ورصيدك ماتخصمش ✅\n\nجرّب كده:\n• صوّر الورقة في نور كويس، والموبايل فوقها بالظبط\n• صفحة واحدة في كل صورة\n• لو PDF عليه باسورد: افتحه واعمله «حفظ كـ PDF» تاني\n\nارفع تاني من هنا: ${u}/?start=upload` };
    case "too_large":
      return { title: "📚 الملفات كبيرة على تحليل واحد", text: `الملفات كانت أكبر من اللي التحليل الواحد بيستحمله — ورصيدك ماتخصمش ✅\n\nالحل:\n• لو كتاب كامل: افتحه من «المزيد ← لخّص كتاب» — بيتقرا جزء جزء\n• أو قسّم الملفات على تحليلين (المحاضرات الأول، وبعدها الامتحانات)\n\n${u}/?start=upload` };
    case "unsupported_type":
      return { title: "📄 نوع الملف مش مدعوم", text: `ارفع PDF أو صور (JPG/PNG) أو Word/PowerPoint — الملفات القديمة .doc و.ppt افتحها واحفظها بالصيغة الجديدة.\n\n${u}/?start=upload` };
    case "upload_failed":
    case "upload_fetch":
    case "missing_file":
      return { title: "📶 الرفع اتقطع", text: `الرفع اتقطع في النص (غالبًا النت) — ورصيدك ماتخصمش ✅\n\nجرّب:\n• واي فاي لو متاح\n• ارفع ملفات أقل في المرة\n• الصور الكبيرة التطبيق بيصغّرها لوحده\n\n${u}/?start=upload` };
    case "timeout":
    case "internal":
    case "upstream":
    case "rate_limited":
    case "busy":
    case "ai_error":
    case "bad_output":
    case "global_limit":
      return { title: "🛠️ التحليل ماكملش — والرصيد رجعلك", text: `حصلت مشكلة عندنا وإحنا بنحلل ملفاتك — مش منك. رصيدك رجع كامل ✅\n\nجرّب تاني بعد دقيقتين، ولو الملفات كتير ارفعها على دفعتين.\n\n${u}/` };
    case "quota_exceeded":
      return ctx.examSoon
        ? { title: "⏳ امتحانك قرّب", text: `خلصت تحليلاتك المجانية وامتحانك قرّب. باقة ليلة الامتحان بـ ${PRICES.exam_pass} جنيه بس — 3 أيام وكل حاجة مفتوحة.\n\n${u}/` }
        : null;
    default:
      return null; // js_error, render_error, offline, unauthorized… — nothing the student can act on
  }
}

/** Support messages a bot must not answer alone: money, refunds, account access, complaints. */
export function needsHuman(text: string): boolean {
  return /فلوس|استرج|استرد|رجّع|رجع(?:و|لي)? (?:الفلوس|المبلغ)|دفعت|حوّلت|حولت|فودافون|انستا|instapay|refund|paid|اتخصم|اتسرق|نصب|محام|شكوى|حسابي (?:اتقفل|موقوف)|اتوقف/i.test(text);
}

/** Codes that mean «the product said no on purpose» (limit reached, exam hours), not «something broke». */
export const NOT_A_BUG = new Set(["quota_exceeded", "exam_blackout", "unauthorized", "choose_course", "no_material"]);

/** The same problem for many students at once = something broke on our side. */
export function spikes(rows: { code: string; who: string; at: string }[], now: Date, opts = { windowMs: 15 * 60_000, minStudents: 5 }) {
  const since = now.getTime() - opts.windowMs;
  const by = new Map<string, Set<string>>();
  for (const r of rows) {
    if (new Date(r.at).getTime() < since || NOT_A_BUG.has(r.code)) continue;
    if (!by.has(r.code)) by.set(r.code, new Set());
    by.get(r.code)!.add(r.who);
  }
  return [...by].filter(([, s]) => s.size >= opts.minStudents).map(([code, s]) => ({ code, students: s.size })).sort((a, b) => b.students - a.students);
}

const CAUSE: Record<string, string> = {
  render_error: "غالبًا تحديث جديد نزل والصفحات القديمة بتعيد التحميل — لو مستمر بعد 10 دقايق يبقى فيه خطأ في النسخة.",
  js_error: "خطأ في التطبيق بعد آخر تحديث غالبًا.",
  timeout: "التحليلات بتاخد وقت أطول من المسموح — مزودين الذكاء الاصطناعي بطيئين أو واقعين.",
  internal: "خطأ في السيرفر — شوف سجلات Vercel.",
  upstream: "مزودين الذكاء الاصطناعي مش بيردوا — جرّب «🧪 جرّب السلسلة».",
  rate_limited: "الذكاء الاصطناعي عليه ضغط/خلص الحد المجاني.",
  upload_failed: "الرفع بيفشل عند ناس كتير — ممكن Supabase Storage فيه مشكلة.",
  network: "النت عند الطلاب أو السيرفر مش بيرد.",
};

/* ───────────── side effects ───────────── */

/** Insert a once-only key (ops_claims, 0032); false when it already existed or the table is missing. */
export async function claim(key: string): Promise<boolean> {
  const { error } = await cloud.admin!.from("ops_claims").insert({ key: key.slice(0, 200) });
  return !error;
}
/** One action per (what, student, day), so retries and parallel requests never double-send. */
async function once(key: string, uid: string) {
  return claim(`${key}:${uid}:${cairoDay(new Date())}`);
}

async function log(kind: OpsKind, code: string, uid: string | null, action: string, ok: boolean, detail: Record<string, unknown> = {}) {
  await cloud.admin!.from("ops_actions").insert({ kind, code: code.slice(0, 60), user_id: uid, action: action.slice(0, 300), ok, detail }).then(() => {}, () => {});
}

async function on(): Promise<boolean> {
  if (!cloud.cloudMode) return false;
  return (await automation().catch(() => null))?.ops_bot !== false;
}

async function examSoon(uid: string): Promise<boolean> {
  const { data } = await cloud.admin!.from("exams").select("exam_at").eq("user_id", uid).gte("exam_at", new Date().toISOString()).lte("exam_at", new Date(Date.now() + 4 * 86_400_000).toISOString()).limit(1);
  return !!(data as unknown[] | null)?.length;
}

/** A student-side or server-side problem happened right now. */
export async function onProblem(uid: string | null, rawCode: string, appUrl: string, kind: OpsKind = "problem") {
  try {
    if (!uid || !(await on())) return;
    const code = rawCode.split(":")[0].trim();
    const msg = playbook(code, { appUrl, examSoon: code === "quota_exceeded" ? await examSoon(uid) : false });
    if (!msg) return;
    // Server-side failures share one daily slot ("fail"), so a student with 3 failed tries gets one message.
    const slot = playbook(code, { appUrl })?.title.startsWith("🛠️") ? "fail" : code;
    if (!(await once(slot, uid))) return;
    // Telegram only: email shares Resend's free 100/day with login codes — a spike must never block sign-ins.
    // (The student already sees the error in the app; this is the «here's how to fix it» follow-up.)
    const via = await tellStudentVia(uid, { kind: "text", body: `${msg.title}\n\n${msg.text}` }).catch(() => null);
    const tg = via === "telegram";
    // Always kept for «📬 صندوق توقّع» in the app too; a phone notification reaches those not on Telegram.
    await log(kind, code, uid, via === "telegram" ? `بعتله على تيليجرام + صندوق التطبيق: ${msg.title}` : via === "push" ? `🔔 إشعار على موبايله + صندوق التطبيق: ${msg.title}` : `مش مربوط بتيليجرام ولا مفعّل الإشعارات ← وصلته في «📬 صندوق توقّع» جوه التطبيق`, true, { tg, push: via === "push", title: msg.title, text: msg.text });
  } catch (e) {
    console.error("ops onProblem", (e as Error).message);
  }
}

const SUPPORT_SYSTEM = `أنت «موظف توقّع» — مساعد الدعم الفني لمنصة توقّع (تحليل امتحانات وملخصات ومدرّس ذكي لطلاب الجامعة والثانوية في مصر).
اكتب بالعامية المصرية، قصير وواضح (من 3 لـ 7 سطور)، بخطوات مرقّمة لو فيه حل.
معلومات المنصة:
- أول تحليل مجاني. الاشتراك: ${PRICES.all} ج مرة واحدة للترم كله وكل المواد (مفيش باقات قصيرة دلوقتي؛ اللي اشترى باقة قصيرة قبل كده باقته شغالة لحد ميعادها). الدفع فودافون كاش/InstaPay من صفحة «الاشتراك» ويتفعّل بعد مراجعة الإيصال، أو دفع فوري لو ظاهر.
- الرفع: PDF وصور وWord وPowerPoint. لو ملف كبير: «المزيد ← لخّص كتاب». الصور لازم تبقى واضحة.
- أي تحليل يفشل الرصيد بيرجع تلقائي.
- تيليجرام: من «حسابي» ← «اربط تيليجرام» عشان التذكيرات.
- أوضة الدفعة: من التاب «💬 الدفعة» — كله من غير أسماء.
ممنوع: تعد بدرجات أو تقول فيه امتحانات مسرّبة، تأكد دفع أو ترجّع فلوس، أو تطلب باسورد/أرقام بطاقات.
لو مش متأكد من الحل قول إن فريق الدعم هيرد عليه قريب. اختم بسطر: «ولو لسه المشكلة موجودة، فريق الدعم هيكمّل معاك هنا.»`;

/**
 * A support ticket just arrived. «🕵️ موظف الدعم» first opens the student's account (payments, analyses,
 * quota, today's errors), fixes what it may (stuck analysis → refund; waiting payment → admins again with
 * ✅/❌), then answers with those facts. Money questions get the facts only — never a promise — and the
 * ticket stays open for the team either way.
 */
export async function onTicket(ticketId: string, appUrl: string) {
  try {
    if (!(await on())) return;
    const { data } = await cloud.admin!.from("tickets").select("id,user_id,category,message,context").eq("id", ticketId).maybeSingle();
    const t = data as { id: string; user_id: string; category: string; message: string; context: Record<string, unknown> } | null;
    if (!t || (t.context as { bot?: unknown })?.bot) return;
    const found = await investigate(t.user_id, appUrl, t.message).catch(() => [] as Finding[]);
    const facts = found.map((f) => `• ${f.fact}`).join("\n");
    const human = t.category === "payment" || needsHuman(t.message);
    let reply: string | null;
    if (human) {
      // Money/account: what the account shows, word for word — the AI doesn't improvise here.
      reply = facts ? `شُفت حسابك:\n${facts}\n\nفريق الدعم شاف رسالتك وهيكمّل معاك هنا بنفسه.` : null;
    } else {
      const ai = await supportAnswer(SUPPORT_SYSTEM, `${facts ? `اللي لقيته في حساب الطالب (حقايق من قاعدة البيانات — اعتمد عليها واذكرها، ومتقولش حاجة عكسها):\n${facts}\n\n` : ""}نوع الرسالة: ${t.category}\nرسالة الطالب: «${t.message.slice(0, 1500)}»`).catch(() => null);
      // AI down → the findings alone are still a real answer.
      reply = ai ?? (facts ? `شُفت حسابك:\n${facts}\n\nولو لسه المشكلة موجودة، فريق الدعم هيكمّل معاك هنا.` : null);
    }
    if (!reply) {
      await log("ticket", t.category, t.user_id, human ? "فلوس/حساب ومفيش حاجة في الحساب ← سابها للإدارة" : "مقدرش يرد ← سابها للإدارة", true);
      return;
    }
    const text = `🤖 رد سريع من موظف توقّع:\n\n${reply.trim().slice(0, 1800)}`;
    const r = await tellStudentEverywhere(t.user_id, { appUrl, subject: "🤖 رد سريع على رسالتك — توقّع", text });
    // Re-read: the team may have opened or answered it while the AI was writing.
    const fresh = ((await cloud.admin!.from("tickets").select("context").eq("id", t.id).maybeSingle()).data as { context: Record<string, unknown> } | null)?.context ?? t.context ?? {};
    await cloud.admin!.from("tickets").update({ context: { ...fresh, bot: { reply: reply.slice(0, 1800), at: new Date().toISOString(), facts: found.map((f) => f.fact.split("\n")[0]), actions: found.filter((f) => f.action).map((f) => f.action) } } }).eq("id", t.id);
    const did = found.filter((f) => f.action).map((f) => (f.action === "refund_stuck" ? "رجّع رصيد تحليل واقف" : "نبّه الإدارة بالدفع"));
    await log("ticket", t.category, t.user_id, `فتح حساب الطالب (${found.length} حاجة)${did.length ? ` · عمل: ${did.join(" + ")}` : ""} ← رد عليه`, r.tg || !!r.push || r.email, { reply: reply.slice(0, 400) });
  } catch (e) {
    console.error("ops onTicket", (e as Error).message);
  }
}

/**
 * The heartbeat: at most once every 5 minutes across all servers (claimed), triggered by the app's own
 * traffic. Refunds stuck analyses, nudges about waiting payments, and alerts on spikes.
 */
export async function sweep(appUrl: string, now = new Date()) {
  if (!(await on())) return { ran: false, reason: "off" as const };
  const bucket = Math.floor(now.getTime() / (5 * 60_000));
  // «recent» = another server already ran this 5-minute slot; «migration» = ops_claims (0032) is missing,
  // which used to look exactly like «ran a minute ago» while the bot never ran at all.
  const { error: claimErr } = await cloud.admin!.from("ops_claims").insert({ key: `sweep:${bucket}` }).then((r) => r, () => ({ error: { code: "network" } }));
  if (claimErr) return { ran: false, reason: (claimErr as { code?: string }).code === "23505" ? ("recent" as const) : ("migration" as const) };
  const out = { ran: true, refunded: 0, payments: 0, alerts: 0, queued: 0, rush: 0, follow: 0, sales: 0, slaWarned: 0, slaExpired: 0, aftercare: 0 };
  const db = cloud.admin!;
  // 1) Stuck analyses → refund within minutes (the daily cron used to catch them the next morning).
  try {
    const jobs = await cloud.sweepStuckJobs();
    out.refunded = jobs.refunded;
    await Promise.all(jobs.users.map(async (u) => { await analysisRefunded(u, appUrl); await log("stuck_refund", "timeout", u, "تحليل علّق ← اترجّعله الرصيد واتبعتله", true); }));
  } catch (e) { console.error("ops stuck", (e as Error).message); }
  // 2) Payments waiting more than 30 minutes → one nudge to the admins, one reassurance to the student.
  try {
    const { data } = await db.from("payments").select("id,user_id,amount_egp,plan_code,created_at").eq("status", "pending").lt("created_at", new Date(now.getTime() - 30 * 60_000).toISOString()).gt("created_at", new Date(now.getTime() - 3 * 86_400_000).toISOString()).limit(20);
    for (const p of (data as { id: string; user_id: string; amount_egp: number; plan_code: string; created_at: string }[]) ?? []) {
      if (!(await claim(`paywait:${p.id}`))) continue;
      const mins = Math.round((now.getTime() - new Date(p.created_at).getTime()) / 60_000);
      await tellAdmins({ appUrl, subject: "⏰ دفع مستني مراجعة", text: `⏰ فيه دفع مستني مراجعتك من ${mins} دقيقة (${p.amount_egp} ج).\nراجعه من لوحة الإدارة ← الدفع، أو من رسالة الدفع هنا.` }).catch(() => null);
      await tellStudent(p.user_id, { kind: "text", body: "⏳ طلب الدفع بتاعك وصلنا وبيتراجع دلوقتي — أول ما يتأكد هيتفعّل لوحده وهتوصلك رسالة هنا." }).catch(() => false);
      await log("payment_wait", p.plan_code, p.user_id, `دفع مستني ${mins} دقيقة ← نبّه الإدارة وطمّن الطالب`, true);
      out.payments++;
    }
  } catch (e) { console.error("ops payments", (e as Error).message); }
  // 3) Spikes: the same problem for ≥ 5 students in 15 minutes → 🚨 to the admins (once an hour per code).
  try {
    const since = new Date(now.getTime() - 15 * 60_000).toISOString();
    const [ev, jb] = await Promise.all([
      db.from("app_events").select("code,visitor,user_id,created_at").eq("kind", "problem").gte("created_at", since).limit(2000),
      db.from("analysis_jobs").select("error,user_id,created_at").eq("status", "failed").gte("created_at", since).limit(500),
    ]);
    const rows = [
      ...((ev.data as { code: string; visitor: string; user_id: string | null; created_at: string }[]) ?? []).map((e) => ({ code: e.code || "generic", who: e.user_id ?? e.visitor, at: e.created_at })),
      ...((jb.data as { error: string | null; user_id: string; created_at: string }[]) ?? []).filter((j) => j.error !== "cancelled").map((j) => ({ code: (j.error ?? "internal").split(":")[0], who: j.user_id, at: j.created_at })),
    ];
    for (const s of spikes(rows, now)) {
      const hour = Math.floor(now.getTime() / 3_600_000);
      if (!(await claim(`spike:${s.code}:${hour}`))) continue;
      await tellAdmins({ appUrl, subject: `🚨 مشكلة عند ${s.students} طلاب`, text: `🚨 تنبيه من موظف توقّع\n\nنفس المشكلة («${s.code}») حصلت لـ ${s.students} طلاب في آخر ربع ساعة.\nالسبب المرجّح: ${CAUSE[s.code] ?? "مش معروف — افتح «مشاكل الطلاب» في لوحة الإدارة."}\n\nالطلاب اللي اتأثروا وصلتهم رسالة ورصيدهم رجع لو كان تحليل.` }).catch(() => null);
      await log("spike", s.code, null, `🚨 نبّه الإدارة: ${s.students} طلاب`, true, { students: s.students });
      out.alerts++;
    }
  } catch (e) { console.error("ops spikes", (e as Error).message); }
  // 4) «📬 مفيش سؤال يضيع»: answer the questions every AI failed on, and tell the student.
  try {
    const q = await drain(appUrl);
    out.queued = q.answered;
    if (q.answered) await log("queue_answer", "ai_busy", null, `📬 جاوب ${q.answered} سؤال كانوا متأجلين وبعتهم للطلاب`, true, q);
  } catch (e) { console.error("ops queue", (e as Error).message); }
  // 5) (removed) The hourly Gemini probe used ~3 calls/hour of the 20-a-day free quota students need.
  //    The daily cron probe (index.ts) is enough.
  // 5) «🚦 الدور»: tell the admins when the platform closes (all AI out) and when it opens again.
  try { await watchGate((ev) => tellAdmins(ev)); } catch (e) { console.error("ops gate", (e as Error).message); }
  // 6) «🚨 غرفة الطوارئ» on Telegram: a quick question every 4 hours in the 48 hours before an exam.
  try {
    out.rush = await examRush(now, appUrl);
  } catch (e) { console.error("ops rush", (e as Error).message); }
  // 7) «👥 فريق توقّع»: the follow-up and subscriptions employees (once an hour, 10:00–22:00 Cairo).
  try {
    const t = await runTeam(appUrl, now);
    out.follow = t.follow;
    out.sales = t.sales;
  } catch (e) { console.error("ops team", (e as Error).message); }
  // 8) ⏳ 48 hours per support request: warn the team at 36 h, close unsolved ones at 48 h (student may appeal).
  try {
    const s = await enforceSla(appUrl, now);
    out.slaWarned = s.warned;
    out.slaExpired = s.expired;
    if (s.expired) await log("ticket", "sla_expired", null, `⏱️ قفل ${s.expired} رسالة دعم عدّت 48 ساعة من غير حل (الطالب اتبلّغ بحق التظلم)`, true, s);
  } catch (e) { console.error("ops sla", (e as Error).message); }
  // 9) «🔄 موظف ما بعد المشكلة»: a student whose analysis failed and who never got a result since gets one
  //    personal follow-up — only once analyses are working again for everyone (no false «اتحلت»).
  try {
    out.aftercare = await aftercare(appUrl, now);
  } catch (e) { console.error("ops aftercare", (e as Error).message); }
  return out;
}

/** Pure: who still needs a follow-up — failed (not cancelled), and no finished analysis since. */
export function needsAftercare(jobs: { user_id: string; status: string; error: string | null; created_at: string }[], now: Date): string[] {
  const from = now.getTime() - 30 * 3_600_000;
  const to = now.getTime() - 2 * 3_600_000;
  const byUser = new Map<string, { failedAt: number; doneAfter: boolean }>();
  for (const j of [...jobs].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const at = new Date(j.created_at).getTime();
    const u = byUser.get(j.user_id) ?? { failedAt: 0, doneAfter: false };
    if ((j.status === "failed" || j.status === "refunded") && !notAFailure(j.error) && at >= from && at <= to) { u.failedAt = at; u.doneAfter = false; }
    else if (j.status === "done" && u.failedAt && at > u.failedAt) u.doneAfter = true;
    byUser.set(j.user_id, u);
  }
  return [...byUser].filter(([, u]) => u.failedAt && !u.doneAfter).map(([uid]) => uid);
}

async function aftercare(appUrl: string, now: Date): Promise<number> {
  const db = cloud.admin!;
  // Analyses must be working right now: at least one finished in the last 3 hours.
  const { count: healthy } = await db.from("analysis_jobs").select("id", { count: "exact", head: true }).eq("status", "done").gte("updated_at", new Date(now.getTime() - 3 * 3_600_000).toISOString());
  if (!healthy) return 0;
  const { data } = await db.from("analysis_jobs").select("user_id,status,error,created_at").gte("created_at", new Date(now.getTime() - 30 * 3_600_000).toISOString()).limit(2000);
  let sent = 0;
  for (const uid of needsAftercare((data as { user_id: string; status: string; error: string | null; created_at: string }[]) ?? [], now).slice(0, 20)) {
    if (!(await claim(`aftercare:${uid}:${cairoDay(now)}`))) continue;
    const title = "🔄 متابعة من فريق توقّع";
    const text = `التحليل بتاعك ماكملش آخر مرة، ورصيدك رجعلك كامل 👍
التحليلات شغالة دلوقتي عادي عند الطلاب — جرّب ترفع ملفاتك تاني، ولو الملف كبير قسّمه لأجزاء أصغر.
👉 ${appUrl}`;
    const via = await tellStudentVia(uid, { kind: "text", body: `${title}\n\n${text}` }).catch(() => null);
    await log("aftercare", "retry", uid, via === "telegram" ? `🔄 تابع معاه بعد تحليل فشل (تيليجرام + صندوق التطبيق)` : via === "push" ? `🔄 تابع معاه بعد تحليل فشل (🔔 إشعار + صندوق التطبيق)` : `🔄 تابع معاه بعد تحليل فشل (صندوق التطبيق)`, true, { tg: via === "telegram", push: via === "push", title, text });
    sent++;
  }
  return sent;
}

/** Admin card: today's actions + the latest 30. */
export async function report(now = new Date()) {
  const db = cloud.admin!;
  const dayStart = new Date(now.getTime() - 24 * 3_600_000).toISOString();
  // Counted over every row of the day (a busy day has more than the 30 shown).
  const { data, error } = await cloud.allRows((a, b) => db.from("ops_actions").select("id,kind,code,user_id,action,ok,created_at").gte("created_at", dayStart).order("created_at", { ascending: false }).range(a, b), 10000);
  if (error) return { ready: false, today: {}, recent: [] as unknown[] };
  const rows = (data as { id: string; kind: OpsKind; code: string; user_id: string | null; action: string; ok: boolean; created_at: string }[]) ?? [];
  const today: Record<string, number> = {};
  for (const r of rows) today[r.kind] = (today[r.kind] ?? 0) + 1;
  const ids = [...new Set(rows.slice(0, 30).map((r) => r.user_id).filter(Boolean))] as string[];
  const { data: profs } = ids.length ? await db.from("profiles").select("id,full_name,email").in("id", ids) : { data: [] };
  const name = new Map(((profs as { id: string; full_name: string | null; email: string | null }[]) ?? []).map((p) => [p.id, p.full_name || p.email || "طالب"]));
  return { ready: true, today, recent: rows.slice(0, 30).map((r) => ({ ...r, name: r.user_id ? name.get(r.user_id) ?? "طالب" : null })) };
}

/** «📬 صندوق توقّع»: the bot's messages to this student (last 3 days, not dismissed). */
export async function inboxNotices(uid: string) {
  const since = new Date(Date.now() - 3 * 86_400_000).toISOString();
  const { data, error } = await cloud.admin!.from("ops_actions").select("id,detail,created_at,seen_at").eq("user_id", uid).is("seen_at", null).gte("created_at", since).order("created_at", { ascending: false }).limit(10);
  if (error) return [];
  return ((data as { id: string; detail: { title?: string; text?: string; tg?: boolean }; created_at: string }[]) ?? [])
    .filter((r) => r.detail?.title && r.detail?.text)
    .map((r) => ({ id: r.id, title: r.detail.title!, text: r.detail.text!, tg: !!r.detail.tg, at: r.created_at }));
}
export async function dismissNotices(uid: string, ids: string[]) {
  if (!ids.length) return;
  await cloud.admin!.from("ops_actions").update({ seen_at: new Date().toISOString() }).eq("user_id", uid).in("id", ids.slice(0, 20)).then(() => {}, () => {});
}
