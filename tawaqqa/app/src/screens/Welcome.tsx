import { useState } from "react";
import { Mascot } from "../ui/art";
import { IconLogo } from "../ui/icons";
import { useT } from "../ui/context";
import type { Lang } from "../lib/types";

export function Welcome({ onDone, onLang }: { onDone: (name: string) => void; onLang: (l: Lang) => void }) {
  const { t, lang } = useT();
  const [name, setName] = useState("");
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
        <p className="muted">{t.welcome_body}</p>
        <label className="field" style={{ textAlign: "start" }}>
          <span>{t.welcome_name}</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value.slice(0, 40))} placeholder={t.welcome_name_ph} autoComplete="given-name" />
        </label>
        <button className="btn primary block" onClick={() => onDone(name.trim())}>{t.welcome_start}</button>
      </div>
    </main>
  );
}
