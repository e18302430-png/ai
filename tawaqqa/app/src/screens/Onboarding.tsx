import { useState } from "react";
import { Mascot } from "../ui/art";
import { useT } from "../ui/context";
import { normalizeEgyptPhone, type Profile } from "../lib/supabase";

/** Required after the first Google sign-in: name + WhatsApp number + consent. */
export function Onboarding({ profile, onSave }: { profile: Profile; onSave: (p: { full_name: string; whatsapp: string; whatsapp_consent: boolean; level: "thanaweya" | "university" }) => Promise<string | null> }) {
  const { t } = useT();
  const [name, setName] = useState(profile.full_name ?? "");
  const [phone, setPhone] = useState("");
  const [level, setLevel] = useState<"thanaweya" | "university">(profile.level ?? "thanaweya");
  const [consent, setConsent] = useState(false);
  const [touched, setTouched] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const normalized = normalizeEgyptPhone(phone);
  const ok = !!normalized && consent && name.trim().length > 1;

  return (
    <main className="welcome">
      <div className="welcome-card" style={{ textAlign: "start" }}>
        <Mascot className="mascot" />
        <h1 style={{ textAlign: "center" }}>{t.onb_title}</h1>
        <p className="muted" style={{ textAlign: "center" }}>{t.onb_body}</p>
        <label className="field">
          <span>{t.your_name}</span>
          <input className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        </label>
        <label className="field">
          <span>{t.wa_label}</span>
          <input className="input" dir="ltr" inputMode="tel" autoComplete="tel" placeholder={t.wa_ph} value={phone} onChange={(e) => setPhone(e.target.value)} onBlur={() => setTouched(true)} aria-invalid={touched && !normalized} style={{ textAlign: "left" }} />
          {touched && !normalized && <small style={{ color: "var(--bad)" }}>{t.wa_invalid}</small>}
        </label>
        <div className="choice">
          <button aria-pressed={level === "thanaweya"} onClick={() => setLevel("thanaweya")}><b>{t.thanaweya}</b></button>
          <button aria-pressed={level === "university"} onClick={() => setLevel("university")}><b>{t.university}</b></button>
        </div>
        <label className="check">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>{t.wa_consent}</span>
        </label>
        {err && <div className="error">{err}</div>}
        <button
          className="btn primary block"
          disabled={!ok || busy}
          onClick={async () => {
            setBusy(true);
            const e = await onSave({ full_name: name.trim(), whatsapp: normalized!, whatsapp_consent: consent, level });
            setBusy(false);
            setErr(e);
          }}
        >
          {t.save_continue}
        </button>
      </div>
    </main>
  );
}
