/**
 * «👥 فريق توقّع»: two employees that work every hour without being told.
 *
 * 🧲 موظف المتابعة — a student who signed up and never analysed gets a short, personal sequence
 *    (2 h → 1 day → 3 days → 7 days), each message a different angle: one photo is enough, real
 *    numbers from the platform, «إيه اللي وقفك؟» with one-tap answers, and a last friendly word.
 *    A student who analysed and disappeared gets their own subject and top topic back after 3 and 7 days.
 * 💳 موظف الاشتراكات — opened the subscribe page and left: help after 1 h, then the plan that fits
 *    their exam date with a one-tap Vodafone Cash code for that exact amount, then «إيه اللي موقفك؟».
 *    A rejected payment gets a calm «إيه اللي حصل وتعمل إيه», an ended plan gets one win-back.
 *
 * Rules that keep it human: never at night (10:00–22:00 Cairo), never two messages to the same
 * student within 20 hours (across both employees), never while the student is on the platform
 * right now, never to admins, payers or anyone with a payment under review. Every message also lands
 * in «📬 صندوق توقّع» inside the app (ops_actions), so it reaches students who aren't on Telegram;
 * email is kept for the first touch only (Resend's free quota is shared with login codes).
 * Every message and every answer is logged, so the admin sees who each employee reached and who
 * moved after it.
 */
import * as cloud from "../cloud.js";
import { PRICES, type PlanCode } from "../paymob.js";
import { notAFailure } from "../jobCodes.js";
import { announcementEmail, sendEmail } from "../reminders.js";
import type { OutMsg } from "./whatsapp.js";
import { cairoDay, tellStudent, tellStudentVia } from "./automation.js";
import { sendTelegram } from "./telegram.js";

const H = 3_600_000;
const D = 24 * H;
export const GAP_MS = 20 * H; // between two messages to one student, any employee

export type Employee = "follow_up" | "sales";
export interface Touch { kind: Employee; code: string; at: string }
export interface Msg { title: string; text: string; buttons?: { id: string; title: string }[]; cta?: { label: string; url: string } }

const t = (iso: string | null | undefined) => (iso ? new Date(iso).getTime() : 0);
const firstName = (n: string | null | undefined) => (n ?? "").trim().split(/\s+/)[0] || "";
const hi = (n: string | null | undefined) => (firstName(n) ? `يا ${firstName(n)}` : "");
const site = (u: string) => u.replace(/\/$/, "");

export function cairoHour(now: Date): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", hourCycle: "h23" }).format(now));
}
export const workingHours = (now: Date) => { const h = cairoHour(now); return h >= 10 && h < 22; };

/** Shared manners: no one gets two messages in 20 h, and no one is interrupted while they're here. */
function polite(touches: Touch[], lastSeen: string | null, now: Date): boolean {
  const last = Math.max(0, ...touches.map((x) => t(x.at)));
  if (now.getTime() - last < GAP_MS) return false;
  if (lastSeen && now.getTime() - t(lastSeen) < 2 * H) return false;
  return true;
}

/* ───────────────────────── 🧲 موظف المتابعة ───────────────────────── */

export interface FollowStudent {
  id: string;
  name: string | null;
  createdAt: string;
  lastSeen: string | null;
  paidUntil: string | null;
  analyses: { at: string; subject: string; top: string | null }[];
  failedAt: string | null; // their latest failed analysis (no success after it)
  touches: Touch[];
}
export type FollowPlan = { stage: "start"; step: 1 | 2 | 3 | 4 } | { stage: "return"; step: 1 | 2 };
const START_AT = [2 * H, 1 * D, 3 * D, 7 * D];
const RETURN_AT = [3 * D, 7 * D];

/** Pure: the next follow-up this student should get now, or null. */
export function nextFollowUp(s: FollowStudent, now: Date): FollowPlan | null {
  if (!polite(s.touches, s.lastSeen, now)) return null;
  const n = now.getTime();
  if (!s.analyses.length) {
    const age = n - t(s.createdAt);
    if (age > 14 * D) return null;
    const step = s.touches.filter((x) => x.kind === "follow_up" && x.code.startsWith("start")).length + 1;
    if (step > 4 || age < START_AT[step - 1]) return null;
    return { stage: "start", step: step as 1 | 2 | 3 | 4 };
  }
  if (s.paidUntil && t(s.paidUntil) > n) return null; // subscribers get the product itself
  const active = Math.max(t(s.lastSeen), ...s.analyses.map((a) => t(a.at)));
  const idle = n - active;
  if (idle > 21 * D) return null;
  const step = s.touches.filter((x) => x.kind === "follow_up" && x.code.startsWith("return") && t(x.at) > active).length + 1;
  if (step > 2 || idle < RETURN_AT[step - 1]) return null;
  return { stage: "return", step: step as 1 | 2 };
}

