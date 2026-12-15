// Public configuration (safe in the browser). Set in Vercel → Environment Variables.
const env = import.meta.env;

/** Support WhatsApp in international format without "+", e.g. 201012345678. */
export const SUPPORT_WHATSAPP = (env.VITE_SUPPORT_WHATSAPP as string | undefined)?.replace(/\D/g, "") || "";
/** Where students send manual payments. */
export const PAY_VODAFONE_CASH = (env.VITE_PAY_VODAFONE_CASH as string | undefined) || "";
export const PAY_INSTAPAY = (env.VITE_PAY_INSTAPAY as string | undefined) || "";

export const waLink = (phoneIntl: string, text: string) => `https://wa.me/${phoneIntl}?text=${encodeURIComponent(text)}`;
/** Share sheet to any contact (no phone) — WhatsApp picks the chat. */
export const waShare = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;

/**
 * ONE all-inclusive subscription: 250 EGP for the whole term (until the last exam).
 * Term 1 ends 31 Jan, term 2 ends 31 Jul (covers the whole Thanaweya season).
 * Recommended by docs/experts/09-growth-competition.md.
 */
/** Launch discount on every plan (0.5 = 50% off). Set to 0 to end it — keep it equal to server/src/paymob.ts. */
export const LAUNCH_DISCOUNT = 0.5;
export const discounted = (egp: number) => Math.max(1, Math.round(egp * (1 - LAUNCH_DISCOUNT)));
/** «خصم الانطلاق ٥٠٪» — the badge text, or "" when there is no discount. */
export const discountLabel = (lang: "ar" | "en") => (LAUNCH_DISCOUNT > 0 ? (lang === "ar" ? `خصم الانطلاق ${Math.round(LAUNCH_DISCOUNT * 100)}%` : `Launch ${Math.round(LAUNCH_DISCOUNT * 100)}% off`) : "");

/** «الترم كله بـ٢٠ جنيه» (Ibrahim, 12 Dec 2026): one cheap price for every subject, the whole term. Same in server/src/paymob.ts. */
export const TERM_EGP = 20;
/** The short passes (3 days / a week) stay in the code for students who already bought them, but aren't offered:
 *  at 20 EGP for the whole term they no longer make sense. */
export const OFFER_SHORT_PLANS = false;
/** «⏱️ ساعة الامتحان» Home: one clock on top, cards picked by the mode. false = the old Home, untouched. */
export const HOME_V2 = true;

/**
 * «تدريب توفاس» — a topical entry for the البرمجة والذكاء الاصطناعي (أولى ثانوي) exam, powered by the
 * existing zero-upload Learn/quiz pipeline. Nothing new on the server; it only presets the subject and
 * shows generic starter concepts. Build-time switch: set VITE_TOFAS=0 and redeploy to hide it (not instant).
 */
export const TOFAS_PRACTICE = (env.VITE_TOFAS as string | undefined) !== "0";

export const PLAN = {
  code: "all" as const,
  was: 250, // the old list price, shown struck through
  egp: TERM_EGP, // fixed in code (server: paymob.ts PRICES) — no Vercel variable can override it
  ar: "اشتراك توقّع الشامل",
  en: "Tawaqqa All-in",
  periodAr: "للترم كله — لحد آخر امتحان",
  periodEn: "for the whole term — until your last exam",
  featuresAr: [
    "8 تحليلات توقّع كاملة في الترم (كل مادة بامتحاناتها القديمة)",
    "امتحانات تجريبية بأسلوب الممتحن مع التصحيح",
    "مدرّس توقّع الذكي: 15 سؤال يوميًا من ملزمتك",
    "بطاقات مراجعة ذكية وخطة مذاكرة يوم بيوم",
    "صوّرها وخلاص: 300 صفحة في الترم",
    "جدول المحاضرات والامتحانات + تذكيرات على الإيميل",
    "تحدّي الدفعة، ورقة الصفحة الواحدة، تقرير الأهل",
  ],
  featuresEn: [
    "8 full prediction analyses per term",
    "Mock exams in the examiner's style with grading",
    "AI tutor: 15 questions a day from your own material",
    "Smart flashcards and a day-by-day study plan",
    "Snap & clean: 300 pages per term",
    "Lecture & exam schedule + email reminders",
    "Class challenge, one-page sheet, parent report",
  ],
};

