import { useEffect, useMemo, useRef, useState } from "react";
import type { MockQuestion } from "../lib/types";
import { useT } from "../ui/context";

/**
 * «محاكي البابل شيت» — timed exam with a real answer sheet: the student reads questions,
 * shades circles, and gets a per-question time breakdown (where did the minutes go?).
 * ~85% of Thanaweya papers are MCQ on a bubble sheet (docs/experts/12-market-thanaweya.md).
 */
export function BubbleSheet({ questions, minutesPerQuestion = 1.5, revealAnswers, onExit }: { questions: MockQuestion[]; minutesPerQuestion?: number; revealAnswers: boolean; onExit: () => void }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const qs = useMemo(() => questions.filter((q) => q.correct_option !== null && q.options.length >= 2), [questions]);
  const totalSec = Math.max(60, Math.round(qs.length * minutesPerQuestion * 60));
  const letters = lang === "ar" ? ["أ", "ب", "ج", "د", "هـ", "و"] : ["A", "B", "C", "D", "E", "F"];
  const [answers, setAnswers] = useState<number[]>(() => qs.map(() => -1));
  const [current, setCurrent] = useState(0);
  const [spent, setSpent] = useState<number[]>(() => qs.map(() => 0));
  const [started] = useState(() => Date.now());
  const [now, setNow] = useState(Date.now());
  const [done, setDone] = useState(false);
  const lastTick = useRef(Date.now());

  useEffect(() => {
    if (done) return;
    const id = setInterval(() => {
      const t = Date.now();
      const dt = (t - lastTick.current) / 1000;
      lastTick.current = t;
      setSpent((s) => s.map((v, i) => (i === current ? v + dt : v)));
      setNow(t);
    }, 500);
    return () => clearInterval(id);
  }, [current, done]);

  const left = Math.max(0, totalSec - Math.floor((now - started) / 1000));
  useEffect(() => {
    if (left === 0 && !done) setDone(true);
  }, [left, done]);

  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  const answered = answers.filter((a) => a >= 0).length;

  if (done) {
    const score = qs.filter((q, i) => answers[i] === q.correct_option).length;
    const used = Math.round((now - started) / 1000);
    const slow = spent.map((sec, i) => ({ i, sec: Math.round(sec) })).sort((a, b) => b.sec - a.sec).slice(0, 3);
    const maxSec = Math.max(1, ...spent);
    return (
      <div className="stack">
        <section className="card stack" style={{ textAlign: "center" }}>
          <span className="score" dir="ltr" style={{ fontSize: 40 }}>{score}/{qs.length}</span>
          <span className="muted">{tr(`خلّصت في ${Math.floor(used / 60)} دقيقة و${used % 60} ثانية من ${Math.round(totalSec / 60)} دقيقة`, `Finished in ${Math.floor(used / 60)}m ${used % 60}s of ${Math.round(totalSec / 60)} min`)}</span>
          {answered < qs.length && <span className="small" style={{ color: "var(--bad)" }}>{tr(`سبت ${qs.length - answered} سؤال من غير إجابة — في البابل شيت الحقيقي ده درجات ضايعة.`, `${qs.length - answered} unanswered.`)}</span>}
        </section>
        <section className="card stack">
          <b>{tr("الوقت راح فين؟", "Where did the time go?")}</b>
          <div className="time-bars">
            {qs.map((q, i) => (
              <div key={i} className="time-bar" title={`${Math.round(spent[i])}s`}>
                <span className="tb-n">{i + 1}</span>
                <span className="tb-track"><i style={{ width: `${(spent[i] / maxSec) * 100}%`, background: answers[i] === q.correct_option ? "var(--ok)" : answers[i] < 0 ? "var(--t-unlikely)" : "var(--bad)" }} /></span>
                <span className="tb-s">{Math.round(spent[i])}{tr("ث", "s")}</span>
              </div>
            ))}
          </div>
          <span className="muted small">{tr(`أطول وقت: ${slow.map((x) => `س${x.i + 1} (${x.sec}ث)`).join("، ")}. الحل: علّم السؤال الصعب وارجعله في الآخر.`, `Slowest: ${slow.map((x) => `Q${x.i + 1} (${x.sec}s)`).join(", ")}.`)}</span>
        </section>
        {revealAnswers && (
          <section className="card stack">
            <b>{tr("الإجابات", "Answers")}</b>
            {qs.map((q, i) => (
              <div key={i} className="small">
                <b>{tr("س", "Q")}{i + 1}:</b> {letters[q.correct_option!]} — {q.options[q.correct_option!]} {answers[i] === q.correct_option ? "✅" : "❌"}
              </div>
            ))}
          </section>
        )}
        <button className="btn" onClick={onExit}>{tr("رجوع للامتحان التجريبي", "Back to mock exam")}</button>
      </div>
    );
  }

  const q = qs[current];
  if (!q) return <p className="muted">{tr("مفيش أسئلة اختيار من متعدد في الامتحان ده.", "No multiple-choice questions in this exam.")}</p>;
  return (
    <div className="bubble-sim">
      <div className="bs-bar">
        <span className={left < 60 ? "bs-timer warn" : "bs-timer"}>⏱ {mm}:{ss}</span>
        <span className="muted small">{tr(`جاوبت ${answered} من ${qs.length}`, `${answered}/${qs.length} answered`)}</span>
        <button className="btn primary" onClick={() => setDone(true)}>{tr("سلّم الورقة", "Hand in")}</button>
      </div>
      <article className="card q">
        <span className="num">{tr("س", "Q")}{current + 1}</span>
        <p style={{ whiteSpace: "pre-wrap" }}>{q.prompt}</p>
        {q.options.map((o, j) => (
          <div key={j} className="small"><b>{letters[j]})</b> {o}</div>
        ))}
        <div className="row between">
          <button className="btn" disabled={current === 0} onClick={() => setCurrent((c) => c - 1)}>{tr("السابق", "Prev")}</button>
          <button className="btn" disabled={current === qs.length - 1} onClick={() => setCurrent((c) => c + 1)}>{tr("التالي", "Next")}</button>
        </div>
      </article>
      <section className="card sheet-card" aria-label={tr("ورقة الإجابة", "Answer sheet")}>
        <b className="small">{tr("ورقة الإجابة (Bubble Sheet)", "Answer sheet")}</b>
        <div className="sheet-grid">
          {qs.map((qq, i) => (
            <div key={i} className={`sheet-row ${i === current ? "cur" : ""}`}>
              <button className="sheet-n" onClick={() => setCurrent(i)}>{i + 1}</button>
              {qq.options.map((_, j) => (
                <button
                  key={j}
                  className={`bubble ${answers[i] === j ? "filled" : ""}`}
                  aria-label={`${i + 1} ${letters[j]}`}
                  aria-pressed={answers[i] === j}
                  onClick={() => { setAnswers((a) => a.map((x, k) => (k === i ? j : x))); setCurrent(i); }}
                >
                  {letters[j]}
                </button>
              ))}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