export const FOLLOW_WHY: Record<string, { title: string; reply: (appUrl: string) => string }> = {
  files: { title: "📂 مش لاقي ملفات", reply: (u) => `ولا يهمك 🙌 مش لازم ملزمة:\n• صورة واحدة من امتحان قديم أو صفحة محاضرة كفاية.\n• مفيش خالص؟ اكتب اسم المادة واسأل «المدرس» في أي درس — بيشرح من غير ملفات.\n• دفعتك ممكن تكون رافعة امتحانات قديمة في «📂 ملفات المادة».\n\n👉 ${site(u)}/` },
  how: { title: "🤔 مش فاهم أبدأ إزاي", reply: (u) => `بسيطة جدًا، 3 خطوات:\n1️⃣ افتح توقّع ودوس «ارفع».\n2️⃣ صوّر ورقة امتحان قديم أو صفحة محاضرة (أو ارفع PDF).\n3️⃣ استنى دقيقتين — هتطلعلك المواضيع الأقرب تيجي مرتبة بالنسبة.\n\nأول تحليل مجاني. لو وقفت في أي خطوة اكتبلي هنا.\n👉 ${site(u)}/` },
  later: { title: "⏳ الامتحان لسه بعيد", reply: () => `ده أحسن وقت فعلًا 👌 اللي بيعرف المواضيع المهمة بدري بيذاكر نصّ الوقت.\nضيف ميعاد امتحانك في توقّع وأنا هفكّرك قبله بوقت كفاية وأقولك تبدأ بإيه.` },
  other: { title: "💬 حاجة تانية", reply: (u) => `قولّي إيه هي في رسالة هنا، أو ابعتها من «الدعم» في التطبيق وفريقنا هيرد عليك بنفسه 🙏\n👉 ${site(u)}/?go=support` },
};

/** Pure: the follow-up message for this step. `week` = real analyses made on the platform in 7 days. */
export function followMessage(s: FollowStudent, p: FollowPlan, ctx: { appUrl: string; week: number; exam?: { subject: string; days: number } | null }): Msg {
  const url = `${site(ctx.appUrl)}/`;
  const name = hi(s.name);
  if (p.stage === "start") {
    if (p.step === 1) {
      const failed = !!s.failedAt;
      return {
        title: failed ? "🛠️ تحليلك الأول ماكملش — خلّينا نكمّله" : "👋 خطوة واحدة وتعرف المواضيع المهمة",
        text: failed
          ? `${name ? `${name}، ` : ""}شُفت إن أول تحليل ليك ماكملش — والرصيد رجعلك كامل.\nجرّب تاني بملف أصغر (صورة واحدة أو PDF صفحاته قليلة) وهيطلع في دقيقتين.\n\n👉 ${url}`
          : `${name ? `${name}، ` : ""}حسابك على توقّع جاهز 🎉\nمش محتاج ملزمة كاملة — صورة واحدة من امتحان قديم أو صفحة محاضرة كفاية تعرف أنهي مواضيع أقرب تيجي في الامتحان.\n\n🎁 أول تحليل مجاني، من غير أي دفع.\n👉 ${url}`,
        cta: { label: "ارفع أول صورة", url },
      };
    }
    if (p.step === 2) {
      const proof = ctx.week >= 5 ? `📊 ${ctx.week} تحليل اتعمل على توقّع الأسبوع ده بس.\n` : "";
      return {
        title: "📸 دقيقتين بس",
        text: `${name ? `${name}، ` : ""}${proof}الطلاب بيبدأوا بأي حاجة في إيدهم: صورة سؤال، صفحة من الملزمة، أو امتحان سنة فاتت.\nوالمدرس بتاع توقّع بيشرحلك أي درس باسمه حتى لو مارفعتش حاجة.\n\n👉 ${url}`,
      };
    }
    if (p.step === 3) {
      return {
        title: "❓ إيه اللي وقفك؟",
        text: `${name ? `${name}، ` : ""}عايز أعرف بصراحة إيه اللي وقفك عن أول تحليل — عشان أساعدك فيه بالظبط 👇`,
        buttons: Object.entries(FOLLOW_WHY).map(([k, v]) => ({ id: `why:f:${k}`, title: v.title })),
      };
    }
    return {
      title: "🤝 آخر رسالة مني",
      text: `${name ? `${name}، ` : ""}مش هزعجك تاني 🙏\nلما امتحانك يقرّب، افتكر إن أول تحليل مجاني وبياخد دقيقتين — وبيقولك تبدأ بأنهي موضوع.\n\n👉 ${url}`,
    };
  }
  const a = [...s.analyses].sort((x, y) => t(y.at) - t(x.at))[0];
  if (p.step === 1) {
    return {
      title: `📚 ${a.subject} مستنياك`,
      text: `${name ? `${name}، ` : ""}تحليلك لـ«${a.subject}» لسه موجود${a.top ? `، وأعلى موضوع متوقع فيه: «${a.top}»` : ""}.\nراجعه 5 دقايق بس النهارده وحل عليه سؤالين — ده أسرع فرق هتحسّه.\n\n👉 ${url}`,
      cta: { label: "كمّل المراجعة", url },
    };
  }
  const exam = ctx.exam && ctx.exam.days >= 0 && ctx.exam.days <= 21 ? ctx.exam : null;
  return {
    title: exam ? `⏳ امتحان ${exam.subject} بعد ${exam.days} ${exam.days === 1 ? "يوم" : "أيام"}` : "🔁 جاهز للمادة اللي بعدها؟",
    text: exam
      ? `${name ? `${name}، ` : ""}امتحان «${exam.subject}» قرّب. افتح توقّع وخد «امتحان تجريبي» على المواضيع الأعلى احتمالًا — هيقولك إنت فين بالظبط.\n\n👉 ${url}`
      : `${name ? `${name}، ` : ""}خلّصت «${a.subject}»؟ ارفع امتحانات المادة اللي بعدها وخد ترتيب مواضيعها في دقيقتين.\n\n👉 ${url}`,
  };
}

