/**
 * «💰 بنك الدرجات» — the student never sees "topics" or "tools", only MARKS:
 *   - where they stand today (expected mark out of 100, honest, from route.ts),
 *   - how many marks are still on the table,
 *   - which lesson buys the most marks per minute (the doctor's «مهم» counts extra),
 *   - and the five stations from upload to exam day, with the one thing to do now.
 * Pure: no AI, instant, unit-tested.
 */
import { arCount } from "./arCount";
import { doctorOn } from "./doctorSaid";
import { goalOf } from "./goal";
import { daysUntil, minutesFor } from "./plan";
import { expectedScore, KNOW, weightOf, type Mastery } from "./route";
import type { AnalysisResult, RankedTopic, SavedAnalysis } from "./types";

export interface MarkLesson {
  topic: RankedTopic;
  from: Mastery;
  /** Marks (out of 100) this lesson adds when mastered. */
  marks: number;
  minutes: number;
  doctor: boolean;
}

export interface MarksBank {
  /** Expected mark today, 0..100. */
  now: number;
  /** The honest ceiling (every lesson strong) — never 100. */
  ceiling: number;
  goal: number | null;
  /** Marks still on the table (ceiling − now). */
  available: number;
  /** Lessons, best marks-per-minute first. */
  lessons: MarkLesson[];
  /** How many of the best lessons it takes to reach the goal (or the ceiling). */
  toGoal: { count: number; minutes: number; reachable: boolean };
  days: number | null;
}

export function marksBank(a: SavedAnalysis): MarksBank {
  const topics = a.result.topics;
  const W = topics.reduce((s, t) => s + weightOf(t), 0);
  const now = Math.round(expectedScore(topics, a.mastery) * 100);
  const ceiling = Math.round(KNOW[2] * 100);
  const goal = goalOf(a);
  const lessons: MarkLesson[] = W <= 0 ? [] : topics
    .filter((t) => (a.mastery[t.id] ?? 0) < 2)
    .map((t) => {
      const from = (a.mastery[t.id] ?? 0) as Mastery;
      const doctor = !!doctorOn(a, t.id);
      const exact = (weightOf(t) * (KNOW[2] - KNOW[from])) / W * 100;
      return { topic: t, from, marks: Math.max(1, Math.round(exact)), minutes: minutesFor(t, from, "learn"), doctor, exact };
    })
    // Marks per minute; what the doctor stressed jumps the queue a little.
    .sort((x, y) => (y.exact / y.minutes) * (y.doctor ? 1.35 : 1) - (x.exact / x.minutes) * (x.doctor ? 1.35 : 1))
    .map(({ exact: _e, ...l }) => l);
  const target = goal ?? ceiling;
  let acc = expectedScore(topics, a.mastery) * 100;
  let count = 0;
  let minutes = 0;
  for (const l of lessons) {
    if (acc >= target) break;
    acc += (weightOf(l.topic) * (KNOW[2] - KNOW[l.from])) / W * 100;
    count++;
    minutes += l.minutes;
  }
  return {
    now, ceiling, goal,
    available: Math.max(0, ceiling - now),
    lessons,
    toGoal: { count, minutes, reachable: acc >= target - 0.5 },
    days: a.examDate ? daysUntil(a.examDate) : null,
  };
}

export type StationId = "upload" | "map" | "learn" | "test" | "ready";
export interface PathStation {
  id: StationId;
  icon: string;
  title: string;
  line: string;
  state: "done" | "now" | "next";
}

