/**
 * «🎓 البكالوريا ببساطة» — the facts behind the landing guide. Only points that several news reports of
 * the ministry's announcements agree on (checked 13 Dec 2026). Numbers the reports disagree on (the retry
 * fee, the month of each attempt) are left out on purpose. Update the date when anything changes.
 */
export const BAC_CHECKED = "١٣ ديسمبر ٢٠٢٦";

/** First term exams for the transfer years (1st and 2nd secondary), from the ministry's school-year map. */
export const TERM1_FROM = "2027-01-09";
export const TERM1_TO = "2027-01-14";

/** Days until a YYYY-MM-DD date (Cairo-ish, whole days), never negative. */
export function daysUntil(isoDay: string, now = new Date()): number {
  const target = new Date(`${isoDay}T08:00:00+02:00`).getTime();
  return Math.max(0, Math.ceil((target - now.getTime()) / 86_400_000));
}

/** 2nd/3rd year Baccalaureate: at least 60% of the weekly and monthly assessments of a subject to sit its first attempt. */
export const ASSESS_MIN = 0.6;

export interface AssessCheck { pct: number; ok: boolean; more: number }
/** done of total assessments → share, whether it reaches 60%, and how many more are needed if not. */
export function assessCheck(done: number, total: number): AssessCheck | null {
  if (!Number.isFinite(done) || !Number.isFinite(total) || total <= 0 || done < 0) return null;
  const d = Math.min(Math.floor(done), Math.floor(total));
  const t = Math.floor(total);
  const need = Math.ceil(ASSESS_MIN * t - 1e-9);
  return { pct: Math.round((d / t) * 100), ok: d >= need, more: Math.max(0, need - d) };
}

export const SOURCES: { label: string; url: string }[] = [
  { label: "أخبار اليوم: إنجاز 60% من التقييمات شرط دخول الامتحان", url: "https://m.akhbarelyom.com/news/NewDetails/4866050/1/إنجاز-60-من-التقييمات-شرط-دخول-الامتحان-" },
  { label: "الوطن: أعمال سنة أم قواعد لدخول الامتحان؟", url: "https://www.elwatannews.com/news/details/8332597" },
  { label: "الوطن: المواد الدراسية للبكالوريا 2026-2027 وللمسارات الأربعة", url: "https://www.elwatannews.com/news/details/8344483" },
  { label: "الدستور: الخريطة الزمنية لامتحانات نصف العام 2027", url: "https://www.dostor.org/5767555" },
  { label: "بوابة الأهرام: مواد الصف الأول الثانوي", url: "https://gate.ahram.org.eg/News/5244554.aspx" },
  { label: "الدستور: التعليم تستعد لإتاحة نماذج استرشادية لتانية ثانوي بكالوريا 2027", url: "https://www.dostor.org/5765132" },
  { label: "كشكول: الأزهر يتيح نماذج استرشادية لأولى ثانوي بكالوريا 2027", url: "https://www.kashqol.com/277407" },
];

/**
 * «📝 النماذج الاسترشادية» — where each one stands (checked BAC_CHECKED). «ready» only when the publisher
 * itself announced it; no download links here: we don't host copies or guess official URLs.
 */
export type ModelStatus = "ready" | "partial" | "soon";
export const MODELS: { who: string; status: ModelStatus; note: string; url?: string; urlLabel?: string }[] = [
  { who: "تانية ثانوي بكالوريا (الوزارة)", status: "soon", note: "الوزارة بتجهّزها ولسه ما اتنشرتش. بتنزل على صفحة النماذج في موقع الوزارة.", url: "https://moe.gov.eg/ar/guide_models1_2sec", urlLabel: "صفحة نماذج أولى وتانية ثانوي — موقع الوزارة" },
  { who: "أولى ثانوي بكالوريا أزهري", status: "ready", note: "قطاع المعاهد الأزهرية نشر ٩٧ نموذج للترم الأول في ٢٠ مادة، PDF على بوابته الرسمية. تلاقيهم فوق." },
  { who: "أولى ثانوي (الوزارة)", status: "partial", note: "نماذج البرمجة والذكاء الاصطناعي نزلت. وصفحة نماذج أولى ثانوي الرسمية على موقع الوزارة.", url: "https://moe.gov.eg/ar/guide_models_1sec/", urlLabel: "صفحة نماذج أولى ثانوي — موقع الوزارة" },
];
