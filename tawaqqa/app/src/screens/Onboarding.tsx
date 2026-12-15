import { useEffect, useMemo, useRef, useState } from "react";
import { useT } from "../ui/context";
import { normalizeEgyptPhone, type Profile } from "../lib/supabase";
import { FACULTIES, GOVERNORATES, THANAWEYA_TRACKS, UNIVERSITIES, UNI_GROUPS } from "../lib/catalog";
import { AZHAR_TRACKS } from "../lib/subjects";
import { decodePlace, encodePlace, type StudyPlace } from "../lib/studentProfile";
import { GOAL_PRESETS, PASS_TARGET, PATHS, clampGoal, goalLabel, lastGoal, lastPath, type StudyPath } from "../lib/goal";
import "./onboarding.css";
import { trackVisit } from "../lib/track";
import { phoneOfAlias } from "../lib/phoneLogin";

/**
 * «أبسط»: two steps (who you are → where you study). The goal is asked once on the upload screen (StartGate
 * already asks it when none is saved), so the third step was a repeat before the student saw anything.
 * false = the old three steps, unchanged.
 */
export const SHORT_ONBOARDING = true;

const AZHAR_ONLY = new Set(["usul", "sharia_law", "islamic", "arabic_lang", "dawa", "quran"]);

export interface OnboardingData {
  full_name: string;
  whatsapp: string | null;
  whatsapp_consent: boolean;
  level: "thanaweya" | "university";
  track: string;
  is_minor: boolean;
  guardian_consent: boolean;
  /** The score the student is aiming for (percent); null with SHORT_ONBOARDING (asked on the upload screen). */
  goal: number | null;
  /** «طريقك»: get through it (pass) or understand and score high. */
  path: StudyPath | null;
}

type Step = 0 | 1 | 2;

/**
 * First sign-in, in three short steps: who you are → where you study (with your governorate) →
 * your goal. A live student card fills in as you type, so the student sees Tawaqqa getting to know them.
 * Everything after this is personalised, and the student is never asked again.
 */
