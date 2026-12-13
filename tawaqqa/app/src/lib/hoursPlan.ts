/**
 * «فاضلّك كام ساعة؟» — the exact plans from the videos students arrive from, timed to the minute from
 * their own exam time:
 *   · ≤ 4 h  → «معاك ٣ ساعات» (ep6): blank paper, 3 repeated questions, last hour no studying, write the worries.
 *   · 5–12 h → «معاك ٨ ساعات» (ep2): upload, past papers, quiz, rest with the podcast, mistakes, sleep.
 *   · > 12 h → «معاك ٢٤ ساعة» (ep5): upload, past papers, the top only, a full mock, mistakes, sleep.
 * Pure: no React, no storage — tested in hoursPlan.test.ts.
 */
export type HoursTool = "paper" | "papers" | "food" | "worry" | "upload" | "quiz" | "podcast" | "mistakes" | "sleep" | "top" | "mock";

export interface HoursStep {
  /** Hours before the exam this step starts. */
  at: number;
  title: string;
  body: string;
  tool: HoursTool;
}

export interface HoursPlan {
  /** Which video this plan comes from. */
  video: "ep6" | "ep2" | "ep5";
  name: string;
  steps: HoursStep[];
  /** The one line the video ends on. */
  twist: string;
}

/** Quarter-hour steps read better than 7.33 h. */
const q = (h: number) => Math.round(h * 4) / 4;

export function planForHours(hoursLeft: number): HoursPlan {
  const p = rawPlan(hoursLeft);
  // Rounding can make two steps start at the same quarter hour: keep the first.
  const steps: HoursStep[] = [];
  for (const s of p.steps) if (!steps.length || s.at < steps[steps.length - 1].at) steps.push(s);
  return { ...p, steps };
}

function rawPlan(hoursLeft: number): HoursPlan {
  const H = Math.max(1, Math.min(72, hoursLeft));
  if (H <= 4) {
    const steps: HoursStep[] = [
      { at: q(H), tool: "paper", title: "اقفل الكتاب… وهات ورقة فاضية", body: "اكتب من دماغك عناوين كل محاضرة. اللي تقف عنده بس هو اللي تفتحه. ماتفتحش درس جديد." },
      { at: q(Math.max(H * 2 / 3, 1.25)), tool: "papers", title: "ممنوع تقرا. حِل.", body: "تلات أسئلة بس من النوع اللي اتكرر في امتحانات السنين اللي فاتت. توقّع يقولك أنهي اللي اتكرر من الامتحانات اللي بترفعها." },
      { at: 1, tool: "food", title: "آخر ساعة: سيب المذاكرة خالص", body: "كُل. اشرب مية. امشي خمس دقايق." },
      { at: 1 / 6, tool: "worry", title: "آخر ١٠ دقايق: نفس الورقة", body: "اكتب فيها كل حاجة قلقان منها، وبعدين ادخل اللجنة." },
    ];
    return { video: "ep6", name: "خطة الـ ٣ ساعات", steps, twist: "آخر ساعة مفيهاش مذاكرة خالص." };
  }
  if (H <= 12) {
    const u = H / 8;
    return {
      video: "ep2",
      name: "خطة الـ ٨ ساعات",
      twist: "الساعة الأخيرة: نام. مخك بيثبّت اللي ذاكرته وإنت نايم.",
      steps: [
        { at: q(H), tool: "upload", title: "ارفع محاضراتك", body: "توقّع يطلّعلك أهم النقط بالترتيب. اللي الدكتور كررها فوق." },
        { at: q(H - u), tool: "papers", title: "امتحانات السنين اللي فاتت", body: "توقّع بيحلّها ويوريك الأسئلة اللي بتتكرر كل سنة." },
        { at: q(H - 3 * u), tool: "quiz", title: "اختبر نفسك", body: "أسئلة من محاضرتك إنت. واللي تغلط فيه يشرحهولك تاني بطريقة أسهل." },
        { at: q(H - 4 * u), tool: "podcast", title: "استريح… واسمعها بودكاست", body: "المدرّس يشرحلك المحاضرة بالمصري بصوته وإنت بتاكل. وقّفه في أي لحظة واسأله." },
        { at: q(H - 5 * u), tool: "mistakes", title: "راجع اللي غلطت فيه بس", body: "مش المنهج كله." },
        { at: q(Math.max(1, H - 7 * u)), tool: "sleep", title: "نام", body: "أيوه… نام. والسهر للصبح بيدخّلك الامتحان مشوّش." },
      ],
    };
  }
  // Ch.26: more than ~a day and a night → the real number of days, with a real night of sleep every 24 h
  // (same clock hour as the last sleep) and a short look back at yesterday the morning after.
  if (H > 30) return daysPlan(H);
  // ep5: the first steps stretch with the time you have; the last three are fixed before the exam.
  const k = (H - 12) / 12;
  return {
    video: "ep5",
    name: "خطة الـ ٢٤ ساعة",
    twist: "قبل الامتحان بـ ٧ ساعات: نام. السهر للصبح بيدخّلك اللجنة مشوّش.",
    steps: [
      { at: q(H), tool: "upload", title: "ارفع محاضراتك", body: "توقّع يرتّبلك المنهج من الأهم للأقل. ماتبدأش من الصفحة الأولى." },
      { at: q(H - 2 * k), tool: "papers", title: "امتحانات السنين اللي فاتت", body: "الأسئلة اللي بتتكرر كل سنة تطلعلك فوق. دي اللي هتبدأ بيها." },
      { at: q(H - 6 * k), tool: "top", title: "ذاكر الأهم بس", body: "كل جزء تخلّصه، توقّع يسألك عليه على طول. واللي تغلط فيه يشرحهولك تاني بطريقة أسهل… أو اسمعه بودكاست." },
      { at: 12, tool: "mock", title: "اقفل الكتاب… وحل امتحان كامل", body: "من محاضراتك إنت. هنا أغلب الناس بتكمّل مذاكرة جديدة… إنت لأ." },
      { at: 8, tool: "mistakes", title: "راجع اللي غلطت فيه بس", body: "مش المنهج كله." },
      { at: 7, tool: "sleep", title: "نام", body: "مخك بيثبّت كل اللي ذاكرته وإنت نايم." },
    ],
  };
}