/** The five stations from the first upload to exam day — the whole journey in one glance. */
export function examPath(a: SavedAnalysis, lang: "ar" | "en"): { stations: PathStation[]; current: number } {
  const ar = lang === "ar";
  const tr = (x: string, y: string) => (ar ? x : y);
  const bank = marksBank(a);
  const files = a.result.detectedFiles?.length ?? 0;
  const rated = Object.keys(a.mastery).length > 0;
  const hot = a.result.topics.filter((t) => t.probability >= 0.6);
  const hotStrong = hot.filter((t) => a.mastery[t.id] === 2).length;
  const target = bank.goal ?? 75;
  const learned = bank.now >= target || (hot.length > 0 && hotStrong === hot.length);
  const tested = !!a.done["mock"] || !!a.extras?.qbank?.length || !!a.extras?.grades?.length;
  const ready = learned && tested;
  const raw: Omit<PathStation, "state">[] = [
    { id: "upload", icon: "📤", title: tr("ارفع موادك", "Upload your material"), line: files ? tr(`${files} ملف اتقرا واتفهم`, `${files} files read`) : tr("اتقرت واتفهمت", "Read and understood") },
    { id: "map", icon: "🔮", title: tr("اعرف الأكتر احتمالًا", "See what will come up"), line: rated ? tr("عارف كل درس ونسبته ✓", "You know every lesson's chance ✓") : tr(`${hot.length || a.result.topics.length} درس مهم — قيّم نفسك فيهم`, "Rate yourself on each lesson") },
    { id: "learn", icon: "🧑‍🏫", title: tr("ذاكر الدروس الغالية", "Study the high-value lessons"), line: hot.length ? tr(`${hotStrong} من ${hot.length} درس مهم بقيت قوي فيهم`, `${hotStrong} of ${hot.length} key lessons strong`) : tr("درس درس مع المدرّس", "Lesson by lesson with the tutor") },
    { id: "test", icon: "📝", title: tr("اختبر نفسك", "Test yourself"), line: tested ? tr("اتدربت على أسئلة شبه الامتحان ✓", "Practised exam-style ✓") : tr("امتحان تجريبي بأسلوب الدكتور", "A mock in the examiner's style") },
    { id: "ready", icon: "🏁", title: tr("جاهز ليوم الامتحان", "Ready for exam day"), line: bank.days !== null && bank.days >= 0 ? tr(`فاضل ${arCount(bank.days, "day")} — ورقة ليلة الامتحان مستنياك`, `${bank.days} days left — the night-before sheet is waiting`) : tr("ورقة ليلة الامتحان", "The night-before sheet") },
  ];
  const done = [true, rated, learned, tested, ready];
  const current = done.findIndex((d) => !d);
  const cur = current === -1 ? raw.length - 1 : current;
  return { stations: raw.map((s, i) => ({ ...s, state: done[i] && i !== cur ? "done" : i === cur ? "now" : "next" })), current: cur };
}

export interface Backtest {
  /** Share (0..100) of a paper's marks our top lessons would have covered had that paper been hidden. */
  pct: number;
  /** How many top lessons the test assumed you study. */
  k: number;
  papers: { label: string; pct: number }[];
}

/**
 * «🎯 دقة التوقع» — measured, not promised: for each past paper, hide it, rank the lessons from the other
 * papers + material, and check how many of its marks fell in the top lessons. Needs ≥ 2 papers.
 */
export function backtest(r: AnalysisResult): Backtest | null {
  const papers = (r.examPapers ?? []).filter((p) => p.questions.length && p.withoutPaper.length);
  if (!papers.length || r.topics.length < 3) return null;
  const k = Math.max(3, Math.ceil(r.topics.length * 0.4));
  const out = papers.map((p) => {
    const top = new Set(p.withoutPaper.filter((x) => x.rank <= k).map((x) => x.id));
    let all = 0, hit = 0;
    for (const q of p.questions) {
      if (!q.topic_ids.length) continue;
      const w = q.marks && q.marks > 0 ? q.marks : 1;
      all += w;
      if (q.topic_ids.some((id) => top.has(id))) hit += w;
    }
    return { label: p.label, pct: all ? Math.round((hit / all) * 100) : -1 };
  }).filter((x) => x.pct >= 0);
  if (!out.length) return null;
  return { pct: Math.round(out.reduce((s, x) => s + x.pct, 0) / out.length), k, papers: out };
}

