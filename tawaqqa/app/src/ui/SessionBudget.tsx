import { useState } from "react";
import { fitSession } from "../lib/sessionBudget";
import type { TodayItem } from "../lib/stats";
import { useT } from "./context";

export function SessionBudget({ tasks, open }: { tasks: TodayItem[]; open: (id: string) => void }) {
  const { lang, t } = useT();
  const tr = (ar: string, en: string) => lang === "ar" ? ar : en;
  const [minutes, setMinutes] = useState(20);
  const [course, setCourse] = useState("");
  const courses = new Map(tasks.filter((task) => !task.done).map((task) => [task.analysisId, task.subject]));
  if (!courses.size) return null;
  const scope = tasks.filter((task) => !courses.has(course) || task.analysisId === course);
  const { selected, deferred } = fitSession(scope, minutes);
  const first = selected[0];
  const title = (task: TodayItem) => task.topicName || (task.task.kind === "mock" ? tr("امتحان تجريبي", "Mock exam") : tr("مراجعة", "Review"));
  return <section className="card stack" aria-labelledby="session-budget-title">
    <h2 id="session-budget-title">{tr("عندك وقت قد إيه؟", "How much time do you have?")}</h2>
    <div className="chips" role="group" aria-label={tr("وقت الجلسة", "Session length")}>
      {[7, 20, 60].map((value) => <button className="btn" key={value} aria-pressed={value === minutes} onClick={() => setMinutes(value)}>{t.fmt_hm(value)}</button>)}
    </div>
    {courses.size > 1 && <label className="field">{tr("المادة", "Course")}<select className="input" value={courses.has(course) ? course : ""} onChange={(event) => setCourse(event.target.value)}>
      <option value="">{tr("كل مواد النهارده", "All of today’s courses")}</option>
      {[...courses].map(([id, subject]) => <option key={id} value={id}>{subject}</option>)}
    </select></label>}
    <div aria-live="polite">
      {first ? <ol>{selected.map((item) => <li key={item.analysisId + item.task.id}>{item.subject} · {title(item)} · {t.fmt_hm(item.task.minutes)}</li>)}</ol>
        : <p>{tr("أقصر مهمة في خطتك محتاجة وقت أطول. زوّد وقت الجلسة أو افتح خطة المادة.", "Your shortest task needs more time. Choose a longer session or open the course plan.")}</p>}
      {deferred.length > 0 && <details><summary>{tr(`خارج وقت الجلسة · ${deferred.length}`, `Outside this time budget · ${deferred.length}`)}</summary>
        <ul>{deferred.map((item) => <li key={item.analysisId + item.task.id}>{item.subject} · {title(item)} · {t.fmt_hm(item.task.minutes)}</li>)}</ul>
      </details>}
    </div>
    <button className="btn primary" onClick={() => open((first ?? deferred[0]).analysisId)}>{tr("افتح خطة المادة", "Open course plan")}</button>
  </section>;
}
