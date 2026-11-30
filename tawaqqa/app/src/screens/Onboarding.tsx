import { useMemo, useState } from "react";
import { Mascot } from "../ui/art";
import { useT } from "../ui/context";
import { normalizeEgyptPhone, type Profile } from "../lib/supabase";
import { FACULTIES, GOVERNORATES, THANAWEYA_TRACKS, UNIVERSITIES, UNI_GROUPS } from "../lib/catalog";
import { AZHAR_TRACKS } from "../lib/subjects";
import { decodePlace, encodePlace, type StudyPlace } from "../lib/studentProfile";

const AZHAR_ONLY = new Set(["usul", "sharia_law", "islamic", "arabic_lang", "dawa", "quran"]);

export interface OnboardingData {
  full_name: string;
  whatsapp: string;
  whatsapp_consent: boolean;
  level: "thanaweya" | "university";
  track: string;
  is_minor: boolean;
  guardian_consent: boolean;
}

/**
 * First sign-in: who you are and where you study. Everything after this is personalised —
 * subjects, question style, library — so the student is never asked again.
 */
export function Onboarding({ profile, onSave }: { profile: Profile; onSave: (p: OnboardingData) => Promise<string | null> }) {
  const { t, lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const prev = decodePlace(profile.track);
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState(profile.full_name ?? "");
  const [phone, setPhone] = useState(profile.whatsapp ?? "");
  const [touched, setTouched] = useState(false);
  const [stage, setStage] = useState<"thanaweya" | "azhar" | "uni">(prev?.kind === "uni" ? "uni" : prev?.kind === "school" && prev.system === "azhar" ? "azhar" : "thanaweya");
  const [gov, setGov] = useState(prev?.kind === "uni" ? prev.gov : "");
  const [uniId, setUniId] = useState(prev?.kind === "uni" ? prev.universityId : "");
  const [facultyId, setFacultyId] = useState(prev?.kind === "uni" ? prev.facultyId : "");
  const [year, setYear] = useState(prev?.kind === "uni" ? prev.year : 1);
  const [trackId, setTrackId] = useState(prev?.kind === "school" && prev.system === "thanaweya" ? prev.trackId : "");
  const [azTrackId, setAzTrackId] = useState(prev?.kind === "school" && prev.system === "azhar" ? prev.trackId : "");
  const [minor, setMinor] = useState<boolean | null>(null);
  const [guardian, setGuardian] = useState(false);
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const normalized = normalizeEgyptPhone(phone);
  const uni = UNIVERSITIES.find((u) => u.id === uniId);
  const faculties = useMemo(() => {
    if (!uni) return [];
    return uni.type === "azhar" ? [...FACULTIES.filter((f) => AZHAR_ONLY.has(f.id)), ...FACULTIES.filter((f) => !AZHAR_ONLY.has(f.id))] : FACULTIES.filter((f) => !AZHAR_ONLY.has(f.id));
  }, [uni]);

  const place: StudyPlace | null =
    stage === "uni"
      ? gov && uniId && facultyId ? { kind: "uni", gov, universityId: uniId, facultyId, year } : null
      : stage === "azhar"
        ? azTrackId ? { kind: "school", system: "azhar", trackId: azTrackId } : null
        : trackId ? { kind: "school", system: "thanaweya", trackId } : null;

  const step1ok = name.trim().length > 1 && !!normalized && minor !== null && (!minor || guardian);
  const ok = step1ok && !!place && consent;

  return (
    <main className="welcome">
      <div className="welcome-card onb" style={{ textAlign: "start" }}>
        <Mascot className="mascot" />
        <ol className="flow-steps" aria-label={tr("الخطوات", "Steps")}>
          <li className={step === 1 ? "on" : "done"}><span>{step === 1 ? 1 : "✓"}</span>{tr("بياناتك", "You")}</li>
          <li className={step === 2 ? "on" : ""}><span>2</span>{tr("بتدرس فين", "Where you study")}</li>
        </ol>

        {step === 1 ? (
          <>
            <h1 style={{ textAlign: "center" }}>{tr("أهلًا بيك في توقّع 👋", "Welcome to Tawaqqa 👋")}</h1>
            <p className="muted" style={{ textAlign: "center" }}>{tr("دقيقة واحدة ونظبط المنصة على مقاسك.", "One minute to tailor the platform to you.")}</p>
            <label className="field">
              <span>{tr("اسمك", "Your name")}</span>
              <input className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder={tr("مثلًا: محمد أحمد", "e.g. Mohamed Ahmed")} />
            </label>
            <label className="field">
              <span>{tr("رقم موبايلك (واتساب)", "Mobile (WhatsApp)")}</span>
              <input className="input" dir="ltr" inputMode="tel" autoComplete="tel" placeholder="01xxxxxxxxx" value={phone} onChange={(e) => setPhone(e.target.value)} onBlur={() => setTouched(true)} aria-invalid={touched && !normalized} style={{ textAlign: "left" }} />
              {touched && !normalized && <small style={{ color: "var(--bad)" }}>{t.wa_invalid}</small>}
            </label>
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
                <span>{tr("ولي أمري عارف وموافق إني أستخدم توقّع.", "My parent/guardian knows and agrees.")}</span>
              </label>
            )}
            <button className="btn primary block" disabled={!step1ok} onClick={() => setStep(2)}>{tr("التالي", "Next")}</button>
          </>
        ) : (
          <>
            <h1 style={{ textAlign: "center" }}>{tr("بتدرس فين؟", "Where do you study?")}</h1>
            <div className="choice three">
              <button aria-pressed={stage === "thanaweya"} onClick={() => setStage("thanaweya")}><b>{tr("ثانوي عام", "Secondary")}</b><small>{tr("أولى وتانية وتالتة + البكالوريا", "Grades 1–3 + Baccalaureate")}</small></button>
              <button aria-pressed={stage === "azhar"} onClick={() => setStage("azhar")}><b>{tr("ثانوي أزهري", "Azhar secondary")}</b><small>{tr("علمي وأدبي", "Science & literary")}</small></button>
              <button aria-pressed={stage === "uni"} onClick={() => setStage("uni")}><b>{tr("جامعة", "University")}</b><small>{tr("كل الجامعات والكليات", "Every university & faculty")}</small></button>
            </div>

            {stage === "thanaweya" && (
              <label className="field">
                <span>{tr("الصف والشعبة", "Grade & track")}</span>
                <select className="input" value={trackId} onChange={(e) => setTrackId(e.target.value)}>
                  <option value="">{tr("اختار صفّك", "Choose your grade")}</option>
                  {THANAWEYA_TRACKS.map((x) => <option key={x.id} value={x.id}>{x[lang]}</option>)}
                </select>
              </label>
            )}
            {stage === "azhar" && (
              <label className="field">
                <span>{tr("الصف والشعبة", "Year & track")}</span>
                <select className="input" value={azTrackId} onChange={(e) => setAzTrackId(e.target.value)}>
                  <option value="">{tr("اختار صفّك", "Choose your year")}</option>
                  {AZHAR_TRACKS.map((x) => <option key={x.id} value={x.id}>{x[lang]}</option>)}
                </select>
              </label>
            )}
            {stage === "uni" && (
              <div className="cascade">
                <label className="field">
                  <span><i className="cas-n">1</i> {tr("المحافظة", "Governorate")}</span>
                  <select className="input" value={gov} onChange={(e) => { setGov(e.target.value); setUniId(""); setFacultyId(""); }}>
                    <option value="">{tr("اختار محافظتك", "Choose governorate")}</option>
                    {GOVERNORATES.filter((g) => UNIVERSITIES.some((u) => u.gov === g.id)).map((g) => <option key={g.id} value={g.id}>{g[lang]}</option>)}
                  </select>
                </label>
                <label className={`field ${gov ? "" : "is-locked"}`}>
                  <span><i className="cas-n">2</i> {tr("الجامعة", "University")}</span>
                  <select className="input" value={uniId} disabled={!gov} onChange={(e) => { setUniId(e.target.value); setFacultyId(""); }}>
                    <option value="">{gov ? tr("اختار جامعتك", "Choose university") : tr("اختار المحافظة الأول", "Choose governorate first")}</option>
                    {UNI_GROUPS.map((g) => {
                      const list = UNIVERSITIES.filter((u) => u.type === g.type && u.gov === gov);
                      return list.length ? <optgroup key={g.type} label={g[lang]}>{list.map((u) => <option key={u.id} value={u.id}>{u[lang]}</option>)}</optgroup> : null;
                    })}
                  </select>
                  {gov && <small className="muted">{tr("جامعتك مش هنا؟ ممكن مقرها في محافظة تانية — غيّر المحافظة.", "Not listed? Its main campus may be in another governorate.")}</small>}
                </label>
                <label className={`field ${uni ? "" : "is-locked"}`}>
                  <span><i className="cas-n">3</i> {tr("الكلية", "Faculty")}</span>
                  <select className="input" value={facultyId} disabled={!uni} onChange={(e) => setFacultyId(e.target.value)}>
                    <option value="">{uni ? tr("اختار كليتك", "Choose faculty") : tr("اختار الجامعة الأول", "Choose university first")}</option>
                    {faculties.map((f) => <option key={f.id} value={f.id}>{f[lang]}</option>)}
                  </select>
                </label>
                <div className={`field ${facultyId ? "" : "is-locked"}`}>
                  <span><i className="cas-n">4</i> {tr("الفرقة", "Year")}</span>
                  <div className="seg wrap-seg" role="group">
                    {[1, 2, 3, 4, 5, 6, 7].map((y) => <button key={y} aria-pressed={year === y} disabled={!facultyId} onClick={() => setYear(y)}>{y}</button>)}
                  </div>
                </div>
              </div>
            )}

            <label className="check">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>{t.wa_consent}</span>
            </label>
            {err && <div className="error">{err}</div>}
            <div className="row" style={{ gap: 8 }}>
              <button className="btn" onClick={() => setStep(1)}>{tr("رجوع", "Back")}</button>
              <button
                className="btn primary"
                style={{ flex: 1 }}
                disabled={!ok || busy}
                onClick={async () => {
                  setBusy(true);
                  const e = await onSave({ full_name: name.trim(), whatsapp: normalized!, whatsapp_consent: consent, level: stage === "uni" ? "university" : "thanaweya", track: encodePlace(place!), is_minor: !!minor, guardian_consent: guardian });
                  setBusy(false);
                  setErr(e);
                }}
              >
                {busy ? "…" : tr("ابدأ 🚀", "Start 🚀")}
              </button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
