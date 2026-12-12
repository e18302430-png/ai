import { useEffect, useState } from "react";
import { adminErrorText } from "../lib/adminText";
import { adminApi, type AiUsage } from "../lib/api";
import sql from "../../../supabase/migrations/0035_ai_usage.sql?raw";
import "./admin-insights.css";

const n = (x: number) => x.toLocaleString("ar-EG");

/**
 * «⚡ سعة الذكاء الاصطناعي» — how much of today's free AI the platform used, how many more students it can
 * take, and where today's pace lands by midnight. Free limits are estimates; a provider that runs out
 * today shows its real cap.
 */
export function AiCapacityCard({ compact = false }: { compact?: boolean }) {
  const [d, setD] = useState<AiUsage | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let live = true;
    const load = () => adminApi.aiUsage().then((x) => live && (setD(x), setErr(null))).catch((e) => live && setErr(adminErrorText(e)));
    void load();
    const t = setInterval(load, 60_000);
    return () => { live = false; clearInterval(t); };
  }, []);

  // On «النهارده» it only speaks up when it matters.
  if (compact) {
    if (!d?.ready || d.level === "ok") return null;
    return <div className={`aic-alert ${d.level}`}>⚡ الذكاء الاصطناعي: استخدمنا <b>{d.pct}%</b> من المجاني النهارده. {d.advice}</div>;
  }
  if (err) return <section className="ah-card"><h3>⚡ سعة الذكاء الاصطناعي</h3><p className="error small">{err}</p></section>;
  if (!d) return <section className="ah-card"><h3>⚡ سعة الذكاء الاصطناعي</h3><p className="muted small">بنحمّل…</p></section>;
  if (!d.ready) {
    return (
      <section className="ah-card stack">
        <h3>⚡ سعة الذكاء الاصطناعي</h3>
        <p className="ai-setup">⚙️ عشان نبدأ نعدّ كل طلب ذكاء اصطناعي: افتح Supabase ← <b>SQL Editor</b> ← الصق الكود ← <b>Run</b> (مرة واحدة بس). العدّ بيبدأ من لحظتها.</p>
        <button className="btn primary" onClick={async () => {
          try { await navigator.clipboard.writeText(sql); setCopied(true); setTimeout(() => setCopied(false), 4000); } catch { /* shown below */ }
        }}>{copied ? "✅ اتنسخ — الصقه في SQL Editor" : "📋 انسخ الكود"}</button>
        <details><summary className="small muted">اعرض الكود</summary><pre className="aic-sql" dir="ltr">{sql}</pre></details>
      </section>
    );
  }
  const days = d.days ?? [];
  const max = Math.max(1, d.capacity ?? 0, ...days.map((x) => x.ok));
  const h = hover !== null ? days[hover] : null;
  return (
    <section className={`ah-card aic ${d.level}`}>
      <div className="ai-head"><h3>⚡ سعة الذكاء الاصطناعي</h3><small className="muted">النهارده · بيتحدّث كل دقيقة</small></div>

      <div className="aic-meter" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={d.pct} aria-label="من المجاني النهارده">
        <div className="aic-bar"><i style={{ width: `${d.pct}%` }} /></div>
        <div className="aic-nums"><b>{d.pct}%</b><span>استخدمنا {n(d.used ?? 0)} من حوالي {n(d.capacity ?? 0)} طلب مجاني النهارده</span></div>
      </div>
      <p className={`aic-advice ${d.level}`}>{d.advice}</p>

      <div className="ai-tiles">
        <div className="ai-tile"><b>{d.roomFor !== null && d.roomFor !== undefined ? `≈ ${n(d.roomFor)}` : "—"}</b><small>🎓 طالب كمان نقدر نخدمهم النهارده</small></div>
        <div className="ai-tile"><b>{d.perStudent ? `≈ ${n(d.perStudent)}` : "—"}</b><small>🔁 طلب لكل طالب ({n(d.students ?? 0)} طالب النهارده)</small></div>
        <div className="ai-tile"><b>{d.projected !== null && d.projected !== undefined ? `≈ ${n(d.projected)}` : "—"}</b><small>🌙 هنوصل كام بالليل بنفس السرعة</small></div>
        <div className="ai-tile"><b>{n(d.today?.cache ?? 0)}</b><small>💾 ردود من الذاكرة (ببلاش ومن غير حد)</small></div>
      </div>

      <h4 className="ai-h">مين ردّ النهارده <small>الحد اليومي تقديري ومن عند الشركات — بيتغير من غير إعلان</small></h4>
      <ul className="ai-bars">
        {(d.providers ?? []).filter((p) => p.ok || p.fail || p.est).map((p) => (
          <li key={p.name}>
            <span>{p.label}{p.note && <small className="muted"> · {p.note}</small>}</span>
            <b>{n(p.ok)}{p.est ? ` / ${n(p.est)}` : ""}{p.fail ? ` · ❌ ${n(p.fail)}` : ""}</b>
            <i style={{ width: `${p.est ? Math.min(100, Math.round((p.ok / p.est) * 100)) : 0}%`, background: p.out ? "color-mix(in srgb, var(--bad) 22%, transparent)" : undefined }} />
          </li>
        ))}
      </ul>

      {days.length > 1 && (
        <div className="ai-chart-wrap" style={{ marginTop: 14 }}>
          <div className="ai-tip" aria-live="polite">{h ? <>📅 <b>{h.day.slice(5)}</b> · {n(h.ok)} طلب · ❌ {n(h.fail)} فشل · 💾 {n(h.cache)} من الذاكرة</> : <span className="muted">طلبات الذكاء الاصطناعي كل يوم — الخط = المجاني اللي متاح النهارده</span>}</div>
          <div className="ai-chart aic-chart" role="img" aria-label="طلبات الذكاء الاصطناعي كل يوم" onMouseLeave={() => setHover(null)}>
            <span className="aic-cap" style={{ bottom: `${Math.min(100, ((d.capacity ?? 0) / max) * 100)}%` }} />
            {days.map((x, i) => (
              <button key={x.day} type="button" className={hover === i ? "on" : ""} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onClick={() => setHover(i)} aria-label={`${x.day}: ${x.ok} طلب`}>
                <i style={{ height: `${Math.max(2, (x.ok / max) * 100)}%` }} />
              </button>
            ))}
          </div>
          <div className="ai-axis"><span>{days[0]?.day.slice(5)}</span><span>النهارده</span></div>
        </div>
      )}
      {!!d.today?.paid && <p className="muted tiny">💳 {n(d.today.paid)} طلب راحوا لمزوّد مدفوع النهارده.</p>}
    </section>
  );
}
