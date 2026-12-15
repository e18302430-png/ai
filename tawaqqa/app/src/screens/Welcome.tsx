import { useState } from "react";
import { Mascot } from "../ui/art";
import { IconLogo } from "../ui/icons";
import { SloganHero } from "../ui/SloganHero";
import { useT } from "../ui/context";
import { cloud, signInWithGoogle } from "../lib/supabase";
import type { Lang } from "../lib/types";

const GoogleG = () => (
  <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden>
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);

/** Cloud mode: Google sign-in. Local/demo mode: just a name. */
export function Welcome({ onDone, onLang }: { onDone: (name: string) => void; onLang: (l: Lang) => void }) {
  const { t, lang } = useT();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <main className="welcome">
      <div className="welcome-card">
        <div className="row between">
          <div className="brand">
            <span className="logo"><IconLogo /></span>
            <h1 style={{ fontSize: 22 }}>{t.appName}</h1>
          </div>
          <div className="seg" role="group">
            <button aria-pressed={lang === "ar"} onClick={() => onLang("ar")}>ع</button>
            <button aria-pressed={lang === "en"} onClick={() => onLang("en")}>EN</button>
          </div>
        </div>
        <Mascot />
        <h1>{t.welcome_title}</h1>
        <SloganHero variant="hero" />
        <p className="muted">{t.welcome_body}</p>
        {cloud ? (
          <>
            <button className="btn block google-btn" disabled={busy} onClick={() => { setBusy(true); signInWithGoogle(); }}>
              <GoogleG /> {t.google_btn}
            </button>
            <p className="muted tiny">{t.google_note}</p>
          </>
        ) : (
          <>
            <label className="field" style={{ textAlign: "start" }}>
              <span>{t.welcome_name}</span>
              <input className="input" value={name} onChange={(e) => setName(e.target.value.slice(0, 40))} placeholder={t.welcome_name_ph} autoComplete="given-name" />
            </label>
            <button className="btn primary block" onClick={() => onDone(name.trim())}>{t.welcome_start}</button>
          </>
        )}
      </div>
    </main>
  );
}
