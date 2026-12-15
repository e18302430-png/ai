/**
 * «تدريب توفاس» content. TOFAS (توفاس) is the Ministry's البرمجة والذكاء الاصطناعي exam for أولى ثانوي,
 * sat in school on the Qureo (كيريو) platform.
 *
 * HONESTY: we do NOT have — and must not fabricate — the official syllabus or the real exam questions.
 * The ministry broadcasts official «نماذج استرشادية» on قناة مدرستنا ٣ and the exam runs on كيريو; those are
 * the real sources. The chips below are GENERIC, universally-true intro programming/AI concepts offered as
 * starting points for practice, never claimed as "the TOFAS syllabus". Practice here is Tawaqqa-written,
 * exam-style, not official or past-exam questions.
 */

/** The subject exactly as it appears in the أولى ثانوي catalog (lib/catalog-data.json → g1 → general). */
export const TOFAS_SUBJECT_AR = "البرمجة والذكاء الاصطناعي";
export const TOFAS_SUBJECT_EN = "Programming & AI";

/** Generic starting concepts (NOT an official breakdown) — any intro programming/AI course covers these. */
export const TOFAS_STARTERS: { ar: string; en: string }[] = [
  { ar: "الخوارزمية وخطوات حل المشكلة", en: "Algorithms & problem-solving steps" },
  { ar: "المتغيّرات وأنواع البيانات", en: "Variables & data types" },
  { ar: "الجُمَل الشرطية (لو / إذا)", en: "Conditionals (if / else)" },
  { ar: "التكرار والحلقات", en: "Loops & iteration" },
  { ar: "البرمجة بالكتل والأوامر المتسلسلة", en: "Block & sequential programming" },
  { ar: "أساسيات الذكاء الاصطناعي", en: "AI basics" },
  { ar: "أمن المعلومات والسلوك الرقمي", en: "Info security & digital citizenship" },
];

/** True when the student is studying the TOFAS subject (handles small spelling variants). */
export function isTofasSubject(name: string): boolean {
  const n = name.replace(/\s+/g, " ").trim();
  return n === TOFAS_SUBJECT_AR || n === TOFAS_SUBJECT_EN || (/برمجة/.test(n) && /ذكاء/.test(n));
}