/* ───────────────────────── 💳 موظف الاشتراكات ───────────────────────── */

export interface SaleStudent {
  id: string;
  name: string | null;
  lastSeen: string | null;
  paidUntil: string | null;
  hadApproved: boolean;
  lastCheckout: string | null; // latest visit to the subscribe page
  lastPaywall?: { at: string; what: "tutor" | "analysis" | "other" } | null; // latest «رصيدك خلص» wall they hit
  payments: { status: "pending" | "approved" | "rejected"; at: string; note: string | null }[];
  touches: Touch[];
}
export type SalePlan = { stage: "abandon"; step: 1 | 2 | 3 } | { stage: "rejected"; step: 1 } | { stage: "winback"; step: 1 } | { stage: "paywall"; step: 1 };

/** Pure: the next subscription message for this student now, or null. */
export function nextSale(s: SaleStudent, now: Date): SalePlan | null {
  const n = now.getTime();
  if (s.paidUntil && t(s.paidUntil) > n) return null;
  if (s.payments.some((p) => p.status === "pending")) return null; // under review: ops.sweep reassures them
  if (!polite(s.touches, s.lastSeen, now)) return null;
  const mine = s.touches.filter((x) => x.kind === "sales");
  const lastPay = [...s.payments].sort((a, b) => t(b.at) - t(a.at))[0];
  // A rejected transfer with nothing sent after it: explain calmly, once per rejection.
  if (lastPay?.status === "rejected" && n - t(lastPay.at) >= H && n - t(lastPay.at) <= 7 * D && !mine.some((x) => x.code === "rejected" && t(x.at) > t(lastPay.at))) return { stage: "rejected", step: 1 };
  // Left the subscribe page without paying.
  const visit = t(s.lastCheckout);
  if (visit && n - visit <= 7 * D && !(lastPay && t(lastPay.at) >= visit - 10 * 60_000)) {
    const sent = mine.filter((x) => x.code.startsWith("abandon") && n - t(x.at) <= 14 * D).sort((a, b) => t(a.at) - t(b.at));
    const step = sent.length + 1;
    const wait = [H, D, 2 * D][step - 1];
    const from = step === 1 ? visit : t(sent[sent.length - 1].at);
    if (step <= 3 && n - from >= wait) return { stage: "abandon", step: step as 1 | 2 | 3 };
  }
  // Hit «رصيدك المجاني خلص» while studying and didn't subscribe: one offer per wall (they wanted more — the hottest lead).
  const wall = t(s.lastPaywall?.at ?? null);
  if (wall && n - wall >= H && n - wall <= 3 * D && !(lastPay && t(lastPay.at) >= wall) && !mine.some((x) => x.code.startsWith("paywall") && t(x.at) >= wall - 3 * D)) return { stage: "paywall", step: 1 };
  // A real subscriber whose plan ended 1–14 days ago: one win-back per ended plan.
  if (s.hadApproved && s.paidUntil) {
    const ended = n - t(s.paidUntil);
    if (ended >= D && ended <= 14 * D && !mine.some((x) => x.code === "winback" && t(x.at) > t(s.paidUntil))) return { stage: "winback", step: 1 };
  }
  return null;
}

