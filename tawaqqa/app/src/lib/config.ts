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
export const PLAN = {
  code: "all" as const,
  egp: Number(import.meta.env.VITE_PLAN_PRICE_EGP || 250),
  ar: "اشتراك توقّع الشامل",
  en: "Tawaqqa All-in",
  periodAr: "للترم كله — لحد آخر امتحان",
  periodEn: "for the whole term — until your last exam",
  featuresAr: [
    "8 تحليلات توقّع كاملة في الترم (كل مادة بامتحاناتها القديمة)",
    "امتحانات تجريبية بأسلوب الممتحن مع التصحيح",
    "مدرّس توقّع الذكي: 40 سؤال يوميًا من ملزمتك",
    "بطاقات مراجعة ذكية وخطة مذاكرة يوم بيوم",
    "صوّرها وخلاص: 300 صفحة في الترم",
    "جدول المحاضرات والامتحانات + تذكيرات على الإيميل",
    "تحدّي الدفعة، ورقة الصفحة الواحدة، تقرير الأهل",
  ],
  featuresEn: [
    "8 full prediction analyses per term",
    "Mock exams in the examiner's style with grading",
    "AI tutor: 40 questions a day from your own material",
    "Smart flashcards and a day-by-day study plan",
    "Snap & clean: 300 pages per term",
    "Lecture & exam schedule + email reminders",
    "Class challenge, one-page sheet, parent report",
  ],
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
 * Secret address of the admin panel (no link to it anywhere in the platform).
 * Set VITE_ADMIN_PATH in Vercel to something long and random, e.g. "x7k2-control-9fq4".
 * Hiding the address is only the first lock: the panel also needs the admin role AND
 * 2-step verification (Google Authenticator), enforced by the database itself.
 */
export const ADMIN_PATH = ((env.VITE_ADMIN_PATH as string | undefined) || "").replace(/^\/+|\/+$/g, "");
export const isAdminPath = (pathname: string) => ADMIN_PATH.length >= 8 && pathname.replace(/\/+$/, "") === `/${ADMIN_PATH}`;
