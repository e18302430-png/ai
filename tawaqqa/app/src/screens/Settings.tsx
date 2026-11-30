import { useEffect, useState } from "react";
import { getDeviceId } from "../lib/store";
import type { Settings as S } from "../lib/store";
import { IconBack } from "../ui/icons";
import { useT } from "../ui/context";

export function Settings(props: { settings: S; onChange: (s: S) => void; onBack: () => void; onDeleteAll: () => Promise<void> }) {
  const { t, lang } = useT();
  const [msg, setMsg] = useState<string | null>(null);
  const [deviceId, setDeviceId] = useState("");
  useEffect(() => {
    getDeviceId().then(setDeviceId);
  }, []);
  const s = props.settings;
  return (
    <main className="screen stack-lg">
      <header className="topbar">
        <button className="icon-btn" onClick={props.onBack} aria-label={t.back}>
          <IconBack rtl={lang === "ar"} />
        </button>
        <h2 style={{ fontSize: 20 }}>{t.settings}</h2>
        <span style={{ width: 44 }} />
      </header>

      <section className="card stack">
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
        <p className="muted small">{t.upgrade_body}</p>
        <p className="small">{t.coming_soon}</p>
      </section>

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
