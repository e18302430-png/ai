import { useEffect, useMemo, useRef, useState } from "react";
import { arNum, currentStop, roadForDays, stopDate, type RoadStop } from "../lib/dayPlan";
import type { HoursTool } from "../lib/hoursPlan";
import { trackVisit } from "../lib/track";
import "./exam-road.css";

const DO: Partial<Record<HoursTool, string>> = {
  upload: "📤 ارفع ملفاتي",
  papers: "📄 الأسئلة اللي بتتكرر",
  top: "📘 ذاكر واختبرني",
  quiz: "🔁 اسألني على اللي فات",
  mock: "⏱️ امتحان كامل",
  mistakes: "🎯 غلطاتي بس",
  sleep: "🌙 خطة الليلة",
};

/** Map geometry (SVG units; the map scales to the width, keeping its shape). */
const START_KEY = "tawaqqa.roadStart";
function roadStart(examAt: number, now: number): number {
  try {
    const [e, st] = (localStorage.getItem(START_KEY) || "").split(":").map(Number);
    if (e === examAt && st > 0 && st <= now) return st;
    localStorage.setItem(START_KEY, `${examAt}:${now}`);
  } catch { /* private mode: the road starts today */ }
  return now;
}

const W = 360;
const ROW = 96;
const TOP = 74;
const xOf = (i: number) => (i % 2 === 0 ? 268 : 92);
const yOf = (i: number) => TOP + i * ROW;

function roadPath(n: number): string {
  let d = `M ${xOf(0)} ${yOf(0)}`;
  for (let i = 1; i <= n; i++) {
    const x0 = xOf(i - 1), y0 = yOf(i - 1), x1 = i === n ? W / 2 : xOf(i), y1 = yOf(i);
    d += ` C ${x0} ${y0 + ROW * 0.62}, ${x1} ${y1 - ROW * 0.62}, ${x1} ${y1}`;
  }
  return d;
}

/**
 * «🗺️ طريقك للامتحان»: the student's days drawn as a road on a notebook page. The road draws itself,
 * the stops pop in one by one, «إنت هنا» bobs on today's stop, and tapping a stop turns the page to it.
 */
/** «٧ أيام» / «١٤ يوم»: Arabic counts 3–10 take the plural. */
const dayWord = (n: number) => (n >= 3 && n <= 10 ? "أيام" : "يوم");

export function ExamRoad({ where, examAt, now, subject, onDo, onReset }: {
  where: "landing" | "home";
  examAt: number;
  now: number;
  subject?: string;
  onDo: (tool: HoursTool) => void;
  onReset: () => void;
}) {
  const daysLeft = (examAt - now) / 86_400_000;
  // The road is drawn once, from the day the student first saw it, so «إنت هنا» moves along it day by day.
  const [start] = useState(() => roadStart(examAt, now));
  const road = useMemo(() => roadForDays((examAt - start) / 86_400_000), [examAt, start]);
  const cur = currentStop(road, daysLeft);
  const here = Math.max(0, cur);
  const [sel, setSel] = useState(here);
  const pageRef = useRef<HTMLDivElement>(null);
  useEffect(() => { trackVisit(`road_${where}_shown`); }, [where]);

  const n = road.stops.length;
  const H = yOf(n) + 46;
  const d = roadPath(n);
  const progress = n ? here / n : 0;
  const s: RoadStop = road.stops[sel];
  const state = (i: number) => (i < cur ? "done" : i === here ? "now" : "next");
  const pick = (i: number) => {
    setSel(i);
    trackVisit(`road_${where}_stop`);
    pageRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  const whole = Math.floor(daysLeft);
  const hrs = Math.floor((daysLeft - whole) * 24);

  return (
    <section className={`er ${where}`} id="hours" aria-label={road.name}>
      <header className="er-head">
        <div>
          <span className="er-kicker">🗺️ {road.name}{subject ? ` · ${subject}` : ""}</span>
          <b className="er-title">{daysLeft >= 2 ? <>فاضل <em>{arNum(Math.round(daysLeft))}</em> {dayWord(Math.round(daysLeft))}</> : <>فاضل <em>{arNum(whole)}</em> يوم{hrs ? ` و${arNum(hrs)} ساعة` : ""}</>}</b>
        </div>
        <span className="er-flag" aria-hidden>🏁</span>
      </header>

      {/* The open page: the stop you tapped (today's by default). Turns like a page on every change. */}
      <div ref={pageRef} className={`er-page ${state(sel)}`} key={sel} aria-live="polite">
        <span className="er-page-tab">{s.label} · {stopDate(examAt, s.at)}</span>
        <b>{s.icon} {s.title}</b>
        <p>{s.body}</p>
        {DO[s.tool] && (sel === here || where === "home") && (
          <button type="button" className="btn primary er-do" onClick={() => { trackVisit(`road_${where}_do_${s.tool}`); onDo(s.tool); }}>{DO[s.tool]}</button>
        )}
        {sel !== here && <button type="button" className="er-back" onClick={() => setSel(here)}>↩ ارجع للنهارده</button>}
      </div>

      <div className="er-map" style={{ aspectRatio: `${W} / ${H}` }}>
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden>
          <path className="er-road-shadow" d={d} />
          <path className="er-road" d={d} pathLength={1} />
          <path className="er-road-done" d={d} pathLength={1} style={{ strokeDasharray: `${progress} 1` }} />
          <path className="er-road-line" d={d} />
        </svg>
        {road.stops.map((st, i) => (
          <button
            key={i}
            type="button"
            className={`er-stop ${state(i)} ${st.review ? "review" : ""} ${i === sel ? "sel" : ""} ${i % 2 === 0 ? "r" : "l"}`}
            style={{ left: `${(xOf(i) / W) * 100}%`, top: `${(yOf(i) / H) * 100}%`, ["--i" as string]: i }}
            onClick={() => pick(i)}
            aria-label={`${st.label}: ${st.title}`}
          >
            <span className="er-dot">{i < cur ? "✓" : st.icon}</span>
            <span className="er-cap"><small>{st.label}</small>{st.title}</span>
            {i === here && <span className="er-you" aria-hidden>🧑‍🎓<i>إنت هنا</i></span>}
          </button>
        ))}
        <span className="er-end" style={{ left: "50%", top: `${(yOf(n) / H) * 100}%` }}>🏁 <b>الامتحان</b></span>
      </div>

      <p className="er-twist">💡 {road.twist}</p>
      <p className="er-twist">😴 {road.rest}</p>
      {where === "landing" && (
        <button type="button" className="btn er-main" onClick={() => { trackVisit("road_landing_start"); onDo("upload"); }}>
          ارسم الطريق ده على ملفاتي إنت — ببلاش
        </button>
      )}
      <div className="er-foot">
        <span>آخر ٣ أيام الخريطة بتتحول لخطة الساعات بالدقيقة ⏳</span>
        <button type="button" className="er-link" onClick={onReset}>غيّر الميعاد</button>
      </div>
    </section>
  );
}
