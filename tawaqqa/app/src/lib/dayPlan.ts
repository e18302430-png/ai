/**
 * «🗺️ خريطة الطريق للامتحان» — when the exam is more than 3 days away, the hour plan becomes a road:
 * one station per day (or per few days when it's far), from «ارفع ورتّب» to the exam flag.
 * The last night hands over to the videos' hour plan.
 *
 * Built on study methods with solid evidence: the most important first (from the student's own
 * exams), test yourself right after each part (retrieval practice), come back to old parts after
 * a gap (spaced repetition), a full mock before the end, then only your mistakes.
 * Pure: no React, no storage — tested in dayPlan.test.ts.
 */
import type { HoursTool } from "./hoursPlan";

export interface RoadStop {
  /** Days before the exam this stop starts (fractional days are fine). */
  at: number;
  /** Short label on the map: «اليوم ١», «الأيام ٤–٦», «ليلة الامتحان». */
  label: string;
  title: string;
  body: string;
  tool: HoursTool;
  icon: string;
  /** A spaced review stop (drawn differently on the map). */
  review?: boolean;
}

export interface Road {
  days: number;
  name: string;
  stops: RoadStop[];
  twist: string;
  /** Ch.26: rest and sleep are part of the plan, every day. */
  rest: string;
}

const AR = "٠١٢٣٤٥٦٧٨٩";
export const arNum = (n: number) => String(n).replace(/\d/g, (d) => AR[Number(d)]);

/** The most stops a phone map shows before days get grouped. */
const MAX_STUDY = 7;

export function roadForDays(daysLeft: number): Road {
  const D = Math.max(4, Math.min(60, Math.ceil(daysLeft - 1e-9)));
  const stops: RoadStop[] = [];
  let day = 1;
  const lab = (a: number, b = a) => (a === b ? `اليوم ${arNum(a)}` : `الأيام ${arNum(a)}–${arNum(b)}`);
  const at = (d: number) => D - (d - 1);

  stops.push({ at: at(day), label: lab(day), icon: "📤", tool: "upload", title: "ارفع ورتّب", body: "ارفع الملزمة أو المحاضرات. توقّع يرتّبلك المنهج من الأهم للأقل، فتعرف تبدأ منين." });
  if (D >= 6) day++;
  stops.push({ at: D >= 6 ? at(day) : D - 0.5, label: D >= 6 ? lab(day) : lab(1), icon: "📄", tool: "papers", title: "امتحانات السنين اللي فاتت", body: "توقّع يوريك الأسئلة اللي بتتكرر كل سنة. دي اللي هتحدد ترتيب مذاكرتك." });
  day++;

  // Study days: everything between the start and the last two days + the exam night.
  const lastStudy = D - 2;
  const span = Math.max(1, lastStudy - day + 1);
  const n = Math.min(span, MAX_STUDY);
  let part = 1;
  for (let i = 0; i < n; i++) {
    const a = day + Math.floor((i * span) / n);
    const b = day + Math.floor(((i + 1) * span) / n) - 1;
    // Every third stop: go back to the older parts (spaced review) instead of a new one.
    const review = i > 0 && (i + 1) % 3 === 0;
    stops.push(review
      ? { at: at(a), label: lab(a, b), icon: "🔁", tool: "quiz", review: true, title: "ارجع للي فات", body: "أسئلة سريعة على الأجزاء اللي خلّصتها. الرجوع بعد كام يوم هو اللي بيثبّت في الدماغ." }
      : { at: at(a), label: lab(a, b), icon: "📘", tool: "top", title: `الجزء ${arNum(part)} من الأهم`, body: part === 1 ? "افهمه بالمصري، وبعد ما تخلّصه توقّع يسألك عليه على طول. اللي تغلط فيه يتشرحلك تاني." : "نفس الدايرة: افهم ← اختبر نفسك ← اتقن ✅. ماتعدّيش غير لما تحل صح." });
    if (!review) part++;
  }

  stops.push({ at: 2, label: "قبلها بيومين", icon: "⏱️", tool: "mock", title: "امتحان كامل", body: "اقفل الكتاب وحل امتحان كامل من ملفاتك، في نفس وقت الامتحان الحقيقي." });
  stops.push({ at: 1, label: "اليوم الأخير", icon: "🎯", tool: "mistakes", title: "غلطاتك بس", body: "مش المنهج كله. راجع اللي غلطت فيه، وورقة فاضية: اكتب من دماغك عناوين كل جزء." });
  stops.push({ at: 0.5, label: "ليلة الامتحان", icon: "🌙", tool: "sleep", title: "خطة الـ ٨ ساعات… ونام", body: "الليلة دي بتتحول لخطة الساعات اللي في الفيديو، بالدقيقة. والنوم جزء من المذاكرة." });

  // Keep the stops in order with no duplicate starts (short roads squeeze).
  const out: RoadStop[] = [];
  for (const s of stops) if (!out.length || s.at < out[out.length - 1].at) out.push(s);
  return {
    days: D,
    name: D === 7 ? "طريقك في أسبوع" : D === 14 ? "طريقك في أسبوعين" : `طريقك في ${arNum(D)} يوم`,
    stops: out,
    twist: "كل جزء بتخلّصه بتختبر نفسك فيه على طول. ده اللي بيفرق بين اللي قرا واللي فاهم.",
    rest: D >= 7
      ? "كل يوم: ٥٠ دقيقة مذاكرة ← ١٠ دقايق راحة، ونوم ٧–٨ ساعات. ونص يوم خفيف كل أسبوع."
      : "كل يوم: ٥٠ دقيقة مذاكرة ← ١٠ دقايق راحة، ونوم ٧–٨ ساعات كل ليلة.",
  };
}

/** Index of the stop happening now (-1 = before the first). */
export function currentStop(road: Road, daysLeft: number): number {
  let cur = -1;
  road.stops.forEach((s, i) => { if (daysLeft <= s.at + 1e-9) cur = i; });
  return cur;
}

/** «السبت ١٩ ديسمبر» for when a stop starts. */
export function stopDate(examAt: number, daysBefore: number): string {
  const d = new Date(examAt - daysBefore * 86_400_000);
  return d.toLocaleDateString("ar-EG", { weekday: "long", day: "numeric", month: "long" });
}
