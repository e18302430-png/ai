import { useEffect, useState } from "react";
import { adminErrorText } from "../lib/adminText";
import { adminApi, type AnalysisMetrics } from "../lib/api";

const n = (x: number) => x.toLocaleString("ar-EG");
const dur = (s: number) => (s < 90 ? `${n(s)} ث` : `${n(Math.round(s / 6) / 10)} د`);
const REASON_AR: Record<string, string> = {
  timeout: "⏱️ الوقت خلص (المادة طويلة / الذكاء بطيء)", rate_limited: "🚦 كل مصادر الذكاء مشغولة", upstream: "🔌 مصدر ذكاء وقع", unreadable: "📄 الملف ماتقراش",
  refused: "🚫 المحتوى اترفض", bad_output: "🧩 الرد كان ناقص", quota_exceeded: "💳 الرصيد خلص", cancelled: "✕ الطالب لغى", missing_file: "📁 الملف مش موجود",
  too_large: "📦 الملفات كبيرة", unsupported_type: "📎 نوع ملف مش مدعوم", upload_fetch: "📤 الرفع مكملش", killed: "💥 الدالة اتقفلت (رجع الرصيد تلقائي)", internal: "🐞 خطأ داخلي", busy: "🚧 السيرفر زحمة", unknown: "❔ غير معروف",
};

/**
 * «📈 صحة التحليلات» — real numbers from what the server recorded: how many analyses worked, how long they
 * took (P50/P95/P99), how fast the first useful part was ready, what failed and why, what waits in the queue,
 * and which AI sources are resting. No estimates: a number we can't compute says so.
 */
export function AnalysisHealthCard() {
  const [days, setDays] = useState(7);
  const [d, setD] = useState<AnalysisMetrics | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [kick, setKick] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    const load = () => adminApi.analysisMetrics(days).then((x) => live && (setD(x), setErr(null))).catch((e) => live && setErr(adminErrorText(e)));
    void load();
    const t = setInterval(load, 60_000);
    return () => { live = false; clearInterval(t); };
  }, [days]);
  if (err) return <p className="error small">{err}</p>;
  if (!d) return <p className="muted small">بنحمّل…</p>;
  const rate = d.successRate === null ? "—" : `${n(Math.round(d.successRate * 1000) / 10)}%`;
  const resting = d.providers.filter((p) => p.resting);
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
        {[1, 7, 30].map((x) => <button key={x} className={"chip" + (x === days ? " on" : "")} onClick={() => setDays(x)}>{x === 1 ? "النهارده" : `آخر ${n(x)} يوم`}</button>)}
      </div>
      <div className="ahh-grid">
        <Tile k="نجح (من ناحيتنا)" v={rate} sub={`${n(d.done + d.doneLater)} نجحوا${d.doneLater ? ` (منهم ${n(d.doneLater)} من الطابور)` : ""} · ${n(d.platformFailed)} فشلوا`} tone={d.successRate !== null && d.successRate < 0.9 ? "bad" : "ok"} />
        <Tile k="فشل من عندنا" v={n(d.platformFailed)} sub={`${n(d.inQueue)} مستنيين في الطابور · ${n(d.studentSide)} لأسباب الطالب (رصيد/إلغاء/ملف)`} tone={d.platformFailed ? "warn" : "ok"} />
        <Tile k="شغّال دلوقتي" v={n(d.running)} sub={d.stuck ? `⚠️ ${n(d.stuck)} عالقين أكتر من ٨ دقايق (لو «رجّع الرصيد تلقائي» شغّال بيرجع لوحده)` : "مفيش حاجة عالقة"} tone={d.stuck ? "bad" : "ok"} />
        <Tile k="مدة التحليل" v={d.duration ? dur(d.duration.p50) : "—"} sub={d.duration ? `P95 ${dur(d.duration.p95)} · P99 ${dur(d.duration.p99)} (${n(d.duration.n)} تحليل)` : "مفيش بيانات كفاية"} />
        <Tile k="أول مواضيع ظهرت للطالب" v={d.firstResult ? dur(d.firstResult.p50) : "—"} sub={d.firstResult ? `P95 ${dur(d.firstResult.p95)} (${n(d.firstResult.n)} تحليل) — أسماء المواضيع بس، مش المذاكرة كاملة` : "بيتسجّل من أول تحليل بعد التحديث"} />
        <Tile k="الطابور" v={n(d.queue.waiting)} sub={`${n(d.queue.retries)} إعادة محاولة · نجح منه ${n(d.queue.done)}`} tone={d.queue.waiting ? "warn" : "ok"} />
      </div>
      {d.queue.waiting > 0 && (
        <div className="row" style={{ gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <button className="btn primary" onClick={async () => {
            setKick("…");
            try { const r = await adminApi.retryQueueNow(); setKick(r.due ? `✅ ${n(r.due)} تحليل اتحطّوا يتعادوا دلوقتي${r.woke ? "" : " (هيبدأوا مع أول نبضة)"}` : "مفيش حاجة مستنية"); } catch (e) { setKick(adminErrorText(e)); }
          }}>🛟 أعد كل اللي في الطابور دلوقتي</button>
          {kick && <span className="small">{kick}</span>}
          <small className="muted">من غير ما الطالب يرفع تاني، والرصيد بيتخصم مرة واحدة بس لما ينجح. ⚠️ كل ضغطة بتستهلك محاولة من محاولات كل تحليل — اضغطه بعد ما تصلّح المفاتيح أو Gemini يرجع، مش وهو لسه مقفول.</small>
        </div>
      )}
      {d.reasons.length > 0 && (
        <div>
          <b className="small">ليه فشلوا:</b>
          <ul className="ahh-reasons">{d.reasons.map((r) => <li key={r.reason}><span>{REASON_AR[r.reason] ?? r.reason}</span><b>{n(r.n)}</b></li>)}</ul>
        </div>
      )}
      <p className="small" style={{ margin: 0 }}>
        🧠 مصادر الذكاء: {d.geminiOn ? (d.geminiStrongLeft ? "Gemini القوي شغّال" : "Gemini القوي خلص النهارده (بنقرا المواد الطويلة على أجزاء)") : "Gemini مش متوصّل"}
        {resting.length ? ` · مرتاحين دلوقتي: ${resting.map((p) => p.name).join("، ")}` : " · كل المصادر صاحية"}
      </p>
      <p className="small muted" style={{ margin: 0 }}>💰 التكلفة: {d.paidProviders.length ? `فيه مصادر بتتحاسب بالاستخدام: ${d.paidProviders.join("، ")}` : "مفيش مصدر ذكاء بيتحاسب بالاستخدام متوصّل دلوقتي (كلهم على الباقات المجانية)"}</p>
    </div>
  );
}

function Tile({ k, v, sub, tone }: { k: string; v: string; sub: string; tone?: "ok" | "warn" | "bad" }) {
  return <div className={`ahh-tile ${tone ?? ""}`}><small>{k}</small><b>{v}</b><span>{sub}</span></div>;
}