/**
 * «ليه +N درجة؟» — the honest reasons behind a lesson's marks, in the student's words:
 * which past papers asked it, its share of those papers' marks, the teacher's emphasis, and what's left to gain.
 */
export function whyMarks(r: AnalysisResult, l: MarkLesson, ar: boolean): string[] {
  const t = l.topic;
  const tr = (x: string, y: string) => (ar ? x : y);
  const out: string[] = [];
  const papers = r.examPapers ?? [];
  if (papers.length) {
    const hit = papers.filter((p) => p.questions.some((q) => q.topic_ids.includes(t.id)));
    if (hit.length) {
      const marks = hit.flatMap((p) => p.questions.filter((q) => q.topic_ids.includes(t.id) && q.marks != null).map((q) => q.marks as number));
      const avg = marks.length ? Math.round(marks.reduce((a, b) => a + b, 0) / hit.length) : 0;
      out.push(tr(`📝 جه في ${hit.length} من ${papers.length} امتحانات قديمة رفعتها: ${hit.map((p) => p.label).join("، ")}`, `📝 Asked in ${hit.length} of your ${papers.length} past papers: ${hit.map((p) => p.label).join(", ")}`));
      if (avg > 0) out.push(tr(`💯 كان عليه حوالي ${avg} درجة في الامتحان الواحد`, `💯 About ${avg} marks per paper`));
    } else {
      out.push(tr(`📝 ماجاش في الـ ${papers.length} امتحانات اللي رفعتها، فقيمته من تركيز المحاضرات`, `📝 Not in your ${papers.length} past papers — its value comes from the lectures' emphasis`));
    }
  } else if (t.times_asked > 0 && t.exams_seen > 0) {
    out.push(tr(`📝 جه في ${t.times_asked} من ${t.exams_seen} امتحانات${t.last_asked ? `، آخر مرة ${t.last_asked}` : ""}`, `📝 Asked in ${t.times_asked} of ${t.exams_seen} exams${t.last_asked ? `, last in ${t.last_asked}` : ""}`));
  } else {
    out.push(tr("📝 مفيش امتحانات قديمة مرفوعة للمادة دي، فالترتيب من المحاضرات بس. ارفع امتحانات قديمة والتوقع يبقى أدق.", "📝 No past papers uploaded, so this ranking comes from the lectures only. Upload past papers for a sharper prediction."));
  }
  if (l.doctor || t.signals.emphasis >= 0.6) out.push(tr(`⭐ الدكتور ركّز عليه${t.emphasis_evidence[0] ? `: «${t.emphasis_evidence[0]}»` : ""}`, `⭐ The teacher stressed it${t.emphasis_evidence[0] ? `: "${t.emphasis_evidence[0]}"` : ""}`));
  if (t.signals.coverage >= 0.1) out.push(tr(`📚 واخد حوالي ${Math.round(t.signals.coverage * 100)}% من المحاضرات`, `📚 About ${Math.round(t.signals.coverage * 100)}% of the lectures`));
  out.push(l.from === 0
    ? tr(`📈 لسه ماذاكرتهوش، فلما تذاكره كويس درجتك المتوقعة تزيد +${l.marks} من 100`, `📈 Not studied yet — mastering it adds +${l.marks}/100 to your expected mark`)
    : tr(`📈 إنت ماشي فيه نص نص، فلما تقفله درجتك المتوقعة تزيد +${l.marks} من 100`, `📈 You're halfway — finishing it adds +${l.marks}/100`));
  return out;
}

/** «📄 من محاضرة 3» — where to find the lesson in the student's own material. */
export function whereFrom(t: RankedTopic): string {
  const c = (t.chapter ?? "").trim();
  return c.length > 70 ? `${c.slice(0, 67)}…` : c;
}
