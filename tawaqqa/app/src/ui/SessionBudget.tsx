import { ConfirmedSession } from "./ConfirmedSession";
import type { SavedAnalysis } from "../lib/types";
import { useState } from "react";
import { fitSession } from "../lib/sessionBudget";
import type { TodayItem } from "../lib/stats";
import { useT } from "./context";

export function SessionBudget({ items, tasks, dates, open }: { items: SavedAnalysis[]; tasks: TodayItem[]; dates: Record<string, string>; open: (id: string, taskId?: string) => void }) {
  const { lang, t } = useT();
  const tr = (ar: string, en: string) => lang === "ar" ? ar : en;
  const [minutes, setMinutes] = useState(20);
  const [course, setCourse] = useState("");
  const courses = new Map(tasks.filter((task) => !task.done).map((task) => [task.analysisId, task.subject]));
  const [secondCourse, setSecondCourse] = useState("");
  const [share, setShare] = useState(50);
  if (!items.length) return null;
  const scope = tasks.filter((task) => !courses.has(course) || task.analysisId === course);
  const split = courses.has(course) && courses.has(secondCourse) && secondCourse !== course;
  const primaryMinutes = split ? Math.round(minutes * share / 100) : minutes;
  const firstPlan = fitSession(scope, primaryMinutes);
  const secondPlan = split ? fitSession(tasks.filter((task) => task.analysisId === secondCourse), minutes - primaryMinutes) : { selected: [], deferred: [] };
  const selected = [...firstPlan.selected, ...secondPlan.selected];
  const deferred = [...firstPlan.deferred, ...secondPlan.deferred];
  const first = selected[0];
  const title = (task: TodayItem) => task.topicName || (task.task.kind === "mock" ? tr("امتحان تجريبي", "Mock exam") : tr("مراجعة", "Review"));
  if (!courses.size) return <ConfirmedSession items={items} tasks={tasks} minutes={minutes} selected={selected} deferred={deferred} open={open} />;
  return <section className="card stack" aria-labelledby="session-budget-title">
    <h2 id="session-budget-title">{tr("عندك وقت قد إيه؟", "How much time do you have?")}</h2>
    <div className="chips" role="group" aria-label={tr("وقت الجلسة", "Session length")}>
      {[7, 20, 60].map((value) => <button className="btn" key={value} aria-pressed={value === minutes} onClick={() => setMinutes(value)}>{t.fmt_hm(value)}</button>)}
    </div>
    {courses.size > 1 && <label className="field">{tr("المادة", "Course")}<select className="input" value={courses.has(course) ? course : ""} onChange={(event) => setCourse(event.target.value)}>
      <option value="">{tr("كل مواد النهارده", "All of today’s courses")}</option>
      {[...courses].map(([id, subject]) => <option key={id} value={id}>{subject}</option>)}
    </select></label>}
    {courses.has(course) && courses.size > 1 && <div className="stack">
      <label className="field">{tr("وازن الوقت مع امتحان تاني", "Share time with another course")}
        <select className="input" value={split ? secondCourse : ""} onChange={(event) => setSecondCourse(event.target.value)}>
          <option value="">{tr("مادة واحدة", "One course")}</option>
          {[...courses].filter(([id]) => id !== course).map(([id, subject]) => <option key={id} value={id}>{subject} {dates[id]}</option>)}
        </select>
      </label>
      {split && <label className="field">{tr("وزّع دقايق الجلسة", "Allocate session time")}
        <input type="range" min={0} max={100} step={5} value={share} onChange={(event) => setShare(Number(event.target.value))} />
        <span>{courses.get(course)} · {dates[course]} · {t.fmt_hm(primaryMinutes)} / {courses.get(secondCourse)} · {dates[secondCourse]} · {t.fmt_hm(minutes - primaryMinutes)}</span>
      </label>}
    </div>}
    <div aria-live="polite">
      {first ? <ol>{selected.map((item) => <li key={item.analysisId + item.task.id}>{item.subject} · {title(item)} · {t.fmt_hm(item.task.minutes)}</li>)}</ol>
        : <p>{split ? tr("مفيش مهمة كاملة تساع في الحصص الحالية. حرّك التوزيع أو زوّد وقت الجلسة.", "No full task fits either allocation. Adjust the split or extend the session.") : tr("أقصر مهمة في خطتك محتاجة وقت أطول. زوّد وقت الجلسة أو افتح خطة المادة.", "Your shortest task needs more time. Choose a longer session or open the course plan.")}</p>}
      {deferred.length > 0 && <details><summary>{tr(`خارج وقت الجلسة · ${deferred.length}`, `Outside this time budget · ${deferred.length}`)}</summary>
        <ul>{deferred.map((item) => <li key={item.analysisId + item.task.id}>{item.subject} · {title(item)} · {t.fmt_hm(item.task.minutes)}</li>)}</ul>
      </details>}
    </div>
    <button className="btn primary" onClick={() => open((first ?? deferred[0]).analysisId)}>{tr("افتح خطة المادة", "Open course plan")}</button>
    <ConfirmedSession items={items} tasks={tasks} minutes={minutes} selected={selected} deferred={deferred} open={open} />
  </section>;
}