export const PLAN_NAME: Record<PlanCode, string> = { exam_pass: "باقة ليلة الامتحان (3 أيام)", monthly: "باقة امتحان المادة (أسبوع)", all: "الترم كله" };
/** Pure: the plan that fits how close their exam is. */
export function recommendPlan(examDays: number | null): PlanCode {
  if (examDays !== null && examDays <= 3) return "exam_pass";
  if (examDays !== null && examDays <= 10) return "monthly";
  return "all";
}

export const SALES_WHY: Record<string, { title: string; reply: (appUrl: string) => string }> = {
  price: { title: "💸 السعر عالي عليّا", reply: (u) => `فاهمك 🙏 عشان كده فيه باقات صغيرة:\n• ${PLAN_NAME.exam_pass}: ${PRICES.exam_pass} ج بس\n• ${PLAN_NAME.monthly}: ${PRICES.monthly} ج\nوكلهم بخصم الانطلاق 50%. ولو بدأت بباقة صغيرة وحبيت تكمّل الترم، بتدفع الفرق بس.\n\n👉 ${site(u)}/?go=checkout&plan=exam_pass` },
  how: { title: "❓ مش فاهم الدفع", reply: (u) => `خطوتين بس:\n1️⃣ حوّل المبلغ فودافون كاش أو InstaPay على الرقم اللي في صفحة الاشتراك.\n2️⃣ خد سكرين شوت لرسالة التحويل 📸\n3️⃣ في صفحة الاشتراك اكتب الرقم اللي حوّلت منه وارفع السكرين شوت ودوس «أكّد الدفع».\nوكل حاجة بتتفتحلك فورًا لحد ما نراجع.\n\n👉 ${site(u)}/?go=checkout` },
  wallet: { title: "📱 معنديش محفظة", reply: (u) => `مش لازم تكون محفظتك: أي حد في البيت أو صاحبك يقدر يحوّل من محفظته، وإنت تكتب رقمه في صفحة الاشتراك.\nوInstaPay شغال من أي حساب بنك.\n\n👉 ${site(u)}/?go=checkout` },
  later: { title: "⏳ لسه بفكر", reply: () => `خد وقتك خالص 👌 كل اللي عملته محفوظ.\nولو حابب تجرّب الأول: أول تحليل مجاني — ولما امتحانك يقرّب «باقة ليلة الامتحان» بتفتحلك كل حاجة 3 أيام بـ ${PRICES.exam_pass} ج.` },
};

