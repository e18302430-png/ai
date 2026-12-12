import { arCount } from "./arCount";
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

/**
 * What the parent message can say about the student's real study, kept fresh by App (no network).
 * A parent pays for proof their child is studying seriously — not for "AI".
 */
export interface ParentFacts { subjects: string[]; topTopics: string[]; topSubject: string; exam: { subject: string; days: number } | null; vodafone: string; level: "thanaweya" | "university" | null }
let facts: ParentFacts = { subjects: [], topTopics: [], topSubject: "", exam: null, vodafone: "", level: null };
/**
 * Who pays: a Thanaweya/Azhar student's parent pays; a university student pays from their own pocket
 * (or gets the term free by bringing 3 classmates). Each sees the route that actually works for them.
 */
export const isUniStudent = () => facts.level === "university";
/** University framing: per subject for the whole term, against one subject's revision course. */
export function perSubject(subjects = Math.max(facts.subjects.length, 6)) {
  return Math.max(1, Math.round(PLAN.egp / Math.max(1, subjects)));
}
export const setParentFacts = (f: Partial<ParentFacts>) => { facts = { ...facts, ...f }; };

export function parentPayText(lang: "ar" | "en", subject: string, link: string, plan: { egp: number; name?: string } = { egp: PLAN.egp }) {
  const termPlan = plan.egp === PLAN.egp && !plan.name;
  const f = facts;
  const subs = f.subjects.slice(0, 6);
  if (lang === "en") {
    return [
      "Hi 💜 I'm studying with Tawaqqa: it ranks my lessons by how likely they are in the exam, from my teacher's past papers, with a tutor and a day-by-day plan.",
      subs.length ? `📚 Analysed so far: ${subs.join(", ")}` : "",
      f.topTopics.length ? `🎯 Top lessons in ${f.topSubject}: ${f.topTopics.join(" · ")}` : "",
      f.exam ? `⏳ ${f.exam.subject} exam in ${f.exam.days} day${f.exam.days === 1 ? "" : "s"}` : "",
      termPlan ? `It's EGP ${plan.egp} for the whole term (less than one tutoring session), with a 7-day full refund.` : `${plan.name ?? "The plan"} is EGP ${plan.egp}. 7-day full refund.`,
      f.vodafone ? `💳 To pay: Vodafone Cash ${f.vodafone}, amount EGP ${plan.egp}, then send me the receipt screenshot and I'll upload it.` : "",
      `🔗 ${link}`,
    ].filter(Boolean).join("\n");
  }
  return [
    "ماما/بابا 💜",
    `أنا بذاكر على منصة «توقّع»: بترتّبلي دروس ${subject} حسب احتمال إنها تيجي في الامتحان من امتحانات ${facts.level === "university" ? "الدكتور" : "المدرس"} القديمة، وفيها مدرّس ذكي وخطة يوم بيوم لحد الامتحان.`,
    subs.length ? `📚 حللت لحد دلوقتي: ${subs.join("، ")}${subs.length > 1 ? ` (${subs.length} مواد)` : ""}` : "",
    f.topTopics.length ? `🎯 أهم دروس ${f.topSubject} عندي: ${f.topTopics.join(" · ")}` : "",
    f.exam ? `⏳ امتحان ${f.exam.subject} ${f.exam.days <= 1 ? "بكرة" : `بعد ${arCount(f.exam.days, "day")}`}` : "",
    termPlan ? `الاشتراك ${plan.egp} جنيه للترم كله (أقل من تمن حصة درس واحدة)، وفيه ضمان استرجاع كامل خلال 7 أيام.` : `${plan.name ?? "الباقة"} بـ${plan.egp} جنيه بس، وفيها ضمان استرجاع خلال 7 أيام.`,
    f.vodafone ? `💳 لو هتحوّل: فودافون كاش على ${f.vodafone} بمبلغ ${plan.egp} جنيه، وابعتلي صورة التحويل وأنا أرفعها.` : "",
    `🔗 ${link}`,
  ].filter(Boolean).join("\n");
}

/** Minutes until the free daily questions come back (midnight Cairo — the server's day). */
export function minutesToCairoMidnight(now = new Date()): number {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now).split(":").map(Number);
  return Math.max(1, 1440 - (h * 60 + m));
}

/** «بعد 3 ساعات» / «بعد 40 دقيقة» — when the free questions return. */
export function resetIn(lang: "ar" | "en", now = new Date()): string {
  const mins = minutesToCairoMidnight(now);
  if (mins < 60) return lang === "ar" ? `بعد ${mins} دقيقة` : `in ${mins} min`;
  const h = Math.round(mins / 60);
  return lang === "ar" ? `بعد ${h === 1 ? "ساعة" : h === 2 ? "ساعتين" : `${h} ساعات`}` : `in ${h} h`;
}
