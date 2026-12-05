import { useEffect, useState } from "react";
import { whatsapp, type WaStatus } from "../lib/api";
import { cloud } from "../lib/supabase";

/** «اربط توقّع بواتساب» — link a VERIFIED WhatsApp number to this account (the student sends a one-time code). */
export function WhatsAppConnect() {
  const [st, setSt] = useState<WaStatus | null>(null);
  const [code, setCode] = useState<{ code: string; link: string | null; number: string | null; until: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = () => whatsapp.status().then(setSt).catch(() => setSt({ configured: false, number: null, linked: false, unavailable: true }));
  useEffect(() => {
    if (cloud) load();
  }, []);
  // While a code is pending, poll until the link appears.
  useEffect(() => {
    if (!code || st?.linked) return;
    const id = setInterval(load, 4000);
    return () => clearInterval(id);
  }, [code, st?.linked]);
  if (!cloud) return null;
  // Not running yet: Telegram (below) is the live channel, so don't show a «coming soon» card.
  if (st && !st.configured && !st.linked) return null;

  const status = !st ? "…" : st.linked ? "connected" : code ? "pending" : st.unavailable ? "error" : "none";
  return (
    <section className="card stack wa-card">
      <div className="row between wrap" style={{ gap: 8 }}>
        <b style={{ fontSize: 17 }}>💬 اربط توقّع بواتساب</b>
        <span className={`wa-pill ${status}`}>{{ connected: "✅ متربط", pending: "⏳ مستني الكود", error: "⚠️ مش متاح دلوقتي", none: "مش متربط", "…": "…" }[status]}</span>
      </div>
      <p className="muted small" style={{ margin: 0 }}>تابع مذاكرتك واسأل مساعدك الأكاديمي من واتساب في أي وقت — بيرد من موادك أنت، والمحادثة نفسها بتظهر هنا في الموقع.</p>
      {st?.linked ? (
        <>
          <span className="small">الرقم المربوط: <b dir="ltr">{st.phone}</b>{st.optedOut ? " · (موقف الرسايل — ابعت «ابدأ» على واتساب)" : ""}</span>
          <div className="row wrap" style={{ gap: 8 }}>
            {st.number && <a className="btn primary" href={`https://wa.me/${st.number}`} target="_blank" rel="noreferrer">افتح المحادثة</a>}
            <button className="link-btn muted-link small" onClick={async () => { if (window.confirm("تفصل واتساب عن حسابك؟")) { await whatsapp.unlink(); setCode(null); load(); } }}>افصل الرقم</button>
          </div>
        </>
      ) : !st?.configured && st ? (
        <span className="small muted">الخدمة دي هتشتغل قريب جدًا 🚀</span>
      ) : code ? (
        <div className="stack" style={{ gap: 8 }}>
          <span className="small">ابعت الكود ده من رقمك على واتساب لرقم توقّع{code.number ? <> (<b dir="ltr">+{code.number}</b>)</> : ""}:</span>
          <b className="wa-code" dir="ltr">{code.code}</b>
          {code.link && <a className="btn primary" href={code.link} target="_blank" rel="noreferrer">ابعته على واتساب بضغطة</a>}
          <span className="tiny muted">الكود صالح 10 دقايق ولمرة واحدة. أول ما يوصل، الصفحة دي هتتحدث لوحدها.</span>
        </div>
      ) : (
        <button className="btn primary" onClick={async () => {
          setErr(null);
          try {
            const c = await whatsapp.code();
            setCode({ code: c.code, link: c.link, number: c.number, until: Date.now() + c.expiresInMin * 60_000 });
          } catch {
            setErr("محصلش، جرّب تاني كمان شوية.");
          }
        }}>اربط رقمي</button>
      )}
      {err && <div className="error small">{err}</div>}
    </section>
  );
}
