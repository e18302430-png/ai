import type { AnalysisResult } from "./types";
import { PLAN, termEnd } from "./config";

/** Free trial shows the top N topics; everything that reveals the rest is paid (docs/experts/11). */
export const FREE_TOPICS = 3;

export const visibleTopicIds = (r: AnalysisResult) => new Set(r.topics.slice(0, FREE_TOPICS).map((t) => t.id));

export function lockedSummary(r: AnalysisResult) {
  const locked = r.topics.slice(FREE_TOPICS);
  const high = locked.filter((t) => t.probability >= 0.5).length;
  const total = r.topics.reduce((a, t) => a + t.probability, 0) || 1;
  const mass = Math.round((locked.reduce((a, t) => a + t.probability, 0) / total) * 100);
  return { count: locked.length, high, mass };
}

/** Honest per-day price from the days actually left in the term. */
export function perDay(now = new Date()) {
  const days = Math.max(1, Math.ceil((+termEnd(now) - +now) / 86_400_000));
  return { days, egp: Math.max(1, Math.round((PLAN.egp / days) * 10) / 10) };
}

export function parentPayText(lang: "ar" | "en", subject: string, link: string) {
  return lang === "ar"
    ? `ماما/بابا 💜 أنا بذاكر على منصة «توقّع» وبتساعدني أعرف أذاكر إيه الأول في ${subject} من امتحانات المدرس القديمة، وفيها مدرّس ذكي وخطة لحد الامتحان. الاشتراك ${PLAN.egp} جنيه للترم كله (يعني تمن حصة واحدة)، وفيه ضمان استرجاع خلال 7 أيام. ممكن تحوّلولي؟ ${link}`
    : `Hi 💜 I'm studying with Tawaqqa — it shows me what to study first in ${subject} from my teacher's past exams, with an AI tutor and a plan to exam day. It's EGP ${PLAN.egp} for the whole term (one tutoring session), with a 7-day refund. Could you pay for it? ${link}`;
}
