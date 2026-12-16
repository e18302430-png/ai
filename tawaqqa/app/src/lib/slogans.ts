/**
 * «شعارات توقّع» — strong, honest Egyptian slogans shown prominently at entry (sign-in welcome + Home top)
 * to bond students to the brand. NO grade promises, no invented numbers — motivation and identity only.
 * Flag SHOW_SLOGANS (VITE_SLOGANS=0 to hide, build-time).
 */
import { useMemo } from "react";

export const SHOW_SLOGANS = (import.meta.env.VITE_SLOGANS as string | undefined) !== "0";

/** The signature line — the one that defines توقّع. Always shown as the hero on the sign-in screen. */
export const TAGLINE = { ar: "ذاكِر الصح… مش كل حاجة.", en: "Study the right things — not everything." };

/** Identity badge at entry (Ibrahim, 16 Dec). «أول» is tied to «مصرية» on purpose — defensible (the big
 *  rivals are foreign), not an unverifiable blanket "first in Egypt". Shown above the hero tagline. */
export const BADGE = { ar: "🇪🇬 أول منصة مصرية بتذاكرلك بالذكاء الاصطناعي", en: "🇪🇬 The first Egyptian platform that studies for you with AI" };

/** Rotating strong Egyptian slogans. Kept honest: effort & guidance, never a guaranteed grade. */
export const SLOGANS: { ar: string; en: string }[] = [
  { ar: "توقّع معاك خطوة بخطوة… لحد آخر امتحان.", en: "With you step by step — to your last exam." },
  { ar: "مش لوحدك في المذاكرة.", en: "You're not studying alone." },
  { ar: "ذاكِر زي الأوائل.", en: "Study like the top students." },
  { ar: "من أول ملف… لخطة كاملة.", en: "From your first file to a full plan." },
  { ar: "خلّي كل دقيقة مذاكرة تفرق.", en: "Make every study minute count." },
  { ar: "الامتحان مش هيفاجئك تاني.", en: "No more exam surprises." },
  { ar: "مذاكرتك… بس بذكاء.", en: "Your studying — just smarter." },
  { ar: "امتحانك قرب؟ إحنا جنبك.", en: "Exam close? We've got you." },
  { ar: "ذاكِر أقل… وافتكر أكتر.", en: "Study less, remember more." },
  { ar: "توقّع بيقولك تبدأ منين.", en: "Tawaqqa tells you where to start." },
];

/** Pick a slogan that stays stable within a mount but varies between visits. */
export function useSlogan(seed = Date.now()): { ar: string; en: string } {
  return useMemo(() => SLOGANS[Math.floor(seed / 60000) % SLOGANS.length], [seed]);
}
