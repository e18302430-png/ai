import { useEffect, useState } from "react";
import { API_URL, adminApi } from "../lib/api";
import { platformVerdict, type HealthInput, type Verdict } from "../lib/platformHealth";
import "./platform-health.css";

type Test = Awaited<ReturnType<typeof adminApi.testChain>>;

/**
 * «🩺 صحة المنصة» — one card that answers «هل المنصة شغّالة؟» in plain words. `compact` (admin home): when all is
 * green it folds into one line (tap for the details); yellow / red always show in full.
 */
export function PlatformHealth({ compact = false }: { compact?: boolean } = {}) {
  const [v, setV] = useState<Verdict | null>(null);
  const [at, setAt] = useState<Date | null>(null);
  const [err, setErr] = useState(false);
  const [test, setTest] = useState<Test | null>(null);
  const [testing, setTesting] = useState(false);

  async function load() {
    try {
      const h = (await (await fetch(`${API_URL}/api/health`, { cache: "no-store" })).json()) as HealthInput;
      setV(platformVerdict(h));
      setAt(new Date());
      setErr(false);
    } catch {
      setErr(true);
    }
  }
  useEffect(() => {
    void load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, []);

  async function realTest() {
    setTesting(true);
    setTest(null);
    try { setTest(await adminApi.testChain()); } catch { setTest({ results: [], missing: [], hints: ["الاختبار مااشتغلش — جرّب تاني بعد دقيقة."] }); }
    finally { setTesting(false); void load(); }
  }

  if (err && !v) return <section className="ph ph-red"><b>🩺 صحة المنصة</b><p>مش قادرين نوصل للسيرفر دلوقتي — جرّب تحدّث الصفحة.</p></section>;
  if (!v) return compact ? null : <section className="ph"><b>🩺 صحة المنصة</b><p className="muted small">بنشيّك…</p></section>;

  const icon = v.level === "green" ? "🟢" : v.level === "yellow" ? "🟡" : "🔴";
  if (compact && v.level === "green") {
    return (
      <details className="ph ph-green ph-fold">
        <summary><span aria-hidden>🟢</span> <b>المنصة شغّالة</b> <small className="muted">· {v.servingNow} · دوس للتفاصيل</small></summary>
        <PlatformHealth />
      </details>
    );
  }
  const shown = test?.results.filter((r) => r.ok || /xai|grok|deepseek|openai|custom/i.test(r.name + r.label)).slice(0, 6) ?? [];
  const okCount = test?.results.filter((r) => r.ok).length ?? 0;
  return (
    <section className={`ph ph-${v.level}`} aria-label="صحة المنصة">
      <header className="ph-head">
        <span className="ph-dot" aria-hidden>{icon}</span>
        <div>
          <b className="ph-title">{v.title}</b>
          <span className="ph-sub">بيخدم الطلاب دلوقتي: <b>{v.servingNow}</b></span>
        </div>
      </header>

      <ul className="ph-rows">
        <li><span>🆓 Gemini</span><span>{v.gemini.state === "ok" ? "✅ " : v.gemini.state === "spent" || v.gemini.state === "busy" ? "⏳ " : "➖ "}{v.gemini.text}</span></li>
        {v.paid.map((p) => <li key={p.name} className={p.ok ? "" : "ph-bad"}><span>💳 {p.name}</span><span>{p.ok ? "" : "⚠️ "}{p.text}</span></li>)}
        {v.paid.length === 0 && <li className="ph-bad"><span>💳 مدفوع</span><span>⚠️ مفيش ذكاء مدفوع — لما Gemini يخلص، الطلاب بيقعوا على الاحتياطي الضعيف.</span></li>}
        <li><span>🛟 احتياطي مجاني</span><span>{v.backups.up} من {v.backups.total} شغّالين دلوقتي</span></li>
      </ul>

      <p className="ph-chain">🔁 <b>لو واحد وقع، اللي بعده بيشتغل لوحده:</b> {v.fallsBack}</p>

      <div className="row wrap" style={{ gap: 8 }}>
        <button type="button" className="btn primary" disabled={testing} onClick={realTest}>{testing ? "بنسأل الذكاء سؤال حقيقي… (لحد 30 ثانية)" : "🧪 اختبار حقيقي دلوقتي"}</button>
        <button type="button" className="btn ghost" onClick={() => void load()}>🔄 حدّث</button>
      </div>
      {test && (
        <div className="ph-test" role="status">
          <b>{okCount ? `✅ ${okCount} ردّوا فعلًا — المنصة بتشتغل.` : "❌ ولا واحد ردّ — كلّمني فورًا."}</b>
          <ul>{shown.map((r) => <li key={r.name}>{r.ok ? "✅" : "❌"} {r.label} {r.ok ? `ردّ في ${(r.ms / 1000).toFixed(1)} ثانية` : `— ${r.advice ?? r.error ?? ""}`}</li>)}</ul>
        </div>
      )}
      <details className="ph-help">
        <summary>❓ يعني إيه الكلام ده؟</summary>
        <ul>
          <li><b>🟢 أخضر:</b> كل حاجة تمام، مش محتاج تعمل حاجة.</li>
          <li><b>🟡 أصفر:</b> شغّالة بس على الموديلات المجانية الضعيفة — غالبًا الذكاء المدفوع فيه مشكلة دفع. الكارت يبان مكتوب جنبه.</li>
          <li><b>🔴 أحمر:</b> الطلاب مش بيتخدموا — دوس «اختبار حقيقي» وابعتلي النتيجة.</li>
          <li><b>Gemini</b> ببلاش وبيخلص كل يوم وبيرجع الصبح. <b>المدفوع</b> هو اللي بيشيل المنصة لما Gemini يخلص.</li>
        </ul>
      </details>
      {at && <span className="tiny muted">آخر تحديث: {at.toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" })} · بيتحدّث لوحده كل دقيقة</span>}
    </section>
  );
}
