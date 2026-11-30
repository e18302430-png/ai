import { useState } from "react";
import { Mascot } from "../ui/art";
import { useT } from "../ui/context";
import { normalizeEgyptPhone, type Profile } from "../lib/supabase";

/** Required after the first Google sign-in: name + WhatsApp number + consent. */
export function Onboarding({ profile, onSave }: { profile: Profile; onSave: (p: { full_name: string; whatsapp: string; whatsapp_consent: boolean; level: "thanaweya" | "university"; is_minor: boolean; guardian_consent: boolean }) => Promise<string | null> }) {
  const { t, lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const [minor, setMinor] = useState<boolean | null>(null);
  const [guardian, setGuardian] = useState(false);
  const [name, setName] = useState(profile.full_name ?? "");
  const [phone, setPhone] = useState("");
  const [level, setLevel] = useState<"thanaweya" | "university">(profile.level ?? "thanaweya");
  const [consent, setConsent] = useState(false);
  const [touched, setTouched] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const normalized = normalizeEgyptPhone(phone);
  const ok = !!normalized && consent && name.trim().length > 1 && minor !== null && (!minor || guardian);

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
        <div className="field">
          <span>{tr("سنّك", "Your age")}</span>
          <div className="seg block" role="group">
            <button aria-pressed={minor === true} onClick={() => setMinor(true)}>{tr("أقل من 18", "Under 18")}</button>
            <button aria-pressed={minor === false} onClick={() => setMinor(false)}>{tr("18 أو أكتر", "18 or older")}</button>
          </div>
        </div>
        {minor && (
          <label className="check">
            <input type="checkbox" checked={guardian} onChange={(e) => setGuardian(e.target.checked)} />
            <span>{tr("ولي أمري عارف وموافق إني أستخدم توقّع. (مفيش إعلانات، والواتساب للدعم بس، وتقدروا تطلبوا مسح البيانات في أي وقت.)", "My parent/guardian knows and agrees. (No ads; WhatsApp is for support only; data can be deleted anytime.)")}</span>
          </label>
        )}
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
            const e = await onSave({ full_name: name.trim(), whatsapp: normalized!, whatsapp_consent: consent, level, is_minor: !!minor, guardian_consent: guardian });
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