/** Pure: the subscription message. */
export function saleMessage(s: SaleStudent, p: SalePlan, ctx: { appUrl: string; vodafone: string; instapay: string; exam?: { subject: string; days: number } | null }): Msg {
  const name = hi(s.name);
  const lead = name ? `${name}، ` : "";
  const v = ctx.vodafone.replace(/\D/g, "");
  const plan = recommendPlan(ctx.exam && ctx.exam.days >= 0 ? ctx.exam.days : null);
  const price = PRICES[plan];
  const url = `${site(ctx.appUrl)}/?go=checkout&plan=${plan}`;
  const pay = [
    v ? `📲 من موبايلك اطلب: *9*7*${v}*${price}#  (فودافون كاش على ${v})` : "",
    ctx.instapay ? `🏦 أو InstaPay على ${ctx.instapay}` : "",
    "📸 بعدها خد سكرين شوت للتحويل، وارفعه في صفحة الاشتراك مع رقمك — وكل حاجة بتتفتح فورًا.",
  ].filter(Boolean).join("\n");
  if (p.stage === "rejected") {
    const note = s.payments.filter((x) => x.status === "rejected").sort((a, b) => t(b.at) - t(a.at))[0]?.note;
    return {
      title: "🔎 التحويل ماتأكدش — تعمل إيه",
      text: `${lead}مالقيناش التحويل بتاعك${note ? ` (السبب: ${note})` : ""}.\nغالبًا الرقم اللي اتكتب مختلف عن الرقم اللي حوّلت منه، أو المبلغ ناقص.\n\n✅ ابعت الطلب تاني بالرقم اللي حوّلت منه بالظبط، أو ابعتلنا صورة التحويل من «الدعم» وهنراجعها بنفسنا.\n👉 ${site(ctx.appUrl)}/?go=support`,
    };
  }
  if (p.stage === "paywall") {
    const w = s.lastPaywall?.what;
    const what = w === "tutor" ? "أسئلة المدرّس المجانية" : w === "analysis" ? "التحليلات المجانية" : "رصيدك المجاني";
    const exam = ctx.exam && ctx.exam.days >= 0 && ctx.exam.days <= 10 ? `\nوامتحان «${ctx.exam.subject}» بعد ${ctx.exam.days} ${ctx.exam.days === 1 ? "يوم" : "أيام"} — مش وقت توقف.` : "";
    return {
      title: "📚 كنت شغال حلو — ماتوقفش في النص",
      text: `${lead}${what} خلصت وإنت لسه بتذاكر 💪 ده معناه إنك ماشي صح.${exam}\n\nكمّل من غير حد بـ«${PLAN_NAME[plan]}» — ${price} ج بس:\n• 15 سؤال للمدرّس كل يوم من ملزمتك\n• كل التحليلات والامتحانات التجريبية مفتوحة\n\n${pay}\n\n👉 ${url}${w === "tutor" ? "\n\n(ولو مش هتشترك: أسئلتك المجانية بترجع كل يوم الساعة 12 بالليل)" : ""}`,
      cta: { label: `كمّل بـ ${price} ج`, url },
    };
  }
  if (p.stage === "winback") {
    return {
      title: "👋 اشتراكك خلص — خطتك لسه محفوظة",
      text: `${lead}اشتراكك خلص بس كل تحليلاتك وتقدّمك محفوظين زي ما هم.\nلو عندك امتحان جاي، رجّع كل حاجة بـ«${PLAN_NAME[plan]}» — ${price} ج بس بخصم الانطلاق.\n\n${pay}\n\n👉 ${url}`,
      cta: { label: "رجّع اشتراكك", url },
    };
  }
  if (p.step === 1) {
    return {
      title: "🛟 محتاج مساعدة في الاشتراك؟",
      text: `${lead}شُفتك في صفحة الاشتراك 👀 لو حاجة وقفتك، إحنا معاك خطوة بخطوة.\n\n🎁 خصم الانطلاق 50% شغال: ليلة الامتحان ${PRICES.exam_pass} ج · امتحان المادة ${PRICES.monthly} ج · الترم كله ${PRICES.all} ج.\n\n${pay.replace(`*${price}#`, `*${PRICES.all}#`).replace("اطلب:", "اطلب (غيّر المبلغ حسب الباقة):")}\n\n👉 ${site(ctx.appUrl)}/?go=checkout`,
      cta: { label: "كمّل الاشتراك", url: `${site(ctx.appUrl)}/?go=checkout` },
    };
  }
  if (p.step === 2) {
    const why = ctx.exam && ctx.exam.days >= 0 && ctx.exam.days <= 10
      ? `امتحان «${ctx.exam.subject}» بعد ${ctx.exam.days} ${ctx.exam.days === 1 ? "يوم" : "أيام"} — عشان كده أنسب حاجة ليك:`
      : "الباقة اللي تناسبك:";
    return {
      title: `🎯 ${PLAN_NAME[plan]} — ${price} ج`,
      text: `${lead}${why}\n⭐ ${PLAN_NAME[plan]} بـ ${price} ج بس\n• كل التحليلات والامتحانات التجريبية والمدرس مفتوحين\n• ملخص ليلة الامتحان والفلاش كاردز لكل مادة\n\n${pay}\n\n👉 ${url}`,
      cta: { label: `اشترك بـ ${price} ج`, url },
    };
  }
  return {
    title: "❓ إيه اللي موقفك عن الاشتراك؟",
    text: `${lead}قولّي بصراحة إيه اللي موقفك — وأنا أحلّهولك 👇`,
    buttons: Object.entries(SALES_WHY).map(([k, x]) => ({ id: `why:s:${k}`, title: x.title })),
  };
}

/* ───────────────────────── «إيه اللي وقفك؟» answers (Telegram buttons) ───────────────────────── */

export const WHY_BUTTON = /^why:([fs]):([a-z]+)$/;

/** A student tapped an answer: the right reply now, and the reason logged for the admin. */
export async function onWhy(chat: string, data: string, appUrl: string): Promise<boolean> {
  const m = WHY_BUTTON.exec(data);
  if (!m) return false;
  const table = m[1] === "f" ? FOLLOW_WHY : SALES_WHY;
  const why = table[m[2]];
  if (!why) return false;
  const { data: link } = await cloud.admin!.from("telegram_links").select("user_id").eq("chat_id", chat).maybeSingle();
  const uid = (link as { user_id: string } | null)?.user_id ?? null;
  await sendTelegram(chat, { kind: "text", body: why.reply(appUrl) }).catch(() => {});
  await cloud.admin!.from("ops_actions").insert({ kind: m[1] === "f" ? "follow_up" : "sales", code: `why:${m[2]}`, user_id: uid, action: `الطالب رد: ${why.title} ← بعتله الحل`, ok: true, detail: { why: m[2] } }).then(() => {}, () => {});
  return true;
}

/* ───────────────────────── the hourly run ───────────────────────── */

async function claimOnce(key: string): Promise<boolean> {
  const { error } = await cloud.admin!.from("ops_claims").insert({ key: key.slice(0, 200) });
  return !error;
}

