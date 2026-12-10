import { useEffect, useState } from "react";
import { adminApi, health } from "../lib/api";
import { StudentDrawer } from "../screens/AdminStudents";

const KIND: Record<string, string> = {
  queue_answer: "📬 جاوب سؤال متأجل",
  analysis_failed: "🛠️ تحليل فشل ← بعتله الحل",
  problem: "🧩 مشكلة عند طالب ← بعتله الحل",
  ticket: "🎧 رد على رسالة دعم",
  payment_wait: "⏰ دفع مستني ← نبّهك",
  spike: "🚨 مشكلة عند طلاب كتير",
  stuck_refund: "↩️ تحليل علّق ← رجّع الرصيد",
};
const ago = (iso: string) => { const m = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60_000)); return m < 60 ? `من ${m} د` : `من ${Math.round(m / 60)} س`; };

/** «🤖 موظف توقّع عمل إيه»: everything the ops bot did in the last 24 hours. */
export function AdminOpsCard() {
  const [d, setD] = useState<Awaited<ReturnType<typeof adminApi.ops>> | null>(null);
  const [schema, setSchema] = useState<number | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    void health().then((h) => setSchema(Number(h?.schema) || 0));
    const load = () => adminApi.ops().then(setD).catch(() => {});
    load();
    const t = setInterval(() => { if (document.visibilityState === "visible") load(); }, 30_000);
    return () => clearInterval(t);
  }, []);
  const total = Object.values(d?.today ?? {}).reduce((a, b) => a + b, 0);
  return (
    <section className="ah-card">
      <h3>🤖 موظف توقّع — عمل إيه آخر 24 ساعة</h3>
      {schema !== null && schema < 32 ? (
        <p className="ai-setup">⚙️ عشان الموظف يبدأ يشتغل: شغّل ملف <b>0032_ops_bot_room_v2.sql</b> في Supabase ← SQL Editor (مرة واحدة).</p>
      ) : !d ? <p className="muted small">بنحمّل…</p> : (
        <>
          <div className="ai-tiles">
            <div className="ai-tile live"><b>{total}</b><small>🤖 تصرّف لوحده</small></div>
            {Object.entries(d.today).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => <div key={k} className="ai-tile"><b>{n}</b><small>{KIND[k] ?? k}</small></div>)}
          </div>
          {!d.recent.length ? <p className="ah-clear">✅ مفيش مشاكل محتاجة تدخّل في آخر 24 ساعة.</p> : (
            <ul className="stack" style={{ listStyle: "none", padding: 0, margin: "10px 0 0", gap: 6 }}>
              {d.recent.map((r) => (
                <li key={r.id} className="row" style={{ gap: 8, alignItems: "baseline", fontSize: 13, opacity: r.ok ? 1 : 0.7 }}>
                  <span>{(KIND[r.kind] ?? r.kind).split(" ")[0]}</span>
                  <span style={{ flex: 1 }}>{r.name ? <button className="link-btn" onClick={() => setOpen(r.user_id)}>{r.name}</button> : <b>كل الطلاب</b>} · {r.action}{r.code ? <small className="muted"> ({r.code})</small> : null}</span>
                  <small className="muted">{ago(r.created_at)}</small>
                </li>
              ))}
            </ul>
          )}
          <small className="muted">بيشتغل لوحده أول ما المشكلة تحصل. تقدر توقّفه من «الأوتوماتيك» تحت.</small>
        </>
      )}
      {open && <StudentDrawer id={open} onClose={() => setOpen(null)} onChanged={() => {}} />}
    </section>
  );
}
