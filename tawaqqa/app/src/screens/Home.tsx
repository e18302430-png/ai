import type { QuotaStatus, SavedAnalysis } from "../lib/types";
import { daysUntil } from "../lib/plan";
import { IconGear, IconPlus } from "../ui/icons";
import { tierColor, useT } from "../ui/context";

export function Home(props: {
  items: SavedAnalysis[];
  quota: QuotaStatus | null;
  onNew: () => void;
  onOpen: (id: string) => void;
  onSettings: () => void;
}) {
  const { t } = useT();
  const { items, quota } = props;

  return (
    <main className="screen stack-lg">
      <header className="topbar">
        <div className="brand">
          <h1>{t.appName}</h1>
          <span className="dot" />
        </div>
        <button className="icon-btn" onClick={props.onSettings} aria-label={t.settings}>
          <IconGear />
        </button>
      </header>

      <section className="hero">
        <h2>{t.tagline}</h2>
        {items.length === 0 && <p>{t.home_empty_body}</p>}
        <div className="bars" aria-hidden>
          {[0.35, 0.8, 0.5, 0.95, 0.3, 0.65, 0.2, 0.55].map((h, i) => (
            <span key={i} className={h > 0.75 ? "hot" : ""} style={{ height: `${h * 100}%` }} />
          ))}
        </div>
      </section>

      {quota && (
        <div className="row between">
          <span className={quota.paid ? "pill signal" : "pill"}>
            {quota.paid ? t.premium : t.free_left(quota.remaining ?? 0)}
          </span>
        </div>
      )}

      {items.length > 0 && (
        <section className="stack">
          <h2 style={{ fontSize: 20 }}>{t.my_subjects}</h2>
          {items.map((a) => {
            const top = a.result.topics.slice(0, 8);
            const left = daysUntil(a.examDate);
            return (
              <button key={a.result.id} className="card subject-card" onClick={() => props.onOpen(a.result.id)}>
                <div className="stack" style={{ gap: 4 }}>
                  <h3>{a.result.meta.subject}</h3>
                  <span className="muted small">
                    {a.result.meta.track}
                    {a.examDate ? ` · ${t.days_left(left)}` : ""}
                  </span>
                </div>
                <div className="mini-bars" aria-hidden>
                  {top.map((tp) => (
                    <span key={tp.id} style={{ height: `${tp.probability * 100}%`, background: tierColor(tp.probability) }} />
                  ))}
                </div>
              </button>
            );
          })}
        </section>
      )}

      {items.length === 0 && (
        <section className="card stack">
          <h3>{t.home_empty_title}</h3>
          <ol className="muted small" style={{ margin: 0, paddingInlineStart: 20 }}>
            <li>{t.files_help}</li>
            <li>{t.analyze}</li>
          </ol>
        </section>
      )}

      <button className="btn primary block fab" onClick={props.onNew}>
        <IconPlus /> {t.new_analysis}
      </button>
    </main>
  );
}
