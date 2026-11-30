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

export interface Plan {
  code: "exam_pass" | "monthly" | "term" | "thanaweya_year";
  egp: number;
  days: number;
  ar: string;
  en: string;
  noteAr: string;
  noteEn: string;
  best?: boolean;
}

// Prices from docs/experts/02-revenue-pricing.md. Days are what admin approval grants.
export const PLANS: Plan[] = [
  { code: "exam_pass", egp: 49, days: 14, ar: "باقة امتحان", en: "Exam pass", noteAr: "أسبوعين قبل الامتحان", noteEn: "2 weeks before an exam" },
  { code: "monthly", egp: 149, days: 30, ar: "شهري", en: "Monthly", noteAr: "كل المواد لمدة شهر", noteEn: "All subjects for a month", best: true },
  { code: "term", egp: 449, days: 120, ar: "ترم كامل", en: "Full term", noteAr: "4 شهور — وفّر 25%", noteEn: "4 months — save 25%" },
  { code: "thanaweya_year", egp: 899, days: 365, ar: "سنة الثانوية", en: "Thanaweya year", noteAr: "السنة كلها لحد الامتحانات", noteEn: "The whole year" },
];
export const planByCode = (c: string) => PLANS.find((p) => p.code === c);
