import { useEffect, useState } from "react";
import { enablePush, pushLater, pushSnoozed, pushState, type PushState } from "../lib/push";

/**
 * «🔔 خلّي ردودنا توصلك على موبايلك» — one tap turns on phone notifications, so a reply from the team or a fix
 * from «موظف توقّع» reaches students who never linked Telegram (instead of waiting unseen in the app).
 * Hidden when already on, when the browser can't (Instagram/TikTok), or after «مش دلوقتي» (5 days).
 */
export function PushCard({ where = "home" }: { where?: "home" | "support" }) {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [hidden, setHidden] = useState(() => where === "home" && pushSnoozed());
  useEffect(() => { void pushState().then(setState).catch(() => setState("unsupported")); }, []);
  if (hidden || !state || state === "unsupported" || state === "denied" || (state === "on" && !msg)) return null;
  if (state === "on") return <div className="push-card ok" role="status">{msg}</div>;
  const later = () => { pushLater(); setHidden(true); };
  // Home: «📲 خلّي توقّع على شاشة موبايلك» (InstallApp) already asks for exactly this — one ask, not two.
  if (state === "ios_install" && where === "home") return null;
  if (state === "ios_install") {
    return (
      <section className="push-card">
        <b>🔔 عايز ردودنا توصلك على الآيفون؟</b>
        <span>ضيف توقّع للشاشة الرئيسية الأول: دوس <b>مشاركة ⬆️</b> تحت ← <b>Add to Home Screen</b>، وافتحه من الأيقونة وفعّل الإشعارات من هنا.</span>
        <button className="link-btn muted-link" onClick={later}>مش دلوقتي</button>
      </section>
    );
  }
  return (
    <section className="push-card">
      <b>{where === "support" ? "🔔 عايز الرد يوصلك على موبايلك أول ما نرد؟" : "🔔 خلّي ردودنا توصلك على موبايلك"}</b>
      <span>رد فريق الدعم، وحل أي مشكلة تقابلك، هيظهرلك إشعار على طول — حتى لو توقّع مقفول. من غير تيليجرام ولا إيميل.</span>
      <div className="row wrap" style={{ gap: 8 }}>
        <button className="btn primary" disabled={busy} onClick={async () => {
          setBusy(true);
          const r = await enablePush();
          setBusy(false);
          if (r === "on") { setMsg("✅ الإشعارات اشتغلت — هيوصلك إشعار تجربة دلوقتي."); setState("on"); }
          else if (r === "denied") { setMsg(null); setState("denied"); }
          else setMsg("محصلش — جرّب تاني كمان شوية.");
        }}>{busy ? "…" : "🔔 فعّل الإشعارات"}</button>
        <button className="link-btn muted-link" onClick={later}>مش دلوقتي</button>
      </div>
      {msg && <small className="error">{msg}</small>}
    </section>
  );
}