async function deliver(uid: string, kind: Employee, code: string, m: Msg, opts: { email: boolean; appUrl: string; emailQuota: { left: number } }): Promise<{ tg: boolean; email: boolean }> {
  const out: OutMsg = m.buttons?.length ? { kind: "buttons", body: `${m.title}\n\n${m.text}`, buttons: m.buttons } : { kind: "text", body: `${m.title}\n\n${m.text}` };
  const via = await tellStudentVia(uid, out, m.cta?.url).catch(() => null);
  const tg = via !== null;
  let email = false;
  // Email only when Telegram can't reach them, only for first touches, within this run's share of the quota.
  if (!tg && opts.email && opts.emailQuota.left > 0) {
    const p = await cloud.emailProfile(uid).catch(() => null);
    if (p?.email && p.email_daily !== false) {
      opts.emailQuota.left--;
      const mail = announcementEmail(p, m.title, m.text.replace(/\n?👉 .*$/m, ""), site(opts.appUrl), m.cta ?? { label: "افتح توقّع", url: `${site(opts.appUrl)}/` });
      email = await sendEmail(p.email, mail.subject, mail.html).catch(() => false);
    }
  }
  // Always in «📬 صندوق توقّع» inside the app (title + text) — and it's the employee's log line.
  const where = [via === "telegram" ? "تيليجرام" : via === "push" ? "🔔 إشعار موبايل" : "", email ? "إيميل" : "", "صندوق التطبيق"].filter(Boolean).join(" + ");
  await cloud.admin!.from("ops_actions").insert({ kind, code, user_id: uid, action: `${m.title} ← ${where}`, ok: true, detail: { title: m.title, text: m.text, tg, email } }).then(() => {}, () => {});
  return { tg, email };
}

type Row = Record<string, unknown>;
const rows = <T>(r: { data: unknown }) => ((r.data as T[] | null) ?? []);