/**
 * Short plans for the moment students actually buy (the night before an exam). Same features as the
 * term plan, for a few days. Their codes are ones the payments table already accepts; approving gives
 * the days below (supabase/migrations/0027_short_plans.sql). Shown only once that migration ran.
 */
export type PlanCode = "all" | "exam_pass" | "monthly";
export const SHORT_PLANS = [
  { code: "exam_pass" as const, was: 39, egp: discounted(39), days: 3, ar: "باقة ليلة الامتحان", en: "Exam-night pass", noteAr: "3 أيام كاملة · كل حاجة مفتوحة", noteEn: "3 full days · everything unlocked" },
  // «باقة امتحان المادة»: a week to revise one subject up to its exam — the cheap first payment; its price
  // is deducted later if the student moves to the term plan (Checkout «ادفع الفرق بس»).
  { code: "monthly" as const, was: 49, egp: discounted(49), days: 7, ar: "باقة امتحان المادة", en: "Subject exam pass", noteAr: "أسبوع تراجع فيه مادتك لحد الامتحان · كل حاجة مفتوحة", noteEn: "A week to revise your subject up to the exam · everything unlocked" },
];
/** The cheapest way in («من 20 ج» during the launch discount), for every place that used to show only the term price. */
export const FROM_EGP = OFFER_SHORT_PLANS ? Math.min(PLAN.egp, ...SHORT_PLANS.map((p) => p.egp)) : PLAN.egp;
/** The plans a student can buy right now (the term plan first). */
export const OFFERED = OFFER_SHORT_PLANS ? SHORT_PLANS : [];
/** A plan tapped anywhere (home ladder, paywall…) is the one Checkout opens with. */
export function choosePlan(code: PlanCode) { try { sessionStorage.setItem("tawaqqa.plan", code); } catch { /* private mode */ } }
export function chosenPlan(): PlanCode | null {
  try { const c = sessionStorage.getItem("tawaqqa.plan"); sessionStorage.removeItem("tawaqqa.plan"); return c === "all" || c === "exam_pass" || c === "monthly" ? c : null; } catch { return null; }
}
export const planName = (code: string, lang: "ar" | "en") => SHORT_PLANS.find((p) => p.code === code)?.[lang] ?? PLAN[lang];
/** Admin approve button: what this payment buys. */
export const planUntil = (code: string, from = new Date()): Date => {
  const short = SHORT_PLANS.find((p) => p.code === code);
  return short ? new Date(Math.max(Date.now(), +from) + short.days * 86_400_000) : termEnd(from);
};

/** End of the current term (31 Jan / 31 Jul); within 14 days of the end → next term. Mirrors SQL term_end(). */
export function termEnd(d = new Date()): Date {
  const y = d.getFullYear();
  const m = d.getMonth() + 1;
  let e = m >= 2 && m <= 7 ? new Date(y, 6, 31) : m === 1 ? new Date(y, 0, 31) : new Date(y + 1, 0, 31);
  if ((+e - +d) / 86_400_000 < 14) e = e.getMonth() === 0 ? new Date(e.getFullYear(), 6, 31) : new Date(e.getFullYear() + 1, 0, 31);
  return e;
}


/**
 * Google OAuth *client ID* (public, not a secret). Sign-in uses Google's own button on our domain
 * (Google Identity Services → supabase.auth.signInWithIdToken), so the Google window shows the
 * platform's address instead of the Supabase project address.
 */
export const GOOGLE_CLIENT_ID = (env.VITE_GOOGLE_CLIENT_ID as string | undefined) || "261304660316-n24i735v44e7n3t8k95et486lppq0sfj.apps.googleusercontent.com";
/** «ادخل بجوجل» — on by default (set VITE_GOOGLE_LOGIN=0 to hide it). Email-code login stays as a fallback. */
export const GOOGLE_LOGIN = (env.VITE_GOOGLE_LOGIN as string | undefined) !== "0";
