/**
 * One all-inclusive subscription. Free users get a lifetime trial bucket so they feel
 * the value before paying; subscribers get generous monthly fair-use caps that protect
 * AI costs (see docs/experts/09-growth-competition.md).
 */
export type Kind = "analysis" | "tutor" | "scan" | "tutor_daily" | "qbank" | "book" | "grade" | "audio" | "voice";

const n = (v: string | undefined, d: number) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : d);

/** Free trial (lifetime): enough for the "aha" moment — one real analysis. */
export const FREE: Record<Kind, number> = {
  analysis: n(process.env.FREE_ANALYSES, 1),
  tutor: n(process.env.FREE_TUTOR_QUESTIONS, 5),
  scan: n(process.env.FREE_SCANS, 3),
  tutor_daily: n(process.env.FREE_TUTOR_PER_DAY, 3), // after the 5 welcome questions: a reason to come back every day
  qbank: n(process.env.FREE_QBANK, 1),
  book: n(process.env.FREE_BOOK, 1),
  grade: n(process.env.FREE_GRADE, 2),
  audio: n(process.env.FREE_AUDIO, 1),
  voice: n(process.env.FREE_VOICE, 2), // human-voice podcasts
};

/** Subscriber fair use: analyses & scans per term, tutor questions per day. */
export const PAID: Record<Kind, number> = {
  analysis: n(process.env.PAID_ANALYSES_PER_TERM, 8),
  tutor: n(process.env.PAID_TUTOR_PER_DAY, 15), // docs/experts/23: keeps AI cost per student under the 250 EGP term price
  scan: n(process.env.PAID_SCANS_PER_TERM, 300),
  tutor_daily: 0,
  qbank: n(process.env.PAID_QBANK_PER_TERM, 40),
  book: n(process.env.PAID_BOOK_PER_TERM, 15),
  grade: n(process.env.PAID_GRADE_PER_TERM, 150),
  audio: n(process.env.PAID_AUDIO_PER_TERM, 40),
  voice: n(process.env.PAID_VOICE_PER_TERM, 30),
};
/** @deprecated name kept for imports */
export const PAID_PER_MONTH = PAID;

/** T1 = Aug→Jan, T2 = Feb→Jul (Cairo). Same rule as public.term_key() in SQL. */
export function termKey(d = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit" }).formatToParts(d);
  const y = Number(parts.find((p) => p.type === "year")!.value);
  const m = Number(parts.find((p) => p.type === "month")!.value);
  if (m >= 2 && m <= 7) return `T2-${y - 1}`;
  return `T1-${m === 1 ? y - 1 : y}`;
}

export function cairoDay(d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** Counter period for a paid user. */
export const paidPeriod = (kind: Kind, d = new Date()) => (kind === "tutor" || kind === "tutor_daily" ? cairoDay(d) : termKey(d));

/**
 * Official exam windows (e.g. Thanaweya Amma papers) during which solving tools
 * (tutor, scan) are paused — the platform must never be usable to cheat live.
 * EXAM_BLACKOUT="2027-06-26T08:00+03:00/2027-06-26T12:30+03:00;2027-06-28T08:00+03:00/2027-06-28T12:30+03:00"
 */
export function inExamBlackout(now = new Date(), spec = process.env.EXAM_BLACKOUT || ""): boolean {
  return spec
    .split(";")
    .map((w) => w.split("/").map((x) => new Date(x.trim())))
    .some(([a, b]) => a && b && !isNaN(+a) && !isNaN(+b) && now >= a && now <= b);
}