/** Both employees, once an hour (claimed), 10:00–22:00 Cairo. */
export async function runTeam(appUrl: string, now = new Date(), opts: { force?: boolean } = {}): Promise<{ ran: boolean; follow: number; sales: number }> {
  const none = { ran: false, follow: 0, sales: 0 };
  if (!cloud.cloudMode || !workingHours(now)) return none; // never at night, even on «شغّلها دلوقتي»
  if (!opts.force && !(await claimOnce(`team:${Math.floor(now.getTime() / H)}`))) return none;
  const db = cloud.admin!;
  const since30 = new Date(now.getTime() - 30 * D).toISOString();
  const [profiles, analyses, jobs, touchesQ, starts, rescues, visits, walls, payments, exams, week, settings] = await Promise.all([
    db.from("profiles").select("id,full_name,created_at,last_seen,paid_until,role").gte("created_at", new Date(now.getTime() - 60 * D).toISOString()).limit(3000),
    db.from("analyses").select("user_id,subject,created_at,top:result->topics->0->>name").gte("created_at", new Date(now.getTime() - 60 * D).toISOString()).limit(5000),
    db.from("analysis_jobs").select("user_id,status,error,created_at").eq("status", "failed").gte("created_at", since30).limit(3000),
    db.from("ops_actions").select("kind,code,user_id,created_at").in("kind", ["follow_up", "sales"]).gte("created_at", since30).limit(5000),
    db.from("reminders_sent").select("user_id,sent_at").like("key", "start:%").gte("sent_at", since30).limit(3000),
    db.from("reminders_sent").select("user_id,sent_at").like("key", "rescue:%").gte("sent_at", since30).limit(3000),
    db.from("app_events").select("user_id,created_at").eq("kind", "visit").eq("path", "checkout").not("user_id", "is", null).gte("created_at", new Date(now.getTime() - 7 * D).toISOString()).limit(3000),
    db.from("app_events").select("user_id,path,created_at").eq("kind", "problem").eq("code", "quota_exceeded").not("user_id", "is", null).gte("created_at", new Date(now.getTime() - 3 * D).toISOString()).limit(3000),
    db.from("payments").select("user_id,status,created_at,admin_note").gte("created_at", new Date(now.getTime() - 120 * D).toISOString()).limit(5000),
    db.from("exams").select("user_id,subject,exam_at").gte("exam_at", now.toISOString()).lte("exam_at", new Date(now.getTime() + 21 * D).toISOString()).order("exam_at").limit(5000),
    db.from("analyses").select("id", { count: "exact", head: true }).gte("created_at", new Date(now.getTime() - 7 * D).toISOString()),
    db.from("app_settings").select("value").eq("key", "public.payments").maybeSingle(),
  ]);
  if (touchesQ.error) return none; // 0032 not run → no log, no memory → do nothing

  const touches = new Map<string, Touch[]>();
  const add = (uid: string | null, x: Touch) => { if (!uid) return; (touches.get(uid) ?? touches.set(uid, []).get(uid)!).push(x); };
  for (const r of rows<Row>(touchesQ)) if (!String(r.code).startsWith("why:")) add(r.user_id as string, { kind: r.kind as Employee, code: String(r.code), at: String(r.created_at) });
  for (const r of rows<Row>(starts)) add(r.user_id as string, { kind: "follow_up", code: "start:1", at: String(r.sent_at) }); // the old one-time nudge = step 1
  for (const r of rows<Row>(rescues)) add(r.user_id as string, { kind: "sales", code: "abandon:1", at: String(r.sent_at) }); // the old rescue = step 1

  const byUser = <T extends Row>(list: T[]) => { const m = new Map<string, T[]>(); for (const r of list) { const k = r.user_id as string; (m.get(k) ?? m.set(k, []).get(k)!).push(r); } return m; };
  const an = byUser(rows<Row>(analyses));
  const failed = byUser(rows<Row>(jobs).filter((j) => !notAFailure(j.error as string | null)));
  const pays = byUser(rows<Row>(payments));
  const examOf = new Map<string, { subject: string; days: number }>();
  for (const e of rows<Row>(exams)) if (!examOf.has(e.user_id as string)) examOf.set(e.user_id as string, { subject: String(e.subject), days: Math.max(0, Math.floor((t(String(e.exam_at)) - now.getTime()) / D)) });
  const lastVisit = new Map<string, string>();
  for (const v of rows<Row>(visits)) { const k = v.user_id as string; if (String(v.created_at) > (lastVisit.get(k) ?? "")) lastVisit.set(k, String(v.created_at)); }
  const lastWall = new Map<string, { at: string; what: "tutor" | "analysis" | "other" }>();
  for (const v of rows<Row>(walls)) {
    const k = v.user_id as string, at = String(v.created_at), path = String(v.path ?? "");
    if (at > (lastWall.get(k)?.at ?? "")) lastWall.set(k, { at, what: /tutor|ask|chat/.test(path) ? "tutor" : /analy|upload/.test(path) ? "analysis" : "other" });
  }
  const nums = (settings.data as { value?: { vodafone_cash?: string; instapay?: string } } | null)?.value ?? {};
  const vodafone = (nums.vodafone_cash || process.env.VITE_PAY_VODAFONE_CASH || "").trim();
  const instapay = (nums.instapay || process.env.VITE_PAY_INSTAPAY || "").trim();

  // Students the sales employee needs may be older than 60 days: fetch the missing profiles.
  const profs = new Map(rows<Row>(profiles).map((p) => [p.id as string, p]));
  const saleIds = [...new Set([...lastVisit.keys(), ...pays.keys(), ...lastWall.keys()])].filter((id) => !profs.has(id));
  if (saleIds.length) for (const p of rows<Row>(await db.from("profiles").select("id,full_name,created_at,last_seen,paid_until,role").in("id", saleIds.slice(0, 300)))) profs.set(p.id as string, p);

  const quota = { left: Number(process.env.TEAM_EMAILS_PER_RUN || 8) };
  const cap = Number(process.env.TEAM_PER_RUN || 30);
  let follow = 0, sales = 0;
  for (const p of profs.values()) {
    if (follow + sales >= cap) break;
    if (p.role === "admin") continue;
    const uid = p.id as string;
    const mine = touches.get(uid) ?? [];
    const myPays = (pays.get(uid) ?? []).map((x) => ({ status: x.status as "pending" | "approved" | "rejected", at: String(x.created_at), note: (x.admin_note as string | null) ?? null }));
    // Sales first: someone who reached the subscribe page is the warmest lead.
    const sale: SaleStudent = { id: uid, name: (p.full_name as string) ?? null, lastSeen: (p.last_seen as string) ?? null, paidUntil: (p.paid_until as string) ?? null, hadApproved: myPays.some((x) => x.status === "approved"), lastCheckout: lastVisit.get(uid) ?? null, lastPaywall: lastWall.get(uid) ?? null, payments: myPays, touches: mine };
    const sp = nextSale(sale, now);
    if (sp) {
      const code = `${sp.stage}:${sp.step}`;
      if (!(await claimOnce(`team:sales:${uid}:${code}:${cairoDay(now)}`))) continue;
      await deliver(uid, "sales", code, saleMessage(sale, sp, { appUrl, vodafone, instapay, exam: examOf.get(uid) ?? null }), { email: sp.step === 1, appUrl, emailQuota: quota });
      sales++;
      continue;
    }
    const myAn = (an.get(uid) ?? []).map((a) => ({ at: String(a.created_at), subject: String(a.subject), top: (a.top as string | null) ?? null }));
    const lastOk = Math.max(0, ...myAn.map((a) => t(a.at)));
    const lastFail = (failed.get(uid) ?? []).map((j) => String(j.created_at)).sort().pop() ?? null;
    const st: FollowStudent = { id: uid, name: (p.full_name as string) ?? null, createdAt: String(p.created_at), lastSeen: (p.last_seen as string) ?? null, paidUntil: (p.paid_until as string) ?? null, analyses: myAn, failedAt: lastFail && t(lastFail) > lastOk ? lastFail : null, touches: mine };
    const fp = nextFollowUp(st, now);
    if (!fp) continue;
    const code = `${fp.stage}:${fp.step}`;
    if (!(await claimOnce(`team:follow:${uid}:${code}:${cairoDay(now)}`))) continue;
    await deliver(uid, "follow_up", code, followMessage(st, fp, { appUrl, week: week.count ?? 0, exam: examOf.get(uid) ?? null }), { email: fp.step === 1, appUrl, emailQuota: quota });
    follow++;
  }
  return { ran: true, follow, sales };
}