export function Onboarding({ profile, onSave, initialStep = 0 }: { profile: Profile; onSave: (p: OnboardingData) => Promise<string | null>; /** dev screenshot harness only */ initialStep?: Step }) {
  const { t, lang } = useT();
  const ar = lang === "ar";
  const tr = (a: string, e: string) => (ar ? a : e);
  const prev = decodePlace(profile.track);
  const [step, setStep] = useState<Step>(initialStep);
  const [name, setName] = useState(profile.full_name ?? "");
  const [phone, setPhone] = useState((profile.whatsapp ?? phoneOfAlias((profile as { email?: string | null }).email) ?? "").replace(/^\+20/, "0"));
  const [touched, setTouched] = useState(false);
  const [stage, setStage] = useState<"thanaweya" | "azhar" | "uni">(prev?.kind === "uni" ? "uni" : prev?.kind === "school" && prev.system === "azhar" ? "azhar" : "thanaweya");
  const [gov, setGov] = useState(prev?.kind === "uni" ? prev.gov : prev?.kind === "school" ? prev.gov ?? "" : "");
  const [uniId, setUniId] = useState(prev?.kind === "uni" ? prev.universityId : "");
  const [facultyId, setFacultyId] = useState(prev?.kind === "uni" ? prev.facultyId : "");
  const [year, setYear] = useState(prev?.kind === "uni" ? prev.year : 1);
  const [trackId, setTrackId] = useState(prev?.kind === "school" && prev.system === "thanaweya" ? prev.trackId : "");
  const [azTrackId, setAzTrackId] = useState(prev?.kind === "school" && prev.system === "azhar" ? prev.trackId : "");
  const [minor, setMinor] = useState<boolean | null>(null);
  const [guardian, setGuardian] = useState(false);
  const [goal, setGoal] = useState<number | null>(() => lastGoal()?.target ?? null);
  const [custom, setCustom] = useState(false);
  const [path, setPath] = useState<StudyPath | null>(() => lastPath());
  const [consent, setConsent] = useState(false);
  const [nudge, setNudge] = useState(false);
  const consentRef = useRef<HTMLLabelElement>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); trackVisit(`ob_${step}`); }, [step]);

  const normalized = normalizeEgyptPhone(phone);
  const uni = UNIVERSITIES.find((u) => u.id === uniId);
  const faculties = useMemo(() => {
    if (!uni) return [];
    return uni.type === "azhar" ? [...FACULTIES.filter((f) => AZHAR_ONLY.has(f.id)), ...FACULTIES.filter((f) => !AZHAR_ONLY.has(f.id))] : FACULTIES.filter((f) => !AZHAR_ONLY.has(f.id));
  }, [uni]);
  const govs = stage === "uni" ? GOVERNORATES.filter((g) => UNIVERSITIES.some((u) => u.gov === g.id)) : GOVERNORATES;

  const place: StudyPlace | null =
    stage === "uni"
      ? gov && uniId && facultyId ? { kind: "uni", gov, universityId: uniId, facultyId, year } : null
      : stage === "azhar"
        ? azTrackId && gov ? { kind: "school", system: "azhar", trackId: azTrackId, gov } : null
        : trackId && gov ? { kind: "school", system: "thanaweya", trackId, gov } : null;

  const first = name.trim().split(/\s+/)[0] ?? "";
  // The phone is optional (asked again only when paying); if typed, it must be a real Egyptian number.
  const phoneOk = !phone.trim() || !!normalized;
  const ok0 = name.trim().length > 1 && phoneOk && minor !== null && (!minor || guardian);
  const ok1 = !!place;
  // The pass/understand choice is a UNIVERSITY decision. Secondary students (عام، بكالوريا، أزهري) all study
  // for the مجموع: they pick a score, and the path follows from it (no «أعدّي وأخلص» wording for them).
  const isUni = stage === "uni";
  const effPath: StudyPath | null = isUni ? path : goal === null ? null : goal >= 75 ? "understand" : "pass";
  const ok2 = effPath !== null && goal !== null && consent;
  const missing0 = name.trim().length < 2 ? tr("اكتب اسمك.", "Type your name.") : !phoneOk ? tr("الرقم مش مظبوط. اكتب رقم مصري صحيح (01…) أو سيبه فاضي.", "Enter a valid Egyptian mobile (01…) or leave it empty.") : minor === null ? tr("اختار سنّك.", "Choose your age.") : minor && !guardian ? tr("لازم موافقة ولي الأمر.", "Guardian consent is needed.") : null;
  const missing1 = !gov ? tr("اختار محافظتك.", "Choose your governorate.") : stage === "uni" ? (!uniId ? tr("اختار جامعتك.", "Choose your university.") : !facultyId ? tr("اختار كليتك.", "Choose your faculty.") : null) : !(stage === "azhar" ? azTrackId : trackId) ? tr("اختار صفّك وشعبتك.", "Choose your grade and track.") : null;
  const missing2 = isUni && path === null ? tr("اختار طريقك.", "Pick your path.") : goal === null ? tr("اختار هدفك.", "Pick your goal.") : !consent ? tr("وافق على التواصل بخصوص حسابك.", "Agree to account contact.") : null;

  const stageLabel = stage === "uni" ? tr("جامعة", "University") : stage === "azhar" ? tr("ثانوي أزهري", "Azhar secondary") : tr("ثانوي عام", "Secondary");
  const where = stage === "uni"
    ? [FACULTIES.find((f) => f.id === facultyId)?.[lang], uni?.[lang], facultyId ? tr(`الفرقة ${year}`, `Year ${year}`) : ""].filter(Boolean).join(" · ")
    : (stage === "azhar" ? AZHAR_TRACKS : THANAWEYA_TRACKS).find((x) => x.id === (stage === "azhar" ? azTrackId : trackId))?.[lang] ?? "";
  const govLabel = GOVERNORATES.find((g) => g.id === gov)?.[lang] ?? "";

  const steps = SHORT_ONBOARDING ? [tr("إنت مين؟", "Who are you?"), tr("بتدرس فين؟", "Where do you study?")] : [tr("إنت مين؟", "Who are you?"), tr("بتدرس فين؟", "Where do you study?"), tr("هدفك إيه؟", "Your goal")];
  const of = steps.length;
  const next = () => setStep((s) => (Math.min(of - 1, s + 1) as Step));
  const okShort = ok0 && ok1 && consent;

  async function save() {
    if (!ok0 || !ok1 || !(SHORT_ONBOARDING ? consent : ok2) || busy) return;
    setBusy(true);
    let e: string | null = null;
    try { e = await onSave({ full_name: name.trim(), whatsapp: normalized ?? null, whatsapp_consent: consent, level: stage === "uni" ? "university" : "thanaweya", track: encodePlace(place!), is_minor: !!minor, guardian_consent: guardian, goal: SHORT_ONBOARDING ? goal : goal!, path: SHORT_ONBOARDING ? effPath : effPath! });
    } catch {
      e = tr("النت ضعيف شوية. دوس تاني.", "Weak connection. Tap again.");
    }
    setBusy(false);
    setErr(e);
  }

  return (
    <main className="ob">
      <aside className="ob-rail">
        <span className="ob-brand">توقّع</span>
        <div className="ob-progress" aria-hidden><i style={{ width: `${((step + 1) / of) * 100}%` }} /></div>
        <ol className="ob-steps" aria-label={tr("الخطوات", "Steps")}>
          {steps.map((label, i) => (
            <li key={label} data-state={i < step ? "done" : i === step ? "current" : "next"} aria-current={i === step ? "step" : undefined}>
              <span aria-hidden>{i < step ? "✓" : i + 1}</span><b>{label}</b>
            </li>
          ))}
        </ol>
        <div className="ob-card" aria-label={tr("بطاقتك في توقّع", "Your Tawaqqa card")}>
          <div className="ob-card-top">
            <span className="ob-avatar" aria-hidden>{first ? first[0] : "؟"}</span>
            <div>
              <b dir="auto">{name.trim() || tr("اسمك هنا", "Your name")}</b>
              {/* No number typed: don't show a masked one as if it were saved (the phone is optional). */}
              <small dir={normalized ? "ltr" : undefined}>{normalized ? normalized.replace(/^\+20(\d{2})\d{5}(\d{3})$/, "0$1•••••$2") : tr("📱 الرقم اختياري", "📱 Phone optional")}</small>
            </div>
          </div>
          <dl>
            <div><dt>🎓</dt><dd>{where || stageLabel}</dd></div>
            <div><dt>📍</dt><dd>{govLabel || tr("محافظتك", "Governorate")}</dd></div>
            {!SHORT_ONBOARDING && <div><dt>🎯</dt><dd>{goal !== null ? goalLabel(goal, ar) : tr("هدفك", "Your goal")}</dd></div>}
          </dl>
          <span className="ob-card-shine" aria-hidden />
        </div>
        <p className="ob-why">{tr("كل اللي هتشوفه بعد كده — المواد، أسلوب الأسئلة، الخطة، والمساعد — متظبط على البطاقة دي.", "Everything after this — subjects, question style, plan and assistant — is tuned to this card.")}</p>
      </aside>

      <section className="ob-panel" key={step}>
        {step === 0 && (
          <form className="ob-form" onSubmit={(e) => { e.preventDefault(); if (ok0) { setNudge(false); next(); } else setNudge(true); }}>
            <span className="ob-kicker">{tr(`الخطوة 1 من ${of}`, `Step 1 of ${of}`)}</span>
            <h1 ref={heading} tabIndex={-1}>{first ? tr(`أهلًا يا ${first} 👋`, `Hi ${first} 👋`) : tr("أهلًا بيك في توقّع 👋", "Welcome to Tawaqqa 👋")}</h1>
            <p className="ob-lead">{tr("دقيقة واحدة ونظبط المنصة على مقاسك إنت.", "One minute to tailor Tawaqqa to you.")}</p>
            <label className="ob-field">
              <span>{tr("اسمك", "Your name")}</span>
              <input className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder={tr("مثلًا: محمد أحمد", "e.g. Mohamed Ahmed")} />
            </label>
            <label className="ob-field">
              <span>{tr("رقم موبايلك (اختياري)", "Mobile number (optional)")}</span>
              <div className="ob-phone" dir="ltr">
                <span aria-hidden>🇪🇬 +20</span>
                <input className="input" inputMode="tel" autoComplete="tel" placeholder="01xxxxxxxxx" value={phone} onChange={(e) => setPhone(e.target.value)} onBlur={() => setTouched(true)} aria-invalid={touched && !phoneOk} />
                {normalized && <i aria-label={tr("رقم صحيح", "valid")}>✓</i>}
              </div>
              {touched && !phoneOk ? <small className="ob-bad">{t.wa_invalid}</small> : <small className="ob-hint">{tr("تقدر تسيبه فاضي. لو كتبته: للدعم وتأكيد الاشتراك بس، مش هنبعتلك إعلانات.", "You can leave it empty. If you add it: support and subscription only, no ads.")}</small>}
            </label>
            <div className="ob-field">
              <span>{tr("سنّك", "Your age")}</span>
              <div className="ob-seg" role="radiogroup">
                <button type="button" role="radio" aria-checked={minor === true} onClick={() => setMinor(true)}>{tr("أقل من 18", "Under 18")}</button>
                <button type="button" role="radio" aria-checked={minor === false} onClick={() => setMinor(false)}>{tr("18 أو أكتر", "18 or older")}</button>
              </div>
            </div>
            {minor && (
              <label className={`check ob-check ${nudge && !guardian ? "ob-nudge" : ""}`}>
                <input type="checkbox" checked={guardian} onChange={(e) => setGuardian(e.target.checked)} />
                <span>{tr("ولي أمري عارف وموافق إني أستخدم توقّع.", "My parent/guardian knows and agrees.")}</span>
              </label>
            )}
            <div className="ob-actions">
              <button className="btn primary ob-next ob-go" type="submit" aria-disabled={!ok0}>{tr("كمّل ←", "Continue →")}</button>
            </div>
            {missing0 && <p className="ob-missing" role="status">{nudge ? "👆 " : ""}{missing0}</p>}
          </form>
        )}

        {step === 1 && (
          <div className="ob-form">
            <span className="ob-kicker">{tr(`الخطوة 2 من ${of}`, `Step 2 of ${of}`)}</span>
            <h1 ref={heading} tabIndex={-1}>{tr("بتدرس فين؟", "Where do you study?")}</h1>
            <p className="ob-lead">{tr("عشان نجيبلك مواد سنتك، وأسلوب امتحاناتك، ومكتبة كليتك.", "So we bring your year's subjects, your exam style and your faculty's library.")}</p>
            <div className="ob-stages" role="radiogroup">
              {([["thanaweya", "🏫", tr("ثانوي عام", "Secondary"), tr("أولى وتانية وتالتة + البكالوريا", "Grades 1–3 + Baccalaureate")], ["azhar", "🕌", tr("ثانوي أزهري", "Azhar secondary"), tr("علمي وأدبي", "Science & literary")], ["uni", "🎓", tr("جامعة", "University"), tr("كل الجامعات والكليات", "Every university & faculty")]] as const).map(([id, icon, label, sub]) => (
                <button key={id} type="button" role="radio" aria-checked={stage === id} onClick={() => { setStage(id); if (id === "uni" && gov && !UNIVERSITIES.some((u) => u.gov === gov)) setGov(""); }}>
                  <span aria-hidden>{icon}</span><b>{label}</b><small>{sub}</small>
                </button>
              ))}
            </div>
            <label className="ob-field">
              <span>📍 {tr("محافظتك", "Your governorate")}</span>
              <select className="input" value={gov} onChange={(e) => { setGov(e.target.value); setUniId(""); setFacultyId(""); }}>
                <option value="">{tr("اختار محافظتك", "Choose your governorate")}</option>
                {govs.map((g) => <option key={g.id} value={g.id}>{g[lang]}</option>)}
              </select>
            </label>
            {stage !== "uni" && (
              <label className="ob-field">
                <span>📚 {tr("الصف والشعبة", "Grade & track")}</span>
                <select className="input" value={stage === "azhar" ? azTrackId : trackId} onChange={(e) => (stage === "azhar" ? setAzTrackId : setTrackId)(e.target.value)}>
                  <option value="">{tr("اختار صفّك", "Choose your grade")}</option>
                  {(stage === "azhar" ? AZHAR_TRACKS : THANAWEYA_TRACKS).map((x) => <option key={x.id} value={x.id}>{x[lang]}</option>)}
                </select>
              </label>
            )}
            {stage === "uni" && (
              <>
                <label className={`ob-field ${gov ? "" : "is-locked"}`}>
                  <span>🏛️ {tr("الجامعة", "University")}</span>
                  <select className="input" value={uniId} disabled={!gov} onChange={(e) => { setUniId(e.target.value); setFacultyId(""); }}>
                    <option value="">{gov ? tr("اختار جامعتك", "Choose university") : tr("اختار المحافظة الأول", "Choose governorate first")}</option>
                    {UNI_GROUPS.map((g) => {
                      const list = UNIVERSITIES.filter((u) => u.type === g.type && u.gov === gov);
                      return list.length ? <optgroup key={g.type} label={g[lang]}>{list.map((u) => <option key={u.id} value={u.id}>{u[lang]}</option>)}</optgroup> : null;
                    })}
                  </select>
                  {gov && <small className="ob-hint">{tr("جامعتك مش هنا؟ ممكن مقرها في محافظة تانية — غيّر المحافظة.", "Not listed? Its main campus may be in another governorate.")}</small>}
                </label>
                <label className={`ob-field ${uni ? "" : "is-locked"}`}>
                  <span>🎓 {tr("الكلية", "Faculty")}</span>
                  <select className="input" value={facultyId} disabled={!uni} onChange={(e) => setFacultyId(e.target.value)}>
                    <option value="">{uni ? tr("اختار كليتك", "Choose faculty") : tr("اختار الجامعة الأول", "Choose university first")}</option>
                    {faculties.map((f) => <option key={f.id} value={f.id}>{f[lang]}</option>)}
                  </select>
                </label>
                <div className={`ob-field ${facultyId ? "" : "is-locked"}`}>
                  <span>{tr("الفرقة", "Year")}</span>
                  <div className="ob-years" role="radiogroup">
                    {[1, 2, 3, 4, 5, 6, 7].map((y) => <button key={y} type="button" role="radio" aria-checked={year === y} disabled={!facultyId} onClick={() => setYear(y)}>{y}</button>)}
                  </div>
                </div>
              </>
            )}
            {SHORT_ONBOARDING ? (
              <>
                <label className={`check ob-check ${nudge && ok1 && !consent ? "ob-nudge" : ""}`} ref={consentRef}>
                  <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                  <span>{t.wa_consent}</span>
                </label>
                {err && <div className="error" role="alert">{err}</div>}
                <div className="ob-actions">
                  <button className="btn" type="button" onClick={() => setStep(0)}>{tr("رجوع", "Back")}</button>
                  <button className="btn primary ob-go" type="button" aria-disabled={!okShort} disabled={busy} onClick={() => {
                    if (okShort) return save();
                    setNudge(true);
                    if (ok1 && !consent) consentRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
                  }}>{busy ? "…" : tr("🚀 يلا نبدأ", "🚀 Let's start")}</button>
                </div>
                {(missing1 ?? (!consent ? tr("علّم على «موافق» فوق الزرار.", "Tick the agreement above the button.") : null)) && <p className="ob-missing" role="status">{nudge ? "👆 " : ""}{missing1 ?? tr("علّم على «موافق» فوق الزرار.", "Tick the agreement above the button.")}</p>}
              </>
            ) : (
              <>
                <div className="ob-actions">
                  <button className="btn" type="button" onClick={() => setStep(0)}>{tr("رجوع", "Back")}</button>
                  <button className="btn primary ob-next ob-go" type="button" aria-disabled={!ok1} onClick={() => { if (ok1) { setNudge(false); next(); } else setNudge(true); }}>{tr("كمّل ←", "Continue →")}</button>
                </div>
                {missing1 && <p className="ob-missing" role="status">{nudge ? "👆 " : ""}{missing1}</p>}
              </>
            )}
          </div>
        )}

        {step === 2 && !SHORT_ONBOARDING && (
          <div className="ob-form">
            <span className="ob-kicker">{tr("الخطوة 3 من 3", "Step 3 of 3")}</span>
            <h1 ref={heading} tabIndex={-1}>{isUni ? tr(`عايز إيه من موادك${first ? ` يا ${first}` : ""}؟ 🎯`, `What do you want from your courses${first ? `, ${first}` : ""}? 🎯`) : tr(`عايز تجيب كام في المجموع${first ? ` يا ${first}` : ""}؟ 🎯`, `What total are you aiming for${first ? `, ${first}` : ""}? 🎯`)}</h1>
            <p className="ob-lead">{isUni ? tr("اختار طريقك: كل حاجة بعد كده (الترتيب، الشرح، الأسئلة والخطة) هتمشي عليه. تقدر تغيّره في أي وقت.", "Pick your path: ordering, explanations, questions and the plan all follow it. Change it any time.") : tr("هدفك هو البوصلة: توقّع بيرتّب الدروس والخطة والمراجعة عشان توصله. تقدر تغيّره بعدين.", "Your target is the compass: lessons, plan and revision are built around it. Change it later.")}</p>
            {isUni && <div className="ob-paths" role="radiogroup" aria-label={tr("طريقك", "Your path")}>
              {PATHS.map((p) => (
                <button key={p.id} type="button" role="radio" className={`ob-path ${p.id}`} aria-checked={path === p.id} onClick={() => { setPath(p.id); if (p.id === "pass") { setCustom(false); setGoal(PASS_TARGET); } else if (goal === null || goal <= PASS_TARGET) setGoal(null); }}>
                  <span className="ob-path-icon" aria-hidden>{p.icon}</span>
                  <b>{ar ? p.ar[0] : p.en[0]}</b>
                  <small>{ar ? p.ar[1] : p.en[1]}</small>
                </button>
              ))}
            </div>}
            {isUni && path === "understand" && <p className="ob-lead" style={{ marginTop: 6 }}>{tr("وعايز تجيب كام؟", "And what score are you aiming for?")}</p>}
            {(!isUni || path === "understand") && <div className="ob-goals" role="radiogroup">
              {GOAL_PRESETS.filter((g) => !isUni || g.target > PASS_TARGET).map((g, i) => (
                <button key={g.target} type="button" role="radio" style={{ ["--i" as string]: i }} aria-checked={!custom && goal === g.target} onClick={() => { setCustom(false); setGoal(g.target); }}>
                  <span aria-hidden>{g.icon}</span><b>{ar ? g.ar : g.en}</b><small dir="ltr">{g.target === 95 ? "95%+" : `${g.target}%`}</small>
                </button>
              ))}
              <button type="button" role="radio" style={{ ["--i" as string]: 5 }} aria-checked={custom} onClick={() => { setCustom(true); setGoal((v) => v ?? 80); }}>
                <span aria-hidden>✏️</span><b>{tr("رقم تاني", "Other")}</b><small>{tr("حدده إنت", "Your number")}</small>
              </button>
            </div>}
            {(!isUni || path === "understand") && custom && (
              <label className="ob-custom">
                <span>{tr("عايز تجيب كام في المية؟", "What percent?")}</span>
                <input type="range" min={50} max={100} step={1} value={goal ?? 80} onChange={(e) => setGoal(clampGoal(Number(e.target.value)))} />
                <b dir="ltr">{goal ?? 80}%</b>
              </label>
            )}
            {isUni && path === "pass" && <p className="ob-goal-note">🟢 {tr("تمام: هنرتّبلك أقل دروس تذاكرها بالترتيب، والأسئلة اللي بتتكرر بإجاباتها. ومفيش حد يقدر يضمن درجة — إحنا بنرتّب المذاكرة صح.", "Got it: the fewest lessons in order, with the repeated questions answered. No one can guarantee a mark — we order your study right.")}</p>}
            {isUni && path === "understand" && goal !== null && <p className="ob-goal-note">🔵 {tr(`تمام! هنشرحلك من الصفر ونبني كل حاجة عشان توصل لـ ${goal}%.`, `Great — we'll teach from scratch and build everything toward ${goal}%.`)}</p>}
            {!isUni && goal !== null && <p className="ob-goal-note">✨ {tr(`تمام! هنبني الخطة والمراجعة عشان توصل لـ ${goal}% — ومفيش حد يقدر يضمن درجة، إحنا بنرتّب مذاكرتك صح.`, `Great — plan and revision built toward ${goal}%. No one can guarantee a mark; we order your study right.`)}</p>}
            <label className={`check ob-check ${nudge && !consent ? "ob-nudge" : ""}`} ref={consentRef}>
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>{t.wa_consent}</span>
            </label>
            {err && <div className="error" role="alert">{err}</div>}
            <div className="ob-actions">
              <button className="btn" type="button" onClick={() => setStep(1)}>{tr("رجوع", "Back")}</button>
              <button className="btn primary ob-go" type="button" aria-disabled={!ok2} disabled={busy} onClick={() => {
                // Never a dead button: tapping it shows exactly what is missing.
                if (ok2) return save();
                setNudge(true);
                if (!consent && effPath !== null && goal !== null) consentRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
              }}>{busy ? "…" : tr("🚀 يلا نبدأ", "🚀 Let's start")}</button>
            </div>
            {missing2 && <p className="ob-missing" role="status">{nudge ? "👆 " : ""}{missing2}</p>}
          </div>
        )}
      </section>
    </main>
  );
}
