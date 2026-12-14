import { useEffect, useMemo, useState } from "react";
import { clock, currentStep, planForHours, planStart, saveExamAt, savedExamAt, stepTime, type HoursTool } from "../lib/hoursPlan";
import { trackVisit } from "../lib/track";
import { addExam } from "../lib/schedule";
import { ExamRoad } from "./ExamRoad";
import "./hours-plan.css";

const CHIPS = [3, 8, 24, 48, 168, 336];
const CHIP_LABEL: Record<number, string> = { 24: "24 ساعة", 48: "يومين", 168: "أسبوع", 336: "أسبوعين" };
/** Further than 3 days: the hour plan becomes a road map of days (up to 60 days). */
const ROAD_MAX_H = 60 * 24;
const DO: Partial<Record<HoursTool, string>> = {
  upload: "📤 ارفع محاضراتك",
  papers: "📄 الأسئلة اللي بتتكرر",
  quiz: "✅ اختبرني",
  top: "✅ ذاكر واختبرني",
  mock: "⏱️ امتحان كامل",
  podcast: "🎙️ شغّل البودكاست",
  mistakes: "🔁 راجع غلطاتي",
};

/**
 * «⏳ فاضلّك كام ساعة؟» — what the videos promise («ادخل على توقّع واكتبله: فاضلّي كام ساعة؟»):
 * pick the hours (or the exact time), and the same plan from the video appears, timed to the minute,
 * with a live countdown and the step you're on now. Arabic only (the videos are).
 */