const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const arN = (n: number) => String(n).replace(/\d/g, (d) => AR_DIGITS[Number(d)]);

function daysPlan(H: number): HoursPlan {
  const days = Math.ceil(H / 24);
  const nights: HoursStep[] = [];
  const mornings: HoursStep[] = [];
  for (let n = 1; 7 + 24 * n < H - 1; n++) {
    nights.push({ at: 7 + 24 * n, tool: "sleep", title: "نام ٧ ساعات", body: "أيوه، في نص الخطة. النوم هو اللي بيثبّت اللي ذاكرته النهارده، والسهر بيمسحه." });
    mornings.push({ at: 24 * n, tool: "quiz", title: "صباح الخير: ارجع للي فات ١٥ دقيقة… وكمّل الأهم", body: "أسئلة سريعة على اللي ذاكرته امبارح، وبعدين كمّل الأجزاء اللي عليها درجات أكتر. خد ١٠ دقايق راحة كل ساعة." });
  }
  const main: HoursStep[] = [
    { at: q(H), tool: "upload", title: "ارفع محاضراتك", body: "توقّع يرتّبلك المنهج من الأهم للأقل. ماتبدأش من الصفحة الأولى." },
    { at: q(H - 1.5), tool: "papers", title: "امتحانات السنين اللي فاتت", body: "الأسئلة اللي بتتكرر كل سنة تطلعلك فوق. دي اللي هتبدأ بيها." },
    { at: q(H - 3), tool: "top", title: "ذاكر الأهم بس", body: "كل جزء تخلّصه، توقّع يسألك عليه على طول. لو الوقت مش هيكفّي المنهج كله، الأهم الأول… والباقي لو لحقت." },
    { at: 12, tool: "mock", title: "اقفل الكتاب… وحل امتحان كامل", body: "من محاضراتك إنت. هنا أغلب الناس بتكمّل مذاكرة جديدة… إنت لأ." },
    { at: 8, tool: "mistakes", title: "راجع اللي غلطت فيه بس", body: "مش المنهج كله." },
    { at: 7, tool: "sleep", title: "نام", body: "مخك بيثبّت كل اللي ذاكرته وإنت نايم." },
  ];
  // Nights first so a night wins a tie; the stable sort + planForHours' dedupe keep one step per start.
  const steps = [...nights, ...main, ...mornings].sort((a, b) => b.at - a.at);
  return {
    video: "ep5",
    name: days === 2 ? "خطة اليومين" : `خطة الـ ${arN(days)} أيام`,
    twist: "كل ليلة: نام ٧ ساعات. مذاكرة من غير نوم بتضيع.",
    steps,
  };
}

