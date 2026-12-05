import { useEffect, useState } from "react";
import { getDeviceId } from "../lib/store";
import type { Settings as S } from "../lib/store";
import { useT } from "../ui/context";
import { WhatsAppConnect } from "../ui/WhatsAppConnect";
import { TelegramConnect } from "../ui/TelegramConnect";

export function Settings(props: {
  settings: S;
  onChange: (s: S) => void;
  onDeleteAll: () => Promise<void>;
  account?: { email: string | null; whatsapp: string | null; paidUntil: string | null; plan: string; isAdmin: boolean } | null;
  onUpgrade: () => void;
  onSignOut?: () => void;
  onAdmin?: () => void;
}) {
  const { t, lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const acc = props.account;
  const active = !!acc?.paidUntil && new Date(acc.paidUntil) > new Date();
  const [msg, setMsg] = useState<string | null>(null);
  const [deviceId, setDeviceId] = useState("");
  useEffect(() => {
    getDeviceId().then(setDeviceId);
  }, []);
  const s = props.settings;
  return (
    <main className="screen stack-lg">
      <header className="topbar">
        <h2 style={{ fontSize: 24 }}>{t.nav_profile}</h2>
      </header>

      <TelegramConnect />
      <WhatsAppConnect />

      <section className="card stack">
        <label className="field">
          <span>{t.your_name}</span>
          <input className="input" value={s.name} maxLength={40} onChange={(e) => props.onChange({ ...s, name: e.target.value })} />
        </label>
        <div className="field">
          <span>{t.language}</span>
          <div className="seg" role="group">
            <button aria-pressed={s.lang === "ar"} onClick={() => props.onChange({ ...s, lang: "ar" })}>العربية</button>
            <button aria-pressed={s.lang === "en"} onClick={() => props.onChange({ ...s, lang: "en" })}>English</button>
          </div>
        </div>
        <div className="field">
          <span>{t.theme}</span>
          <div className="seg" role="group">
            {(["system", "light", "dark"] as const).map((th) => (
              <button key={th} aria-pressed={s.theme === th} onClick={() => props.onChange({ ...s, theme: th })}>
                {th === "system" ? t.theme_system : th === "light" ? t.theme_light : t.theme_dark}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="card stack">
        <h3>{t.upgrade_title}</h3>
        {active ? (
          <p className="small">{tr(`باقتك شغالة لحد ${new Date(acc!.paidUntil!).toLocaleDateString("ar-EG")} ✓`, `Active until ${new Date(acc!.paidUntil!).toLocaleDateString("en-GB")} ✓`)}</p>
        ) : (
          <p className="muted small">{t.upgrade_body}</p>
        )}
        <button className="btn primary" onClick={props.onUpgrade}>{active ? tr("جدّد / مدّد الباقة", "Renew / extend") : tr("اشترك دلوقتي", "Subscribe now")}</button>
      </section>

      {acc && (
        <section className="card stack">
          <h3>{tr("حسابك", "Account")}</h3>
          <div className="small">{acc.email}</div>
          <div className="small" dir="ltr" style={{ textAlign: "start" }}>WhatsApp: {acc.whatsapp}</div>
          <div className="row wrap" style={{ gap: 8 }}>
            {acc.isAdmin && props.onAdmin && <button className="btn" onClick={props.onAdmin}>{t.nav_admin}</button>}
            {props.onSignOut && <SignOutButton label={t.sign_out} onConfirm={props.onSignOut} />}
          </div>
        </section>
      )}

      <section className="card stack">
        <h3>{t.privacy}</h3>
        <p className="muted small">{t.privacy_body}</p>
        <button
          className="btn danger"
          onClick={async () => {
            if (!window.confirm(t.delete_confirm)) return;
            await props.onDeleteAll();
            setMsg(t.deleted);
          }}
        >
          {t.delete_all}
        </button>
        {msg && <span className="muted small" role="status">{msg}</span>}
        <span className="muted small" style={{ userSelect: "all", direction: "ltr", textAlign: "start" }}>ID: {deviceId}</span>
      </section>

      <p className="muted small" style={{ textAlign: "center" }}>{t.appName} · v1.0.0</p>
    </main>
  );
}

function SignOutButton({ label, onConfirm }: { label: string; onConfirm: () => void }) {
  const [ask, setAsk] = useState(false);
  if (!ask) return <button className="btn" onClick={() => setAsk(true)}>🚪 {label}</button>;
  return (
    <div className="row wrap" style={{ gap: 8, alignItems: "center" }}>
      <span className="small">متأكد إنك عايز تخرج؟</span>
      <button className="btn primary" onClick={onConfirm}>أيوه، اخرج</button>
      <button className="link-btn" onClick={() => setAsk(false)}>لأ</button>
    </div>
  );
}
