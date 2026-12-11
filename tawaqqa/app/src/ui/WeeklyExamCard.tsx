import { useEffect, useState } from "react";
import { getWeeklyExam, type WeeklyExam } from "../lib/api";
import "./weekly-exam.css";

/**
 * «🏆 امتحان مصر الأسبوعي» — 10 free questions per subject, no account, with a real leaderboard.
 * On the landing page it's the visitor's first taste of value; on Home it's the weekly reason to come back.
 */
export function WeeklyExamCard({ where }: { where: "landing" | "home" }) {
  const [w, setW] = useState<WeeklyExam | null>(null);
  useEffect(() => { getWeeklyExam().then(setW).catch(() => setW(null)); }, []);
  if (!w?.items.length) return null;
  return (
    <section className={`wex wex-${where}`} dir="rtl" aria-label="امتحان الأسبوع">
      <div className="wex-head">
        <span className="wex-cup" aria-hidden>🏆</span>
        <div>
          <b>امتحان مصر الأسبوعي</b>
          <small>{where === "landing" ? "١٠ أسئلة، من غير تسجيل. حلّ دلوقتي وشوف ترتيبك وسط كل اللي حلّوا." : "امتحان جديد كل خميس. حلّه وابعته لدفعتك وشوف مين الأول."}</small>
        </div>
      </div>
      <div className="wex-list">
        {w.items.map((i) => (
          <a key={i.id} className="wex-item" href={`/c/${i.id}`}>
            <b>{i.subject}</b>
            <small>{i.level === "university" ? "جامعة" : "ثانوي"} · {i.questions.toLocaleString("ar-EG")} أسئلة</small>
            <span aria-hidden>←</span>
          </a>
        ))}
      </div>
    </section>
  );
}
