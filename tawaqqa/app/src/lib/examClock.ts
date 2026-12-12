/**
 * «⏱️ ساعة الامتحان» — one brain for every exam-time screen. Every card that used to work out «فاضل قد إيه»
 * and «تعمل إيه» on its own (ExamPath, ExamRoad, HoursPlan, ExamRush, Ready, AfterExam…) reads this instead,
 * so the student never sees two different orders on the same screen. Pure functions, no storage, no AI.
 */

export type ClockMode = "none" | "term" | "week" | "night" | "morning" | "during" | "after";

export interface ClockExam {
  subject: string;
  /** Start time, ms since epoch. */
  at: number;
  source: "schedule" | "analysis" | "hours";
}

export interface ExamClock {
  mode: ClockMode;
  /** The exam the screen is about: the next one, or the one that just ended in «after». */
  exam: ClockExam | null;
  /** The exam after that one (for «after» → «خلّينا في اللي بعده»). */
  next: ClockExam | null;
  /** Until `exam` starts (negative once it started). */
  msLeft: number;
  /** Every upcoming exam, nearest first. */
  upcoming: ClockExam[];
}

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
/** An exam is assumed to last this long (Egyptian written exams: 2–3 hours). */
export const EXAM_LENGTH = 3 * HOUR;
/** «بعد الامتحان» stays on screen this long after it ends, unless the next exam is already tomorrow. */
export const AFTER_WINDOW = 12 * HOUR;
export const WEEK_MODE = 14 * DAY;
/** «صباح الامتحان» starts at this local hour on exam day. */
export const MORNING_FROM_HOUR = 5;

/** Date-only exam days (from an analysis) are taken as 9 AM local, like the rest of the app. */
export function dayAt(date: string, hour = 9): number {
  const t = new Date(`${date}T${String(hour).padStart(2, "0")}:00:00`).getTime();
  return Number.isFinite(t) ? t : NaN;
}

const sameLocalDay = (a: number, b: number) => {
  const x = new Date(a), y = new Date(b);
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
};
const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

/**
 * Every exam the app knows about, merged: the timetable (exact time) wins over an analysis' exam day (9 AM guess)
 * for the same subject on the same day; the «كام ساعة» tool's time is used only when nothing else is there.
 */
export function collectExams(src: {
  exams?: { subject: string; exam_at: string }[];
  items?: { subject: string; examDate?: string | null }[];
  hoursAt?: number | null;
  hoursSubject?: string;
}): ClockExam[] {
  const out: ClockExam[] = [];
  for (const e of src.exams ?? []) {
    const at = new Date(e.exam_at).getTime();
    if (Number.isFinite(at) && e.subject) out.push({ subject: e.subject, at, source: "schedule" });
  }
  for (const it of src.items ?? []) {
    if (!it.examDate || !it.subject) continue;
    const at = dayAt(it.examDate);
    if (!Number.isFinite(at)) continue;
    if (out.some((o) => norm(o.subject) === norm(it.subject) && sameLocalDay(o.at, at))) continue;
    out.push({ subject: it.subject, at, source: "analysis" });
  }
  if (src.hoursAt && Number.isFinite(src.hoursAt) && !out.some((o) => Math.abs(o.at - src.hoursAt!) < 6 * HOUR)) {
    out.push({ subject: src.hoursSubject ?? "", at: src.hoursAt, source: "hours" });
  }
  return out.sort((a, b) => a.at - b.at);
}