/* ───────────────────────── what the team achieved (admin) ───────────────────────── */

export interface TeamTouch { kind: Employee; code: string; user_id: string | null; at: string }
/**
 * Pure: per employee over the window — students reached, who moved after the message (follow-up:
 * analysed or came back within 3 days; sales: sent a payment within 3 days), and the reasons students tapped.
 */
export function teamStats(input: { touches: TeamTouch[]; analyses: { user_id: string; at: string }[]; seen: Map<string, string | null>; payments: { user_id: string; at: string }[] }) {
  const out = {
    follow_up: { reached: 0, moved: 0, why: {} as Record<string, number> },
    sales: { reached: 0, moved: 0, why: {} as Record<string, number> },
  };
  const first = new Map<string, number>(); // `${kind}:${uid}` → first message time
  for (const x of input.touches) {
    if (!x.user_id) continue;
    if (x.code.startsWith("why:")) { const w = out[x.kind].why; const k = x.code.slice(4); w[k] = (w[k] ?? 0) + 1; continue; }
    const k = `${x.kind}:${x.user_id}`;
    const at = t(x.at);
    if (!first.has(k) || at < first.get(k)!) first.set(k, at);
  }
  for (const [k, at] of first) {
    const [kind, uid] = k.split(":") as [Employee, string];
    out[kind].reached++;
    const within = (iso: string) => { const x = t(iso); return x > at && x - at <= 3 * D; };
    const moved = kind === "sales"
      ? input.payments.some((p) => p.user_id === uid && within(p.at))
      : input.analyses.some((a) => a.user_id === uid && within(a.at)) || within(input.seen.get(uid) ?? "");
    if (moved) out[kind].moved++;
  }
  return out;
}

export async function teamReport(now = new Date(), days = 7) {
  if (!cloud.cloudMode) return null;
  const db = cloud.admin!;
  const since = new Date(now.getTime() - days * D).toISOString();
  const tq = await db.from("ops_actions").select("kind,code,user_id,created_at").in("kind", ["follow_up", "sales"]).gte("created_at", since).limit(5000);
  if (tq.error) return null;
  const touches = rows<Row>(tq).map((r) => ({ kind: r.kind as Employee, code: String(r.code), user_id: (r.user_id as string) ?? null, at: String(r.created_at) }));
  const ids = [...new Set(touches.map((x) => x.user_id).filter(Boolean))] as string[];
  if (!ids.length) return { days, ...teamStats({ touches, analyses: [], seen: new Map(), payments: [] }) };
  const part = ids.slice(0, 300);
  const [a, p, pr] = await Promise.all([
    db.from("analyses").select("user_id,created_at").in("user_id", part).gte("created_at", since),
    db.from("payments").select("user_id,created_at").in("user_id", part).gte("created_at", since),
    db.from("profiles").select("id,last_seen").in("id", part),
  ]);
  return {
    days,
    ...teamStats({
      touches,
      analyses: rows<Row>(a).map((r) => ({ user_id: String(r.user_id), at: String(r.created_at) })),
      payments: rows<Row>(p).map((r) => ({ user_id: String(r.user_id), at: String(r.created_at) })),
      seen: new Map(rows<Row>(pr).map((r) => [String(r.id), (r.last_seen as string) ?? null])),
    }),
  };
}

export const WHY_LABEL: Record<Employee, Record<string, string>> = {
  follow_up: Object.fromEntries(Object.entries(FOLLOW_WHY).map(([k, v]) => [k, v.title])),
  sales: Object.fromEntries(Object.entries(SALES_WHY).map(([k, v]) => [k, v.title])),
};
