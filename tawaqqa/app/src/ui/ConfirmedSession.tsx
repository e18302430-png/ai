import { useState } from "react";
import { toISODate } from "../lib/plan";
import type { TodayItem } from "../lib/stats";
import type { SavedAnalysis } from "../lib/types";
import { useT } from "./context";

type Entry = { course: string; task: string; title: string; minutes: number; reason: "selected" | "time" | "course" };
type Session = { date: string; minutes: number; entries: Entry[] };
const key = "tawaqqa.confirmedStudySession.v1";
function load(): Session | null {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "null");
    return v && typeof v.date === "string" && Number.isFinite(v.minutes) && Array.isArray(v.entries)
      && v.entries.every((e: Entry) => e && typeof e.course === "string" && typeof e.task === "string" && typeof e.title === "string"
        && Number.isFinite(e.minutes) && ["selected","time","course"].includes(e.reason)) ? v : null;
  } catch { return null; }
}
export function ConfirmedSession({ items, tasks, selected, deferred, minutes, open }: {
  items: SavedAnalysis[]; tasks: TodayItem[]; selected: TodayItem[]; deferred: TodayItem[]; minutes: number; open: (id: string, taskId?: string) => void;
}) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => lang === "ar" ? ar : en;
  const [saved, setSaved] = useState(load);
  const [error, setError] = useState(false);
  const courses = new Map(items.map(item => [item.result.id,item]));
  const visible = saved?.entries.filter(e => courses.has(e.course)) ?? [];
  const label = (e: Entry) => courses.get(e.course)?.result.meta.subject + " · " + e.title;
  function persist(next: Session | null) {
    try { if (next) localStorage.setItem(key, JSON.stringify(next)); else localStorage.removeItem(key); setSaved(next); setError(false); }
    catch { setError(true); }
  }
  function confirm() {
    const entries = tasks.filter(t => !t.done).map((t): Entry => ({
      course: t.analysisId, task: t.task.id, minutes: t.task.minutes,
      title: t.topicName || (t.task.kind === "mock" ? tr("امتحان تجريبي", "Mock exam") : tr("مراجعة", "Review")),
      reason: selected.includes(t) ? "selected" : deferred.includes(t) ? "time" : "course",
    }));
    persist({ date: toISODate(new Date()), minutes, entries });
  }
  const chosen = visible.filter(e => e.reason === "selected");
  const remaining = chosen.filter(e => !courses.get(e.course)?.done[e.task]);
  return <div className="stack">
    {visible.length > 0 && saved && <section className="stack">
      <h3>{saved.date === toISODate(new Date()) ? tr("الجلسة اللي وافقت عليها", "Your confirmed session") : tr("آخر جلسة وافقت عليها", "Your last confirmed session")}</h3>
      <p>{saved.date} · {saved.minutes} {tr("دقيقة", "min")} · {tr("أنجزت", "Completed")} {chosen.length - remaining.length} / {chosen.length}</p>
      <ul>{chosen.map(e => <li key={e.course+e.task}>{label(e)} · {courses.get(e.course)?.done[e.task] ? tr("اكتملت", "Completed") : tr("باقية", "Remaining")}</li>)}</ul>
      {remaining.length > 0 && <button className="btn primary" onClick={() => open(remaining[0].course, remaining[0].task)}>{tr("كمّل أول مهمة باقية", "Resume first remaining task")}</button>}
      {visible.some(e => e.reason !== "selected") && <details><summary>{tr("المهام اللي اتأجلت وقت التأكيد", "Tasks deferred when you confirmed")}</summary>
        <ul>{visible.filter(e => e.reason !== "selected").map(e => <li key={e.course+e.task}>{label(e)} · {e.minutes} {tr("دقيقة", "min")} · {e.reason === "time"
          ? tr("وقت المادة المتبقي ما كفاش", "Did not fit the remaining course time") : tr("خارج المواد اللي اخترتها", "Outside your selected courses")}</li>)}</ul>
      </details>}
      <button className="link-btn" onClick={() => persist(null)}>{tr("امسح الجلسة المحفوظة", "Clear saved session")}</button>
    </section>}
    {!!selected.length && <button className="btn" onClick={confirm}>{visible.length ? tr("اعتمد الاختيار الحالي بدل الجلسة السابقة", "Replace saved session with current selection") : tr("اعتمد المهام واحفظ الجلسة", "Confirm tasks and save session")}</button>}
    {error && <span role="alert">{tr("الجهاز ما قدرش يحفظ تغيير الجلسة.", "Could not save the session change on this device.")}</span>}
  </div>;
}
