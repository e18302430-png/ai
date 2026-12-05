import { useState } from "react";
import type { SavedAnalysis } from "../lib/types";
import { dayKey, lastWeek, markStudyDay, streakOf, studyDays } from "../lib/streak";
import { useT } from "./context";
import "./daily.css";

interface Picked { date: string; qKey: string; choice: number | null }

/**
 * Home: «🔥 سلسلة المذاكرة» (7-day strip) + «سؤال اليوم» — one MCQ a day from the focus subject's
 * mock exam, same question all day, instant feedback with the model answer. Answering counts as
 * today's study.
 */
export function DailyBoost({ item, onOpen }: { item: SavedAnalysis; onOpen: () => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const tr = (a: string, e: string) => (ar ? a : e);
  const [now] = useState(() => new Date());
  const today = dayKey(now);
  const [days, setDays] = useState(studyDays);
  const pool = item.result.mock_exam.questions.filter((q) => q.correct_option !== null && q.options.length >= 2);
  const q = pool.length ? pool[Math.floor(now.getTime() / 864e5) % pool.length] : null;
  const qKey = `${item.result.id}:${q?.n ?? 0}`;
  const store = `tawaqqa.qod.v1:${item.result.id}`;
  const [picked, setPicked] = useState<Picked | null>(() => {
    try {
      const v = JSON.parse(localStorage.getItem(store) ?? "null") as Picked | null;
      return v && v.date === today && v.qKey === qKey ? v : null;
    } catch {
      return null;
    }
  });
  const streak = streakOf(days, now);
  const week = lastWeek(days, now);
  const names = ar ? ["ح", "ن", "ث", "ر", "خ", "ج", "س"] : ["S", "M", "T", "W", "T", "F", "S"];

  function answer(choice: number) {
    if (picked) return;
    const v = { date: today, qKey, choice };
    setPicked(v);
    try { localStorage.setItem(store, JSON.stringify(v)); } catch { /* private mode */ }
    markStudyDay(now);
    setDays(studyDays());
  }
  const right = picked && q ? picked.choice === q.correct_option : false;

  return (
    <section className="dy" aria-label={tr("سؤال اليوم وسلسلة المذاكرة", "Daily question and streak")}>
      <div className="dy-streak">
        <div className="dy-flame">
          <span aria-hidden>{streak.count ? "🔥" : "🌱"}</span>
          <b>{streak.count}</b>
          <small>{streak.count ? tr(streak.count === 1 ? "يوم ورا بعض" : "أيام ورا بعض", "day streak") : tr("ابدأ سلسلتك", "start a streak")}</small>
        </div>
        <ol className="dy-week" aria-label={tr("آخر 7 أيام", "Last 7 days")}>
          {week.map(([d, on]) => (
            <li key={d} data-on={on || undefined} data-today={d === today || undefined}>
              <i aria-hidden>{on ? "✓" : ""}</i><small>{names[new Date(d + "T12:00").getDay()]}</small>
            </li>
          ))}
        </ol>
        <p>{streak.today ? tr("عاش! ذاكرت النهارده — كمّل بكرة عشان السلسلة ما تتقطعش.", "Nice — today counts. Come back tomorrow!") : streak.count ? tr("ذاكر أي حاجة النهارده (ولو سؤال واحد) عشان السلسلة ما تتقطعش 💪", "Study anything today — even one question — to keep it going 💪") : tr("حل سؤال اليوم تحت وابدأ أول يوم 👇", "Answer today's question below to start 👇")}</p>
      </div>

      {q && (
        <div className="dy-q">
          <div className="dy-q-head"><span aria-hidden>❓</span><b>{tr("سؤال اليوم", "Question of the day")}</b><small>{item.result.meta.subject}</small></div>
          <p className="dy-prompt" dir="auto">{q.prompt}</p>
          <div className="dy-opts" role="radiogroup">
            {q.options.map((o, n) => {
              const state = !picked ? "" : n === q.correct_option ? "right" : n === picked.choice ? "wrong" : "dim";
              return (
                <button key={n} type="button" role="radio" aria-checked={picked?.choice === n} className={state} disabled={!!picked} onClick={() => answer(n)} dir="auto">
                  <em>{ar ? "أبجد"[n] ?? n + 1 : "ABCD"[n] ?? n + 1}</em>{o}
                </button>
              );
            })}
          </div>
          {picked && (
            <div className={right ? "dy-fb ok" : "dy-fb no"} role="status">
              <b>{right ? tr("🎉 صح! برافو عليك", "🎉 Correct!") : tr("❌ قريبة — الإجابة الصح متعلّمة بالأخضر", "❌ Not quite — the right one is in green")}</b>
              {q.model_answer && <p dir="auto">{q.model_answer}</p>}
              <button type="button" className="link-btn" onClick={onOpen}>{tr("ذاكر الموضوع ده ←", "Study this topic →")}</button>
            </div>
          )}
          {!picked && <small className="dy-hint">{tr("سؤال واحد بس — بيتغيّر كل يوم", "One question — a new one every day")}</small>}
        </div>
      )}
    </section>
  );
}