/** Which mode the platform is in right now, and for which exam. */
export function examClock(exams: ClockExam[], now = Date.now()): ExamClock {
  const sorted = [...exams].sort((a, b) => a.at - b.at);
  // «في الامتحان» / «بعد الامتحان» only for a real start time (the timetable). A date-only exam is a 9 AM
  // guess: an exam at 1 PM must not tell the student «phone away, you're in the exam» at 9.
  const exact = (e: ClockExam) => e.source === "schedule";
  const upcoming = sorted.filter((e) => e.at > now || (!exact(e) && sameLocalDay(now, e.at)));
  const during = sorted.find((e) => exact(e) && e.at <= now && now < e.at + EXAM_LENGTH);
  if (during) return { mode: "during", exam: during, next: upcoming[0] ?? null, msLeft: during.at - now, upcoming };

  const nextExam = upcoming[0] ?? null;
  const justEnded = [...sorted].reverse().find((e) => exact(e) && e.at + EXAM_LENGTH <= now && now < e.at + EXAM_LENGTH + AFTER_WINDOW);
  // Just came out of an exam, and the next one isn't tonight: «كان إزاي؟» first.
  if (justEnded && (!nextExam || nextExam.at - now > DAY)) {
    return { mode: "after", exam: justEnded, next: nextExam, msLeft: justEnded.at - now, upcoming };
  }
  if (!nextExam) return { mode: "none", exam: null, next: null, msLeft: Infinity, upcoming };

  const left = Math.max(0, nextExam.at - now);
  const morningStart = new Date(nextExam.at);
  morningStart.setHours(MORNING_FROM_HOUR, 0, 0, 0);
  const mode: ClockMode =
    sameLocalDay(now, nextExam.at) && now >= morningStart.getTime() ? "morning"
    : left <= DAY ? "night"
    : left <= WEEK_MODE ? "week"
    : "term";
  return { mode, exam: nextExam, next: upcoming[1] ?? null, msLeft: left, upcoming };
}

/** «فاضل ٣ أيام و٤ ساعات» / «فاضل ٥ ساعات و١٢ دقيقة» / «فاضل ٤٠ دقيقة» — Arabic digits, the biggest two units. */
export function leftText(ms: number, lang: "ar" | "en" = "ar"): string {
  if (!Number.isFinite(ms) || ms <= 0) return lang === "ar" ? "دلوقتي" : "now";
  const d = Math.floor(ms / DAY), h = Math.floor((ms % DAY) / HOUR), m = Math.floor((ms % HOUR) / 60_000);
  const n = (x: number) => (lang === "ar" ? x.toLocaleString("ar-EG") : String(x));
  if (lang === "en") return d ? `${d}d ${h}h left` : h ? `${h}h ${m}m left` : `${Math.max(1, m)}m left`;
  const days = (x: number) => (x === 1 ? "يوم" : x === 2 ? "يومين" : `${n(x)} ${x <= 10 ? "أيام" : "يوم"}`);
  const hours = (x: number) => (x === 1 ? "ساعة" : x === 2 ? "ساعتين" : `${n(x)} ${x <= 10 ? "ساعات" : "ساعة"}`);
  const mins = (x: number) => (x === 1 ? "دقيقة" : x === 2 ? "دقيقتين" : `${n(x)} ${x <= 10 ? "دقايق" : "دقيقة"}`);
  if (d) return `فاضل ${days(d)}${h ? ` و${hours(h)}` : ""}`;
  if (h) return `فاضل ${hours(h)}${m ? ` و${mins(m)}` : ""}`;
  return `فاضل ${mins(Math.max(1, m))}`;
}

/** The one headline each mode shows on top (the single next step lives in the card under it). */
export const MODE_TITLE: Record<ClockMode, { icon: string; ar: string; en: string }> = {
  none: { icon: "🗓️", ar: "حط ميعاد امتحانك", en: "Add your exam date" },
  term: { icon: "🗓️", ar: "وضع الترم", en: "Term mode" },
  week: { icon: "🎯", ar: "أسبوع الامتحان", en: "Exam fortnight" },
  night: { icon: "🌙", ar: "ليلة الامتحان", en: "Exam night" },
  morning: { icon: "☀️", ar: "صباح الامتحان", en: "Exam morning" },
  during: { icon: "✍️", ar: "إنت في الامتحان دلوقتي — بالتوفيق", en: "In the exam — good luck" },
  after: { icon: "✅", ar: "خلصت الامتحان", en: "Exam done" },
};