/** Index of the step happening now (-1 = before the first, i.e. the plan hasn't started). */
export function currentStep(plan: HoursPlan, hoursLeft: number): number {
  let cur = -1;
  plan.steps.forEach((s, i) => { if (hoursLeft <= s.at + 1e-9) cur = i; });
  return cur;
}

const pad = (n: number) => String(n).padStart(2, "0");
/** 7:05:09 — the big clock, like the videos. */
export function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 3600)}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/** «الساعة ٩:٤٠ م» / «بكرة ٧:١٥ ص» for when a step starts. */
export function stepTime(examAt: number, hoursBefore: number, now: number, ar = true): string {
  const d = new Date(examAt - hoursBefore * 3_600_000);
  const t = d.toLocaleTimeString(ar ? "ar-EG" : "en-GB", { hour: "numeric", minute: "2-digit" });
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(d) - day(new Date(now))) / 86_400_000);
  if (diff <= 0) return t;
  if (diff === 1) return ar ? `بكرة ${t}` : `tomorrow ${t}`;
  return ar ? `${d.toLocaleDateString("ar-EG", { weekday: "long" })} ${t}` : `${d.toLocaleDateString("en-GB", { weekday: "short" })} ${t}`;
}

export const EXAM_AT_KEY = "tawaqqa.examAt";
export function savedExamAt(now = Date.now()): number | null {
  try {
    const v = Number(localStorage.getItem(EXAM_AT_KEY));
    return Number.isFinite(v) && v > now ? v : null;
  } catch { return null; }
}
export function saveExamAt(at: number | null) {
  try { if (at) localStorage.setItem(EXAM_AT_KEY, String(at)); else localStorage.removeItem(EXAM_AT_KEY); } catch { /* private mode */ }
}

/**
 * «فاضلّك كام ساعة؟» picked on Home → the subject's own exam date, so «الخطوة الجاية» stops asking
 * «حدد ميعاد الامتحان» and the plan, counters and reminders all follow the same day.
 * Fills an EMPTY date, or replaces a date this same card filled before (a second pick: «أسبوع» → «يومين»).
 * A date the student typed on the subject always wins. Local calendar day; null = leave it as it is.
 */
export function examDateFromHours(current: string | undefined, at: number, autoFilled?: string | null): string | null {
  if (!Number.isFinite(at) || at <= 0) return null;
  if (current && current !== autoFilled) return null;
  const d = new Date(at);
  const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return iso === current ? null : iso;
}

/** Which exam date (per subject) the hours card filled — so a second pick may replace it, a typed one never. */
const AUTO_DATE_KEY = "tawaqqa.hoursDate";
export function hoursFilledDate(id: string): string | null {
  try { return (JSON.parse(localStorage.getItem(AUTO_DATE_KEY) ?? "{}") as Record<string, string>)[id] ?? null; } catch { return null; }
}
export function rememberHoursFilledDate(id: string, iso: string) {
  try {
    const all = JSON.parse(localStorage.getItem(AUTO_DATE_KEY) ?? "{}") as Record<string, string>;
    localStorage.setItem(AUTO_DATE_KEY, JSON.stringify({ ...all, [id]: iso }));
  } catch { /* private mode: a second pick then leaves the first date */ }
}