export function HoursPlan({ where, examAt: given, subject, onDo, onPicked }: {
  where: "landing" | "home";
  /** The nearest exam the app already knows (Home). The student's own pick wins. */
  examAt?: number | null;
  subject?: string;
  onDo: (tool: HoursTool) => void;
  /** The exam time the student just picked (Home: it becomes the subject's exam date if it has none). */
  onPicked?: (at: number) => void;
}) {
  const [picked, setPicked] = useState<number | null>(() => savedExamAt());
  const [reset, setReset] = useState(false);
  const at = picked ?? (reset ? null : given ?? null);
  const [now, setNow] = useState(Date.now());
  // Ch.26: the plan is built once per exam (from when it was first shown), so steps and nights don't move each second.
  const start = useMemo(() => (at ? planStart(at, Date.now()) : 0), [at]);
  useEffect(() => {
    if (!at) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [at]);
  const [exact, setExact] = useState(false);
  /** «أبسط»: the step now + the next 2; the whole plan is one tap away. */
  const [all, setAll] = useState(false);
  const [day, setDay] = useState(1);
  const [time, setTime] = useState("09:00");

  const pick = (ms: number, how: string) => {
    saveExamAt(ms);
    setPicked(ms);
    setNow(Date.now());
    setExact(false);
    trackVisit(`hours_${where}_${how}`);
    onPicked?.(ms);
    // Signed in: the exam goes on the schedule too, so the night-before/exam-morning reminders reach them.
    if (where === "home") void addExam({ subject: subject || "امتحان", exam_at: new Date(ms).toISOString(), place: null }).catch(() => {});
  };
  const pickExact = () => {
    const [h, m] = time.split(":").map(Number);
    const d = new Date();
    d.setDate(d.getDate() + day);
    d.setHours(h || 0, m || 0, 0, 0);
    if (d.getTime() <= Date.now() + 10 * 60_000) d.setDate(d.getDate() + 1); // the hour already passed today → tomorrow
    pick(d.getTime(), "exact");
  };

  const left = at ? at - now : 0;
  const hours = left / 3_600_000;
  if (!at || left <= 0 || hours > ROAD_MAX_H) {
    // Home with nothing close: one quiet question. Landing: the question is the hero of the section.
    return (
      <section className={`hp hp-ask ${where}`} id="hours" aria-label="فاضلّك كام ساعة على الامتحان؟">
        <b className="hp-q">⏳ فاضلّك كام ساعة على الامتحان؟</b>
        <small>{where === "landing" ? "ساعات؟ خطة الفيديوهات بالدقيقة. أيام أو أسبوع؟ خريطة طريق لحد الامتحان." : "اختار، وتوقّع يعملك الخطة بالدقيقة لحد اللجنة."}</small>
        <div className="hp-chips">
          {CHIPS.map((h) => (
            <button key={h} type="button" onClick={() => pick(Date.now() + h * 3_600_000, `${h}h`)}>{CHIP_LABEL[h] ?? `${h} ساعات`}</button>
          ))}
          <button type="button" className="hp-exact-btn" onClick={() => setExact((x) => !x)}>🕘 بالظبط</button>
        </div>
        {exact && (
          <div className="hp-exact">
            <select value={day} onChange={(e) => setDay(Number(e.target.value))} aria-label="يوم الامتحان">
              <option value={0}>النهارده</option>
              <option value={1}>بكرة</option>
              <option value={2}>بعد بكرة</option>
              {Array.from({ length: 28 }, (_, i) => i + 3).map((d) => <option key={d} value={d}>بعد {d} يوم</option>)}
            </select>
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="ساعة الامتحان" />
            <button type="button" className="btn primary" onClick={pickExact}>اعملّي الخطة</button>
          </div>
        )}
      </section>
    );
  }

  if (hours > 72) {
    return <ExamRoad where={where} examAt={at} now={now} subject={subject} onDo={onDo} onReset={() => { saveExamAt(null); setPicked(null); setReset(true); }} />;
  }

  const plan = planForHours(Math.max(hours, (at - start) / 3_600_000), at);
  const cur = currentStep(plan, hours);
  const text = [
    `⏳ ${plan.name} — من توقّع${subject ? ` (${subject})` : ""}`,
    ...plan.steps.map((s) => `• ${stepTime(at, s.at, now)}: ${s.title}`),
    `🔖 ${plan.twist}`,
    "https://tawaqqa.gaddedhaeg.com",
  ].join("\n");
  const save = async () => {
    trackVisit(`hours_${where}_save`);
    try {
      if (navigator.share) await navigator.share({ text });
      else await navigator.clipboard.writeText(text);
    } catch { /* closed the sheet */ }
  };

  return (
    <section className={`hp ${where}`} id="hours" aria-label={plan.name}>
      <div className="hp-head">
        <div>
          <span className="hp-kicker">{plan.name}{subject ? ` · ${subject}` : ""}</span>
          <b className="hp-left">فاضل</b>
        </div>
        <span className="hp-clock" dir="ltr" aria-live="off">{clock(left)}</span>
      </div>
      <ol className="hp-steps">
        {plan.steps.map((s, i) => {
          const state = i < cur ? "done" : i === cur ? "now" : "next";
          const from = Math.max(0, cur);
          if (!all && (i < from || i > from + 2)) return null;
          const cta = DO[s.tool];
          const show = cta && (where === "landing" ? i === Math.max(0, cur) : state !== "done");
          return (
            <li key={i} className={`hp-step ${state}`}>
              <span className="hp-time">{state === "now" ? "دلوقتي" : stepTime(at, s.at, now)}</span>
              <div>
                <b>{s.title}</b>
                <p>{s.body}</p>
                {show && <button type="button" className={`btn ${state === "now" ? "primary" : ""} hp-do`} onClick={() => { trackVisit(`hours_${where}_do_${s.tool}`); onDo(s.tool); }}>{cta}</button>}
              </div>
            </li>
          );
        })}
      </ol>
      {!all && plan.steps.length > Math.max(0, cur) + 3 && (
        <button type="button" className="link-btn hp-all" onClick={() => setAll(true)}>
          📋 شوف الخطة كلها ({plan.steps.length} خطوات)
        </button>
      )}
      <p className="hp-twist">💡 {plan.twist}</p>
      {where === "landing" && (
        <button type="button" className="btn hp-main" onClick={() => { trackVisit("hours_landing_start"); onDo("upload"); }}>
          اعمل الخطة دي على ملفاتي إنت — ببلاش
        </button>
      )}
      <div className="hp-foot">
        <button type="button" className="link-btn" onClick={save}>🔖 احفظ الخطة</button>
        <button type="button" className="link-btn" onClick={() => { saveExamAt(null); setPicked(null); setReset(true); }}>غيّر الميعاد</button>
      </div>
    </section>
  );
}
