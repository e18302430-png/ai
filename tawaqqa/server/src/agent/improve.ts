/**
 * Ch.39 «🔁 حلقة التحسين الأسبوعية»: once a week the admin gets THREE things to fix, picked from the week's own
 * numbers (no AI, nothing invented): the problem that hit the most students, the feature where most students
 * stop, the top reason for leaving the subscribe page, and the most-voted open suggestion. Then next week's
 * message shows whether that number moved — measure → fix → measure.
 */
import type { Insights } from "./insights.js";

export interface WeekInput {
  problems: Insights["problems"];
  features: NonNullable<Insights["features"]>;
  exits: NonNullable<Insights["exits"]>;
  suggestions: { title: string; votes: number; status: string }[];
}
export interface Pick { kind: "problem" | "feature" | "exit" | "suggestion"; text: string; metric: string }

const FEATURE: Record<string, string> = { session: "جلسة ١٠ دقايق", qbank: "بنك الأسئلة", tutor: "اسأل توقّع", cards: "الكروت", studio: "استوديو المحاضرة", scan: "صوّرها وخلاص", nextstep: "خطوتك الجاية", mock: "الامتحان التجريبي" };
const MIN_OPEN = 5; // fewer students than this is noise, not a pattern

/** Pure: the (up to) three most useful things to fix this week, biggest impact first. */
export function weeklyPicks(w: WeekInput): Pick[] {
  const out: Pick[] = [];
  const bad = w.problems.filter((p) => p.tone !== "info" && !p.fixed && p.state !== "solved").sort((a, b) => b.students - a.students || b.count - a.count)[0];
  if (bad && bad.students > 0) out.push({ kind: "problem", text: `${bad.ar} — ${bad.fix}`, metric: `${bad.students} طالب · ${bad.count} مرة` });
  // The biggest drop inside one feature: opened → started, or started → finished.
  const drops = w.features.filter((f) => f.open >= MIN_OPEN).flatMap((f) => [
    { f, stage: "start" as const, lost: f.open - f.start, rate: f.start / f.open },
    ...(f.id === "nextstep" ? [] : [{ f, stage: "done" as const, lost: f.start - f.done, rate: f.start ? f.done / f.start : 1 }]),
  ]).filter((d) => d.lost > 0).sort((a, b) => a.rate - b.rate || b.lost - a.lost);
  const d = drops[0];
  if (d && d.rate < 0.6) {
    const name = FEATURE[d.f.id] ?? d.f.id;
    out.push({ kind: "feature", text: d.stage === "start" ? `«${name}»: طلاب بيفتحوها ومابيبدأوش — أول شاشة فيها محيّرة؛ خلّي أول زرار أوضح.` : `«${name}»: طلاب بيبدأوها ومابيكمّلوش — قصّرها أو شوف بتقع فين.`, metric: d.stage === "start" ? `${d.f.start} من ${d.f.open} بدأوا (${Math.round(d.rate * 100)}%)` : `${d.f.done} من ${d.f.start} كمّلوا (${Math.round(d.rate * 100)}%)` });
  }
  const exit = [...w.exits].sort((a, b) => b.n - a.n)[0];
  if (exit && exit.n >= 2 && out.length < 3) out.push({ kind: "exit", text: `أكتر سبب للخروج من صفحة الاشتراك: ${exit.ar}`, metric: `${exit.n} طالب` });
  const sug = w.suggestions.filter((s) => s.status === "new" || s.status === "reviewing").sort((a, b) => b.votes - a.votes)[0];
  if (sug && sug.votes >= 3 && out.length < 3) out.push({ kind: "suggestion", text: `أكتر اقتراح عليه أصوات ولسه مارديناش: «${sug.title}»`, metric: `${sug.votes} صوت` });
  return out.slice(0, 3);
}

export function weeklyText(picks: Pick[], appUrl = ""): string {
  if (!picks.length) return "🔁 حلقة التحسين الأسبوعية\n\nمفيش حاجة كبيرة تتصلح الأسبوع ده من الأرقام 👏 (مفيش مشكلة متكررة، ولا ميزة بيقع فيها أغلب الطلاب).";
  return [
    "🔁 حلقة التحسين الأسبوعية — ٣ حاجات بس، من أرقام آخر ٧ أيام:",
    "",
    ...picks.map((p, i) => `${i + 1}) ${p.text}\n   📊 ${p.metric}`),
    "",
    "الأسبوع الجاي هنبص على نفس الأرقام: لو نزلت يبقى التصليح نفع.",
    appUrl ? `${appUrl.replace(/\/$/, "")}/admin` : "",
  ].filter((x, i, a) => x !== "" || a[i - 1] !== "").join("\n").trim();
}
