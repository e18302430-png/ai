import { fetchLearnQuizHistory, type LearnQuizHistoryItem } from "../lib/api";
import { toISODate } from "../lib/plan";
import { useEffect, useRef, useState } from "react";
import { listFocus, type FocusSession } from "../lib/focus";
import { badges } from "../lib/achievements";
import type { SavedAnalysis } from "../lib/types";
import { planFor, rangeStart, overview, type Range } from "../lib/stats";
import { IconClock, IconFire, IconPlan, IconTarget } from "../ui/icons";
import { fmtDate, useT } from "../ui/context";

const SERIES = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)"];

export function Progress({ items, openQuiz, openPlan }: { items: SavedAnalysis[]; openQuiz: (id: string) => void; openPlan: (id: string) => void }) {
  const { t, lang } = useT();
  const [range, setRange] = useState<Range>("week");
  const [table, setTable] = useState(false);
  const [focus, setFocus] = useState<FocusSession[]>([]);
  useEffect(() => {
    listFocus().then(setFocus);
  }, []);
  const [results, setResults] = useState<LearnQuizHistoryItem[] | null>(null);
  const [quizError, setQuizError] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let live = true;
    setQuizError(false);
    void fetchLearnQuizHistory().then(({ history }) => { if (live) setResults(history); })
      .catch(() => { if (live) setQuizError(true); });
    return () => { live = false; };
  }, [reload]);
  const tr = (ar: string, en: string) => lang === "ar" ? ar : en;
  const exams = (results ?? []).filter(a => a.submitted_at && a.result && a.total > 0 &&
    toISODate(new Date(a.submitted_at)) >= rangeStart(range));
  const answers = exams.reduce((sum, a) => sum + a.result!.total, 0);
  const correct = exams.reduce((sum, a) => sum + a.result!.score, 0);
  const plans = items.map(item => {
    const ids = new Set(planFor(item).flatMap(day => day.tasks.map(task => task.id)));
    const completed = Object.keys(item.done).filter(id => item.done[id]);
    for (const id of completed) ids.add(id);
    return { item, total: ids.size, done: completed.length };
  });
  const planned = plans.reduce((sum,p) => sum+p.total, 0);
  const finished = plans.reduce((sum,p) => sum+p.done, 0);
  const o = overview(items, range, new Date(), focus);
  const earned = badges(items, focus);
  const ranges: Range[] = ["day", "week", "month", "all"];
  const rLabel = { day: t.range_day, week: t.range_week, month: t.range_month, all: t.range_all };

  // Subject colour follows the subject's position in the saved list, not its rank in this range.
  const subjectIndex = new Map(items.map((a, i) => [a.result.meta.subject, i]));
  const colorOf = (name: string) => (name === "__other" ? "var(--t-unlikely)" : SERIES[(subjectIndex.get(name) ?? 0) % SERIES.length]);

  return (
    <main className="screen wide stack-lg">
      <header className="topbar" style={{ marginBottom: 0 }}>
        <h2 style={{ fontSize: 24 }}>{t.overview}</h2>
      </header>

      <div className="seg block" role="tablist" style={{ maxWidth: 480 }}>
        {ranges.map((r) => (
          <button key={r} role="tab" aria-selected={range === r} onClick={() => setRange(r)}>{rLabel[r]}</button>
        ))}
      </div>

      <div className="stat-row">
        <div className="stat a"><span className="ico"><IconClock /></span><span className="val">{t.fmt_hm(o.minutes)}</span><span className="lbl">{t.stat_time}</span></div>
        <div className="stat b"><span className="ico"><IconPlan /></span><span className="val">{o.sessions}</span><span className="lbl">{t.stat_sessions}</span></div>
        <div className="stat c"><span className="ico"><IconTarget /></span><span className="val">{o.mastery}%</span><span className="lbl">{tr("تقييمك لمستواك", "Self-rated mastery")}</span></div>
        <div className="stat d"><span className="ico"><IconFire /></span><span className="val">{o.streak}</span><span className="lbl">{t.stat_streak}</span></div>
      </div>

      <div className="overview-grid">
        <section className="card stack"><h2>{tr("إنجاز خطط المواد الحالية", "Current course plan completion")}</h2>
          {planned > 0 ? <><b>{Math.round(100 * finished / planned)}% · {finished} / {planned}</b>
            <progress value={finished} max={planned} aria-label={tr("مهام مكتملة", "Completed tasks")} /></>
            : <p>{tr("خطة المادة هتظهر هنا بعد التحليل.", "Your course plan appears here after analysis.")}</p>}
          {plans.filter(p => p.total > 0).map(p => <button className="btn" key={p.item.result.id} onClick={() => openPlan(p.item.result.id)}>
            {p.item.result.meta.subject} · {p.done} / {p.total}</button>)}
        </section>
        <section className="card stack"><h2>{tr("فهمك من إجابات الاختبارات", "Understanding from quiz answers")}</h2>
          {quizError ? <button className="btn" onClick={() => setReload(n => n + 1)}>{tr("تعذّر تحميل النتائج · حاول تاني", "Results unavailable · retry")}</button>
          : results === null ? <p role="status">{tr("بنحمّل النتائج…", "Loading results…")}</p> : answers ? <>
            <b>{Math.round(100 * correct / answers)}% · {tr(`${correct} إجابة صحيحة من ${answers}`, `${correct} correct out of ${answers}`)}</b>
            <p className="small">{tr("من المحاولات المصحّحة في أحدث سجل للاختبارات خلال الفترة المختارة.", "Graded attempts in your recent quiz history for the selected period.")}</p>
            {exams.map(a => <button className="btn" key={a.id} onClick={() => openQuiz(a.id)}>{a.lesson || a.subject} · {a.score} / {a.total} · {tr("راجع التصحيح", "Review answers")}</button>)}
          </> : <p>{tr("مفيش اختبار مصحّح في السجل للفترة دي. أول نتيجة هتظهر بعد التسليم.", "No graded attempts in the history for this period. Your first result appears after submission.")}</p>}
        </section>
      </div>
      <section className="stack">
        <div className="section-head">
          <h2>{lang === "ar" ? "إنجازاتك" : "Achievements"}</h2>
          <span className="muted small">{earned.filter((b) => b.earned).length}/{earned.length}</span>
        </div>
        <div className="badges">
          {earned.map((b) => (
            <div key={b.id} className={b.earned ? "badge earned" : "badge"} title={lang === "ar" ? b.descAr : b.descEn}>
              <span className="em" aria-hidden>{b.emoji}</span>
              <b>{lang === "ar" ? b.ar : b.en}</b>
              <small>{lang === "ar" ? b.descAr : b.descEn}</small>
              {!b.earned && <span className="meter"><i style={{ width: `${b.progress * 100}%` }} /></span>}
            </div>
          ))}
        </div>
      </section>

      <div className="overview-grid">
        <section className="card stack">
          <div className="section-head">
            <h2>{t.chart_title}</h2>
            <button className="link-btn muted-link" onClick={() => setTable(!table)}>{table ? t.hide_table : t.show_table}</button>
          </div>
          {o.minutes === 0 && range !== "all" ? <p className="muted small">{t.no_data}</p> : null}
          {table ? (
            <table className="data-table">
              <tbody>
                {o.series.map((p) => (
                  <tr key={p.date}><td>{range === "all" ? p.label : fmtDate(p.date, lang)}</td><td>{t.fmt_hm(p.minutes)}</td></tr>
                ))}
              </tbody>
            </table>
          ) : (
            <BarChart series={o.series} range={range} />
          )}
        </section>

        <section className="card stack">
          <h2 style={{ fontSize: 19 }}>{t.breakdown}</h2>
          {o.breakdown.length === 0 ? (
            <p className="muted small">{t.no_data}</p>
          ) : (
            <div className="donut-wrap">
              <Donut parts={o.breakdown.map(([name, m]) => ({ name, minutes: m, color: colorOf(name) }))} total={o.minutes} />
              <div className="legend-list">
                {o.breakdown.map(([name, m]) => (
                  <div key={name}>
                    <i style={{ background: colorOf(name) }} />
                    <div>
                      <span>{name === "__other" ? t.other : name}</span>
                      <b>{t.fmt_hm(m)}</b>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function BarChart({ series, range }: { series: { label: string; date: string; minutes: number }[]; range: Range }) {
  const { t, lang } = useT();
  const [hover, setHover] = useState<number | null>(null);
  // Draw at the real pixel width so axis text stays 11–12px on every screen.
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(600);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = 220;
  const pad = { l: 34, r: 8, t: 12, b: 26 };
  const max = Math.max(60, ...series.map((s) => s.minutes));
  const step = max > 240 ? 120 : max > 120 ? 60 : 30;
  const top = Math.ceil(max / step) * step;
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const slot = iw / series.length;
  const bw = Math.min(28, slot * 0.55);
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step);
  const rtl = lang === "ar";
  // In RTL the timeline reads right→left, like the rest of the page.
  const xAt = (i: number) => (rtl ? pad.l + iw - (i + 0.5) * slot : pad.l + (i + 0.5) * slot);
  const yAt = (m: number) => pad.t + ih - (m / top) * ih;
  const labelEvery = series.length > 14 ? (W < 480 ? 7 : 5) : 1;
  const fmtX = (p: (typeof series)[number]) =>
    range === "all" ? p.label : series.length > 7 ? String(Number(p.date.slice(8))) : new Date(p.date + "T00:00").toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB", { weekday: "short" });

  return (
    <div className="chart" ref={box} onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.chart_title}>
        <g className="grid">
          {ticks.map((v) => <line key={v} x1={pad.l} x2={W - pad.r} y1={yAt(v)} y2={yAt(v)} />)}
        </g>
        <g className="axis">
          {ticks.map((v) => <text key={v} x={rtl ? W - 2 : 2} y={yAt(v) + 4} textAnchor={rtl ? "end" : "start"}>{v / 60 >= 1 && v % 60 === 0 ? `${v / 60}h` : v}</text>)}
          {series.map((p, i) => (i % labelEvery === 0 ? <text key={p.date} x={xAt(i)} y={H - 6} textAnchor="middle">{fmtX(p)}</text> : null))}
        </g>
        {series.map((p, i) => {
          const h = Math.max(p.minutes > 0 ? 4 : 0, ih - (yAt(p.minutes) - pad.t));
          const x = xAt(i) - bw / 2;
          const y = pad.t + ih - h;
          const r = Math.min(4, bw / 2, h);
          // Rounded top only, square at the baseline.
          const d = h > 0 ? `M${x},${pad.t + ih} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${pad.t + ih} Z` : "";
          return (
            <g key={p.date}>
              {d && <path className={hover === i ? "bar on" : "bar"} d={d} />}
              <rect className="hit" x={xAt(i) - slot / 2} y={pad.t} width={slot} height={ih} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} />
            </g>
          );
        })}
      </svg>
      {hover !== null && (
        <div className="chart-tip" style={{ left: `${(xAt(hover) / W) * 100}%`, top: `${(yAt(series[hover].minutes) / H) * 100}%` }}>
          {range === "all" ? series[hover].label : fmtDate(series[hover].date, lang)} · {t.fmt_hm(series[hover].minutes)}
        </div>
      )}
    </div>
  );
}

function Donut({ parts, total }: { parts: { name: string; minutes: number; color: string }[]; total: number }) {
  const { t } = useT();
  const r = 70;
  const c = 2 * Math.PI * r;
  const gap = parts.length > 1 ? 3 : 0; // surface gap between segments
  let offset = 0;
  return (
    <svg className="donut" viewBox="0 0 180 180" role="img" aria-label={t.breakdown}>
      <circle cx="90" cy="90" r={r} fill="none" stroke="var(--sunk)" strokeWidth="18" />
      {parts.map((p) => {
        const len = (p.minutes / Math.max(1, total)) * c;
        const el = (
          <circle key={p.name} cx="90" cy="90" r={r} fill="none" stroke={p.color} strokeWidth="18" strokeDasharray={`${Math.max(0, len - gap)} ${c}`} strokeDashoffset={-offset} transform="rotate(-90 90 90)">
            <title>{`${p.name === "__other" ? t.other : p.name}: ${t.fmt_hm(p.minutes)}`}</title>
          </circle>
        );
        offset += len;
        return el;
      })}
      <text className="center-val" x="90" y="92" textAnchor="middle">{t.fmt_hm(total)}</text>
      <text className="center-lbl" x="90" y="112" textAnchor="middle">{t.total}</text>
    </svg>
  );
}

