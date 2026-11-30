import type { SavedAnalysis } from "../lib/types";
import { toISODate } from "../lib/plan";
import { planFor } from "../lib/stats";
import { Mascot } from "../ui/art";
import { fmtDate, subjectColor, useT } from "../ui/context";

/** Next 7 days across every subject, one checklist. */
export function PlanAll(props: { items: SavedAnalysis[]; onToggle: (analysisId: string, taskId: string, done: boolean) => void; onNew: () => void }) {
  const { t, lang } = useT();
  const todayIso = toISODate(new Date());
  const byDate = new Map<string, { a: SavedAnalysis; i: number; id: string; label: string; minutes: number; done: boolean }[]>();

  props.items.forEach((a, i) => {
    const names = new Map(a.result.topics.map((x) => [x.id, x.name]));
    for (const d of planFor(a).slice(0, 7))
      for (const task of d.tasks) {
        const label =
          task.kind === "mock" ? t.task_mock : task.kind === "summary" ? t.task_summary : `${task.kind === "learn" ? t.task_learn : t.task_review}: ${names.get(task.topicId!) ?? ""}`;
        const list = byDate.get(d.date) ?? [];
        list.push({ a, i, id: task.id, label, minutes: task.minutes, done: !!a.done[task.id] });
        byDate.set(d.date, list);
      }
  });
  const dates = [...byDate.keys()].sort();

  return (
    <main className="screen stack-lg">
      <header className="topbar" style={{ marginBottom: 0 }}>
        <h2 style={{ fontSize: 24 }}>{t.all_plans}</h2>
      </header>
      <p className="muted small">{t.plan_hint}</p>
      {dates.length === 0 && (
        <div className="card empty">
          <Mascot mood="think" />
          <p className="muted small">{t.home_empty_body}</p>
          <button className="btn primary" onClick={props.onNew}>{t.start_btn}</button>
        </div>
      )}
      {dates.map((date) => {
        const tasks = byDate.get(date)!;
        const mins = tasks.reduce((s, x) => s + x.minutes, 0);
        return (
          <section key={date} className="card day">
            <div className="day-head">
              <b>{date === todayIso ? t.today : fmtDate(date, lang)}</b>
              <span className="muted small">{t.fmt_hm(mins)}</span>
            </div>
            {tasks.map((x) => (
              <label key={`${x.a.result.id}:${x.id}`} className={x.done ? "task done" : "task"}>
                <input type="checkbox" checked={x.done} onChange={(e) => props.onToggle(x.a.result.id, x.id, e.target.checked)} />
                <span style={{ flex: 1 }}>
                  <span className="tiny" style={{ display: "block", color: subjectColor(x.i), fontWeight: 700 }}>{x.a.result.meta.subject}</span>
                  <span className="lbl">{x.label}</span>
                </span>
                <span className="kind">{t.minutes(x.minutes)}</span>
              </label>
            ))}
          </section>
        );
      })}
    </main>
  );
}
