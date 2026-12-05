import { useState } from "react";
import type { SavedAnalysis } from "../lib/types";
import { fitSession } from "../lib/sessionBudget";
import type { TodayItem } from "../lib/stats";
import { subjectColor, useT } from "./context";
import "./session.css";

/**
 * «عندك وقت قد إيه؟» — pick the time you have; Tawaqqa fills it with today's most important tasks
 * (in plan order) and one button starts the first. What doesn't fit waits for tomorrow, said plainly.
 */
export function SessionBudget({ items, tasks, open }: { items: SavedAnalysis[]; tasks: TodayItem[]; open: (id: string, taskId?: string) => void }) {
  const { lang, t } = useT();
  const ar = lang === "ar";
  const tr = (a: string, e: string) => (ar ? a : e);
  const [minutes, setMinutes] = useState(25);
  if (!items.length) return null;
  const left = tasks.filter((x) => !x.done);
  const doneToday = tasks.length - left.length;
  const { selected, deferred } = fitSession(left, minutes);
  const used = selected.reduce((s, x) => s + x.task.minutes, 0);
  const color = (id: string) => subjectColor(Math.max(0, items.findIndex((x) => x.result.id === id)));
  const title = (x: TodayItem) => x.topicName || (x.task.kind === "mock" ? tr("امتحان تجريبي", "Mock exam") : tr("مراجعة", "Review"));
  const kind = (x: TodayItem) => (x.task.kind === "mock" ? "📝" : x.task.kind === "learn" ? "📖" : "🔁");

  return (
    <section className="ss" aria-labelledby="ss-title">
      <header>
        <h2 id="ss-title">⏱️ {tr("عندك وقت قد إيه دلوقتي؟", "How much time do you have?")}</h2>
        {tasks.length > 0 && <span className="ss-done">{tr(`خلصت ${doneToday} من ${tasks.length} النهارده`, `${doneToday}/${tasks.length} done today`)}</span>}
      </header>
      <div className="ss-times" role="radiogroup" aria-label={tr("وقت الجلسة", "Session length")}>
        {[10, 25, 45, 60].map((m) => (
          <button key={m} type="button" role="radio" aria-checked={m === minutes} onClick={() => setMinutes(m)}>
            <b>{m}</b><small>{tr("دقيقة", "min")}</small>
          </button>
        ))}
      </div>
      {!left.length ? (
        <p className="ss-empty">🎉 {tasks.length ? tr("خلصت كل مهام النهارده! راجع بطاقة أو امتحن نفسك لو عايز تزوّد.", "All of today's tasks are done!") : tr("مفيش مهام في خطة النهارده. حط ميعاد الامتحان في الخطة وهتتملي لوحدها.", "No tasks today. Set an exam date and your plan fills itself.")}</p>
      ) : selected.length ? (
        <>
          <ol className="ss-list" aria-live="polite">
            {selected.map((x, i) => (
              <li key={x.analysisId + x.task.id} style={{ ["--c" as string]: color(x.analysisId), ["--i" as string]: i }}>
                <span className="ss-n">{i + 1}</span>
                <span className="ss-main"><b>{kind(x)} {title(x)}</b><small>{x.subject}</small></span>
                <span className="ss-min">{t.fmt_hm(x.task.minutes)}</span>
              </li>
            ))}
          </ol>
          <button type="button" className="btn primary ss-go" onClick={() => open(selected[0].analysisId, selected[0].task.id)}>
            ▶️ {tr(`ابدأ الجلسة (${used} دقيقة)`, `Start the session (${used} min)`)}
          </button>
          {deferred.length > 0 && <small className="ss-later">{tr(`${deferred.length} مهمة تانية مش هتلحق في الوقت ده — هتفضل في خطتك لبعدين.`, `${deferred.length} more task(s) don't fit — they stay in your plan.`)}</small>}
        </>
      ) : (
        <p className="ss-empty">{tr(`أقصر مهمة محتاجة ${t.fmt_hm(Math.min(...left.map((x) => x.task.minutes)))} — اختار وقت أطول.`, "Your shortest task needs more time — pick a longer session.")}</p>
      )}
    </section>
  );
}
