import { TutorStart, type StudyDraft } from "./TutorStart";
import { useEffect, useState, type ReactNode } from "react";
import { perDay } from "../lib/paywall";
import { cloud } from "../lib/supabase";
import { GoogleButton } from "../ui/GoogleButton";
import { EmailLogin } from "../ui/EmailLogin";
import { GOOGLE_LOGIN, PLAN, SUPPORT_WHATSAPP, waLink } from "../lib/config";
import { testimonials } from "../lib/cloudData";
import { FACULTIES, UNIVERSITIES } from "../lib/catalog";
import { subjectsFor } from "../lib/subjects";
import { ChaosToOrder, PlanBuilder, UniMarquee, VsChatGPT, useReveal, useSpotlight } from "./LandingMotion";
import { useCountUp } from "../ui/motion";
import { Player } from "./landing/Player";
import { useCycle, useMagnets, usePointerVars, useScrollProgress, useTilt } from "./landing/fx";
import { IconLogo } from "../ui/icons";
import { useT } from "../ui/context";
import type { Lang } from "../lib/types";
import "./landing/landing.css";

type Stage = "school" | "azhar" | "uni";
type HeroTab = "film" | "try";
const STAGE_KEY = "tawaqqa.landingStage";

/** Small line icons (stroke = currentColor) — no emoji as UI. */
const I = {
  map: <path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Zm0 0v14m6-12v14" />,
  plan: <path d="M8 3v3m8-3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm4 8 2 2 4-4" />,
  exam: <path d="M9 4h6m-6 0a2 2 0 0 0-2 2v0h10v0a2 2 0 0 0-2-2M7 6H5v15h14V6h-2M9 12l2 2 4-4M9 17h6" />,
  tutor: <path d="M4 5h16v11H8l-4 4V5Zm4 5h8M8 13h5" />,
  studio: <path d="M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Zm-7 8a7 7 0 0 0 14 0M12 18v3" />,
  scan: <path d="M4 8V5a1 1 0 0 1 1-1h3m8 0h3a1 1 0 0 1 1 1v3m0 8v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10" />,
  bell: <path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4l2-2Zm4 4h4" />,
  library: <path d="M5 4h4v16H5zM10 4h4v16h-4zM15.5 5.2l3.8-1 3.2 15.6-3.8 1z" />,
  shield: <path d="M12 3 5 6v6c0 4.5 3 7.7 7 9 4-1.3 7-4.5 7-9V6l-7-3Zm-3 9 2 2 4-4" />,
  check: <path d="m5 12 4 4 10-10" />,
  play: <path d="M8 5v14l11-7z" />,
  spark: <path d="M12 3v4m0 10v4M3 12h4m10 0h4M6 6l2.5 2.5m7 7L18 18M6 18l2.5-2.5m7-7L18 6" />,
  upload: <path d="M12 16V4m0 0-4 4m4-4 4 4M5 14v5h14v-5" />,
};
const Ico = ({ d, size = 22 }: { d: ReactNode; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>
);

/** Hand-drawn marker strokes (Excalidraw-style wobbly paths) that draw themselves in. */
const Scribble = ({ kind }: { kind: "under" | "circle" }) =>
  kind === "under" ? (
    <svg className="nx-scribble under" viewBox="0 0 300 24" preserveAspectRatio="none" aria-hidden>
      <path d="M4 15c40-7 92-10 148-8 52 2 96 4 144-3M28 20c60-5 140-6 236-2" />
    </svg>
  ) : (
    <svg className="nx-scribble circle" viewBox="0 0 300 110" preserveAspectRatio="none" aria-hidden>
      <path d="M258 22C214 6 120 4 62 16 18 26 2 52 14 76c14 26 82 32 150 28 64-4 124-18 128-46 4-24-34-40-92-44" />
    </svg>
  );

export function Landing({ onLang, onLocalStart, onStudy }: { onLang: (l: Lang) => void; onLocalStart: (name: string) => void; onStudy: (draft: StudyDraft | null) => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const tr = (a: string, e: string) => (ar ? a : e);
  const [name, setName] = useState("");
  const [sheet, setSheet] = useState(false);
  const [faculty, setFaculty] = useState("");
  const [tab, setTab] = useState<HeroTab>("film");
  const [stage, setStage] = useState<Stage>(() => {
    try {
      return (localStorage.getItem(STAGE_KEY) as Stage) || "school";
    } catch {
      return "school";
    }
  });
  const [quotes, setQuotes] = useState<Awaited<ReturnType<typeof testimonials>>>([]);
  useEffect(() => {
    testimonials().then(setQuotes).catch(() => {});
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(STAGE_KEY, stage);
    } catch {
      /* private mode */
    }
  }, [stage]);
  const closeSheet = () => { onStudy(null); setSheet(false); };
  useEffect(() => {
    if (!sheet) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { onStudy(null); setSheet(false); } };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [sheet, onStudy]);

  useReveal();
  useCountUp();
  useMagnets();
  const heroRef = useSpotlight<HTMLElement>();
  const [navRef, scrolled] = useScrollProgress<HTMLElement>();
  const bentoRef = usePointerVars<HTMLDivElement>();
  const stageRef = useTilt<HTMLDivElement>(5);
  const start = () => { onStudy(null); setSheet(true); };

  const words = ar ? ["ملزمتك", "محاضرتك", "امتحانات دكتورك", "تسجيل الحصة"] : ["handout", "lecture", "teacher's past exams", "class recording"];
  const w = useCycle(words.length, 2200);

  const stages: { id: Stage; title: string; sub: string }[] = [
    { id: "school", title: tr("ثانوي عام", "Secondary"), sub: tr("أولى · تانية · تالتة · بكالوريا", "Grades 1–3 · Baccalaureate") },
    { id: "azhar", title: tr("أزهري", "Azhar"), sub: tr("علمي · أدبي", "Science · Literary") },
    { id: "uni", title: tr("جامعة", "University"), sub: tr(`${UNIVERSITIES.length} جامعة · كل الكليات`, `${UNIVERSITIES.length} universities · every faculty`) },
  ];
  const cur = stages.find((s) => s.id === stage)!;
  const stageLine = stage === "school"
    ? tr("الـ 30 يوم الأخيرة؟ اعرف تبدأ بإيه النهارده.", "Last 30 days? Know what to start with today.")
    : stage === "azhar"
      ? tr("المنهج تقيل؟ خده حتة حتة وبالترتيب.", "Heavy syllabus? Take it piece by piece, in order.")
      : tr("الميدترم بعد أسبوع؟ 3 ساعات على الأهم أحسن من ليلة على كله.", "Midterm next week? 3 hours on what matters beats a night on everything.");

  const services: { icon: ReactNode; t: string; d: string; cls?: string; visual?: ReactNode }[] = [
    {
      icon: I.map, cls: "wide hot",
      t: tr("خريطة الأهم", "What matters most"),
      d: tr("كل مواضيع المادة مرتبة حسب احتمال إنها تيجي — من امتحانات مدرسك أو دكتورك أنت، ومعاها السبب.", "Every topic ranked by how likely it is to come — from your own teacher's past exams, with the reason."),
      visual: (
        <div className="nx-mini-bars" aria-hidden>
          {[91, 78, 64, 47, 29].map((v, i) => <i key={v} style={{ ["--v" as string]: `${v}%`, ["--i" as string]: i }} />)}
        </div>
      ),
    },
    { icon: I.studio, cls: "tall", t: tr("استوديو المحاضرة", "Lecture studio"), d: tr("PDF أو تسجيل ← ملخص، خريطة ذهنية، اختبار، وبودكاست بالمصري تسمعه في المواصلات.", "PDF or recording → notes, mind map, quiz and a podcast for the commute."), visual: <div className="nx-wave" aria-hidden>{[...Array(22).keys()].map((i) => <i key={i} style={{ ["--i" as string]: i }} />)}</div> },
    { icon: I.plan, t: tr("خطة يوم بيوم", "A day-by-day plan"), d: tr("بتغطي المنهج كله وبتبدأ بالأهم، ومتظبطة على ميعاد امتحانك.", "Covers everything, most important first, fitted to your exam date.") },
    { icon: I.exam, t: tr("امتحان تجريبي", "Mock exams"), d: tr("بأسلوب الممتحن، وبابل شيت بالوقت، وبيتصحح فورًا.", "In the examiner's style, timed bubble sheet, graded instantly.") },
    { icon: I.tutor, cls: "wide", t: tr("اسأل توقّع", "Ask Tawaqqa"), d: tr("مدرّس بيشرح من ملزمتك أنت، بالعامية، في أي وقت.", "A tutor that explains from your own material, any time.") },
    { icon: I.scan, t: tr("صوّرها وخلاص", "Snap & clean"), d: tr("الشيت المصوّر يطلع ملف نضيف جاهز للطباعة.", "Photographed sheets become clean printable notes.") },
    { icon: I.bell, t: tr("الجدول والتذكيرات", "Schedule & reminders"), d: tr("عدّاد لكل امتحان وتذكير قبل كل محاضرة.", "A countdown for every exam and a reminder before every lecture.") },
    { icon: I.library, cls: "wide", t: tr("مكتبة المادة", "Course library"), d: tr("دوّر على محاضرات وامتحانات قديمة حسب جامعتك وكليتك والملفات المتاحة.", "Search available lectures and past exams by university and faculty.") },
  ];

  const steps: { icon: ReactNode; t: string; d: string }[] = [
    { icon: I.upload, t: tr("صوّر أو ارفع", "Snap or upload"), d: tr("الملزمة، المحاضرة، أو امتحانات السنين اللي فاتت — صور أو PDF أو تسجيل صوت.", "Handouts, lectures or past exams — photos, PDF or audio.") },
    { icon: I.spark, t: tr("توقّع يرتّب", "Tawaqqa ranks"), d: tr("في دقايق بيطلعلك المواضيع مرتبة من الأهم للأقل، بأسلوب ممتحنك.", "In minutes: topics ranked from most to least likely, in your examiner's style.") },
    { icon: I.plan, t: tr("ذاكر بخطة", "Study with a plan"), d: tr("خطة يوم بيوم لحد الامتحان، وامتحان تجريبي، ومدرّس يرد عليك 24 ساعة.", "A daily plan to exam day, mock exams and a tutor around the clock.") },
  ];

  const faq = [
    [tr("هل الأسئلة دي هتيجي في الامتحان؟", "Will these questions come in the exam?"), tr("محدش يقدر يضمن ده. إحنا بنرتب المواضيع حسب تكرارها في امتحانات مدرسك القديمة واهتمامه في المحاضرات. النسب بين 5% و95% وعمرها ما بتوصل 100%.", "No one can guarantee that. We rank topics by how often they appeared in your teacher's past exams and how much they were emphasised. Probabilities stay between 5% and 95%.")],
    [tr("ليه توقّع مش غش؟", "Why isn't Tawaqqa cheating?"), tr("مفيش عندنا ولا هيبقى عندنا أي امتحان لسه ما اتعملش — بنحلل بس الامتحانات القديمة اللي إنت بترفعها، بالظبط زي ما المدرس الشاطر بيعمل في المراجعة النهائية. الخطة بتغطي المنهج كله، وأدوات الحل بتقف تلقائيًا وقت امتحانات الثانوية العامة الرسمية.", "We never have any upcoming exam — we only analyse past papers you upload, like a good teacher's final review. The plan covers the whole syllabus, and solving tools pause during official exam hours.")],
    [tr("ده تسريب امتحانات؟", "Is this exam leaking?"), tr("لأ خالص. مفيش عندنا ولا هيبقى عندنا أي امتحان لسه ما اتعملش. بنحلل بس الامتحانات القديمة اللي إنت بترفعها. وأي محتوى مسرّب بيتمسح والحساب بيتقفل.", "Absolutely not. We never have any upcoming exam — we only analyse past papers you upload. Leaked content is removed and the account closed.")],
    [tr("ملفاتي بيشوفها مين؟", "Who sees my files?"), tr("إنت بس. الملفات بتتبعت لمزوّد الذكاء الاصطناعي (Google Gemini) عشان تتحلل، وبتتمسح من عندنا بعدها، ومش بنبيعها ولا بنشاركها مع أي حد. التفاصيل في سياسة الخصوصية.", "Only you. Files go to our AI provider (Google Gemini) for analysis and are then deleted from our side; never sold or shared. Details in the privacy policy.")],
    [tr("ينفع يغني عن الدرس أو المدرس؟", "Does it replace my teacher?"), tr("لأ. توقّع بيخليك تستفيد من درسك أكتر وتذاكر بترتيب. المدرس هو الأساس، وإحنا بنرتبلك مذاكرتك.", "No. It helps you get more out of your lessons and study in order.")],
    [tr("لو الذكاء الاصطناعي غلط؟", "What if the AI is wrong?"), tr("كل إجابة بتقولك جاية من أنهي موضوع في مادتك عشان تراجعها، وفي زرار «الإجابة دي غلط» على كل رد بنراجعه بنفسنا.", "Every answer names the topic it came from, and every reply has a \"this is wrong\" button we review.")],
    [tr("ابني/بنتي تحت 18 سنة، ده آمن؟", "My child is under 18 — is it safe?"), tr("التسجيل لأقل من 18 بيتطلب موافقة ولي الأمر، ومفيش إعلانات، ورقم الواتساب للدعم بس. وتقدر تطلب مسح البيانات في أي وقت.", "Under-18 sign-up requires guardian consent, there are no ads, WhatsApp is for support only, and data can be deleted anytime.")],
    [tr("الدفع إزاي؟ وآمن؟", "How do I pay? Is it safe?"), tr(`${PLAN.egp} جنيه مرة واحدة للترم كله، فودافون كاش أو InstaPay على الرقم الرسمي الظاهر جوه المنصة بس، وترفع صورة الإيصال. إحنا عمرنا ما هنكلمك على الخاص نطلب فلوس.`, `EGP ${PLAN.egp} once for the whole term, via Vodafone Cash or InstaPay to the official number inside the platform only.`)],
    [tr("لو ما عجبنيش؟", "What if I don't like it?"), tr("جرّب الأول ببلاش من غير أي دفع. ولو اشتركت ومعجبكش، فلوسك ترجعلك كاملة خلال 7 أيام، مرة واحدة لكل طالب.", "Try it free first. If you subscribe and it's not for you, full refund within 7 days (once per student).")],
  ];

  return (
    <div className="landing lp nx">
      <header className={`nx-nav ${scrolled ? "scrolled" : ""}`} ref={navRef}>
        <div className="lp-wrap nx-nav-row">
          <a className="lp-brand nx-brand" href="#top" aria-label={tr("توقّع", "Tawaqqa")}>
            <span className="logo"><IconLogo /></span>
            <b>{tr("توقّع", "Tawaqqa")}</b>
          </a>
          <nav className="nx-links" aria-label={tr("أقسام الصفحة", "Page sections")}>
            <a href="#film">{tr("الفيلم", "The film")}</a>
            <a href="#vs">{tr("ليه مش ChatGPT؟", "Why not ChatGPT?")}</a>
            <a href="#how">{tr("إزاي بيشتغل", "How it works")}</a>
            <a href="#services">{tr("الخدمات", "Services")}</a>
            <a href="#pricing">{tr("السعر", "Pricing")}</a>
            <a href="#faq">{tr("الأسئلة", "FAQ")}</a>
          </nav>
          <div className="nx-nav-cta">
            <button className="nx-lang" onClick={() => onLang(ar ? "en" : "ar")}>{ar ? "EN" : "ع"}</button>
            <button className="btn nx-ghost" onClick={start}>{tr("دخول", "Sign in")}</button>
            <button className="btn primary nx-cta-sm" onClick={start}>{tr("ابدأ مجانًا", "Start free")}</button>
          </div>
        </div>
        <span className="nx-progress" aria-hidden />
      </header>

      <section className="nx-hero" id="top" ref={heroRef}>
        <div className="nx-aurora" aria-hidden><i /><i /><i /></div>
        <div className="nx-grid-bg" aria-hidden />
        <div className="lp-wrap nx-hero-grid">
          <div className="nx-hero-copy">
            <span className="nx-badge"><i />{tr("لكل طالب في مصر — ثانوي، أزهري، بكالوريا، وكل الجامعات", "For every student in Egypt — secondary, Azhar, Baccalaureate & every university")}</span>
            <h1 className="nx-h1">
              {ar ? <>المنهج كبير والوقت قليل.<br /><span className="nx-grad">توقّع</span> يقولك <span className="nx-mark">تبدأ منين<Scribble kind="circle" /></span>.</> : <>Huge syllabus, little time.<br /><span className="nx-grad">Tawaqqa</span> shows you <span className="nx-mark">where to start<Scribble kind="circle" /></span>.</>}
            </h1>
            <p className="nx-lede">
              {tr("ارفع ", "Upload your ")}
              <span className="nx-rotor" aria-live="polite"><span key={w} className="nx-rotor-word">{words[w]}</span><Scribble kind="under" /></span>
              {tr(" وخد خريطة الأهم، وخطة يوم بيوم، ومدرّس بيشرحلك بالمصري.", " and get a ranked map of what matters, a day-by-day plan and a tutor that explains it simply.")}
            </p>

            <div className="nx-stage" role="radiogroup" aria-label={tr("إنت في أنهي مرحلة؟", "Which stage are you in?")}>
              {stages.map((s) => (
                <button key={s.id} role="radio" aria-checked={stage === s.id} onClick={() => setStage(s.id)}>
                  <b>{s.title}</b>
                  <small>{s.sub}</small>
                </button>
              ))}
            </div>
            <p className="nx-stage-line" aria-live="polite">{stageLine}</p>

            <div className="nx-cta-row">
              <button className="btn primary nx-cta" data-magnet onClick={start}>
                <span>{tr(`ابدأ توقّعك مجانًا — ${cur.title}`, `Start free — ${cur.title}`)}</span>
                <i className="nx-shine" aria-hidden />
              </button>
              <button className="nx-watch" onClick={() => { setTab("film"); document.getElementById("film")?.scrollIntoView({ behavior: "smooth", block: "center" }); }}>
                <span className="nx-watch-ico"><Ico d={I.play} size={14} /></span>
                {tr("شوف الفيلم (12 ثانية)", "Watch the 12-second film")}
              </button>
            </div>
            <ul className="nx-trust">
              <li><Ico d={I.check} size={16} /> {tr("من غير فيزا", "No card needed")}</li>
              <li><Ico d={I.check} size={16} /> {tr("احتمالات مش ضمانات", "Probabilities, not guarantees")}</li>
              <li><Ico d={I.check} size={16} /> {tr("ملفاتك ليك إنت بس", "Your files stay yours")}</li>
            </ul>
          </div>

          <div className="nx-stage3d" ref={stageRef} id="film">
            <div className="nx-window">
              <div className="nx-window-bar">
                <span className="nx-dots" aria-hidden><i /><i /><i /></span>
                <div className="nx-tabs" role="tablist" aria-label={tr("العرض", "Preview")}>
                  <button role="tab" aria-selected={tab === "film"} onClick={() => setTab("film")}><Ico d={I.play} size={14} /> {tr("الفيلم", "Film")}</button>
                  <button role="tab" aria-selected={tab === "try"} onClick={() => setTab("try")}><Ico d={I.spark} size={14} /> {tr("جرّب دلوقتي", "Try now")}</button>
                </div>
              </div>
              <div className="nx-window-body" role="tabpanel">
                {tab === "film" ? (
                  <Player ar={ar} onTry={() => setTab("try")} />
                ) : (
                  <div className="nx-try">
                    {stage === "uni" && (
                      <div className="lp-faculty-picker nx-faculty">
                        <label htmlFor="landing-faculty">{tr("كليتك", "Your faculty")}</label>
                        <select id="landing-faculty" className="input" value={faculty} onChange={(event) => setFaculty(event.target.value)}>
                          <option value="">{tr("اختار كليتك لو تحب تشوف اقتراحات مواد", "Choose a faculty to see suggested subjects")}</option>
                          {FACULTIES.map((item) => <option key={item.id} value={item.id}>{ar ? item.ar : item.en}</option>)}
                        </select>
                      </div>
                    )}
                    <TutorStart suggestions={stage === "uni" && faculty ? subjectsFor(faculty).slice(0, 4).map((item) => ar ? item.ar : item.en) : []} signIn={cloud} onStart={(draft) => { onStudy(draft); setSheet(true); }} />
                  </div>
                )}
              </div>
            </div>
            <span className="nx-float f1" aria-hidden><b dir="ltr">91%</b>{tr("مسائل الباب التالت", "Unit 3 problems")}</span>
            <span className="nx-float f2" aria-hidden><Ico d={I.check} size={14} />{tr("خطة النهارده جاهزة", "Today's plan is ready")}</span>
          </div>
        </div>
        <a className="nx-scroll-cue" href="#proof" aria-label={tr("انزل", "Scroll down")}><i /></a>
      </section>

      <section className="nx-proof" id="proof">
        <div className="lp-wrap nx-proof-grid lp-reveal">
          <div><b data-count="880" data-prefix="+" data-suffix={tr(" ألف", "k")}>{tr("+880 ألف", "+880k")}</b><span>{tr("طالب ثانوية عامة في 2026", "Thanaweya students in 2026")}</span></div>
          <div><b data-count="4" data-prefix="+" data-suffix={tr(" مليون", "M")}>{tr("+4 مليون", "+4M")}</b><span>{tr("طالب جامعي في مصر", "university students in Egypt")}</span></div>
          <div><b dir="ltr" data-count={UNIVERSITIES.length} data-prefix="" data-suffix="">{UNIVERSITIES.length}</b><span>{tr("جامعة · 27 محافظة", "universities · 27 governorates")}</span></div>
          <div><b dir="ltr" data-count={PLAN.egp} data-prefix="" data-suffix="">{PLAN.egp}</b><span>{tr("جنيه للترم كله", "EGP for the whole term")}</span></div>
        </div>
      </section>

      <UniMarquee ar={ar} />

      {quotes.length >= 3 && (
        <section className="nx-quotes-sec">
          <div className="nx-quotes" aria-label={tr("آراء الطلاب", "What students say")}>
            <div className="nx-quotes-track">
              {[...quotes.slice(0, 8), ...quotes.slice(0, 8)].map((q, i) => (
                <blockquote key={`${q.id}-${i}`} className="nx-quote" aria-hidden={i >= Math.min(8, quotes.length)}>
                  {q.comment && <p>«{q.comment}»</p>}
                  <footer>{q.first_name} · {q.subject}</footer>
                </blockquote>
              ))}
            </div>
          </div>
        </section>
      )}

      <ChaosToOrder ar={ar} />
      <VsChatGPT ar={ar} onStart={start} />

      <section className="nx-section" id="how">
        <div className="lp-wrap">
          <span className="nx-kicker">{tr("الطريقة", "The method")}</span>
          <h2 className="nx-h2">{tr("3 خطوات وتبقى عارف تذاكر إيه", "Three steps to knowing what to study")}</h2>
          <ol className="nx-steps lp-reveal">
            {steps.map((s, i) => (
              <li key={s.t} style={{ ["--i" as string]: i }}>
                <span className="nx-step-ico"><Ico d={s.icon} size={24} /><em dir="ltr">0{i + 1}</em></span>
                <b>{s.t}</b>
                <p>{s.d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="nx-section" id="services">
        <div className="lp-wrap">
          <span className="nx-kicker">{tr("كل الأدوات", "Every tool")}</span>
          <h2 className="nx-h2">{tr("كل اللي محتاجه للمذاكرة.. في مكان واحد", "Everything you need to study, in one place")}</h2>
          <div className="nx-bento lp-reveal" ref={bentoRef}>
            {services.map((s) => (
              <article key={s.t} className={`nx-card ${s.cls ?? ""}`} data-glow>
                <span className="nx-card-ico"><Ico d={s.icon} /></span>
                <b>{s.t}</b>
                <p>{s.d}</p>
                {s.visual}
              </article>
            ))}
          </div>
          <p className="nx-honest"><Ico d={I.shield} size={18} /> {tr("مفيش امتحانات مسرّبة — بنحلل بس الامتحانات القديمة اللي إنت بترفعها. وأدوات الحل بتقف وقت امتحانات الثانوية العامة الرسمية.", "No leaked exams — we only analyse past papers you upload. Solving tools pause during official exam hours.")}</p>
        </div>
      </section>

      <PlanBuilder ar={ar} />

      <section className="nx-section" id="pricing">
        <div className="lp-wrap">
          <span className="nx-kicker">{tr("السعر", "Pricing")}</span>
          <h2 className="nx-h2">{tr("سعر واحد للترم كله", "One price for the whole term")}</h2>
          <p className="nx-sub">{tr("جرّب ببلاش الأول. ولما تقتنع، اشترك.", "Try it free first. Subscribe when you're convinced.")}</p>
          <div className="nx-pricing">
            <div className="nx-plan paid">
              <span className="nx-plan-badge">{tr("كل المواد في اشتراك واحد", "Every subject, one plan")}</span>
              <b className="nx-plan-name">{tr("الترم كله", "Whole term")}</b>
              <div className="nx-price"><span dir="ltr">{PLAN.egp}</span><small>{tr("جنيه — مرة واحدة", "EGP — once")}</small></div>
              <span className="nx-muted">{tr(`يعني حوالي ${perDay().egp} جنيه في اليوم لحد آخر الترم — أقل من تمن حصة واحدة`, `About ${perDay().egp} EGP a day until term end — less than one private lesson`)}</span>
              <ul>{(ar ? PLAN.featuresAr : PLAN.featuresEn).map((f) => <li key={f}><Ico d={I.check} size={16} /> {f}</li>)}</ul>
              <button className="btn primary block nx-cta" data-magnet onClick={start}><span>{tr(`ابدأ ببلاش واشترك بـ ${PLAN.egp} جنيه`, `Start free, then ${PLAN.egp} EGP`)}</span><i className="nx-shine" aria-hidden /></button>
              <span className="nx-muted">{tr("فودافون كاش · InstaPay", "Vodafone Cash · InstaPay")}</span>
              <span className="nx-refund"><Ico d={I.shield} size={16} /> {tr("فلوسك ترجعلك كاملة خلال 7 أيام", "Full refund within 7 days")}</span>
            </div>
            <div className="nx-plan">
              <b className="nx-plan-name">{tr("مجاني", "Free")}</b>
              <div className="nx-price"><span dir="ltr">0</span><small>{tr("جنيه", "EGP")}</small></div>
              <ul>
                <li><Ico d={I.check} size={16} /> {tr("تحليل مادة كاملة بامتحاناتها القديمة", "One full subject analysis")}</li>
                <li><Ico d={I.check} size={16} /> {tr("أعلى 3 مواضيع متوقعة + أول 3 أيام من الخطة", "Top 3 topics + first 3 days of the plan")}</li>
                <li><Ico d={I.check} size={16} /> {tr("امتحان تجريبي بأسلوب الممتحن", "A mock exam in the examiner's style")}</li>
                <li><Ico d={I.check} size={16} /> {tr("5 أسئلة للمدرّس الذكي", "5 tutor questions")}</li>
                <li><Ico d={I.check} size={16} /> {tr("الجدول والتذكيرات ببلاش دايمًا", "Schedule & reminders — always free")}</li>
              </ul>
              <button className="btn block nx-ghost" onClick={start}>{tr("ابدأ مجانًا", "Start free")}</button>
            </div>
          </div>
        </div>
      </section>

      <section className="nx-section" id="faq">
        <div className="lp-wrap nx-faq">
          <span className="nx-kicker">{tr("أسئلة", "FAQ")}</span>
          <h2 className="nx-h2">{tr("أسئلة الطلاب والأهالي", "Questions from students & parents")}</h2>
          {faq.map(([q, a]) => (
            <details key={q} name="faq">
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="nx-final">
        <div className="nx-aurora soft" aria-hidden><i /><i /><i /></div>
        <div className="lp-wrap nx-final-in">
          <h2>{ar ? <>ذاكر بخطة، <span className="nx-strike">مش بخوف</span>.</> : <>Study with a plan, <span className="nx-strike">not with fear</span>.</>}</h2>
          <p>{tr("أول تحليل ببلاش. خلال دقايق هتعرف تبدأ منين.", "Your first analysis is free. In minutes you'll know where to start.")}</p>
          <button className="btn nx-hl-btn" data-magnet onClick={start}>{tr("ابدأ مجانًا دلوقتي", "Start free now")}</button>
        </div>
      </section>

      <footer className="nx-footer">
        <div className="lp-wrap nx-footer-row">
          <span className="lp-brand small"><span className="logo"><IconLogo /></span>© {new Date().getFullYear()} {tr("توقّع", "Tawaqqa")}</span>
          <span className="nx-footer-links">
            <a href="/privacy.html">{tr("سياسة الخصوصية", "Privacy")}</a>
            {SUPPORT_WHATSAPP && <a href={waLink(SUPPORT_WHATSAPP, tr("أهلًا فريق توقّع", "Hi Tawaqqa"))} target="_blank" rel="noreferrer">{tr("الدعم على واتساب", "WhatsApp support")}</a>}
          </span>
        </div>
      </footer>

      {sheet && (
        <div className="lp-sheet-back" onClick={closeSheet}>
          <div className="lp-sheet nx-sheet" role="dialog" aria-modal="true" aria-label={tr("ابدأ مجانًا", "Start free")} onClick={(e) => e.stopPropagation()}>
            <button className="lp-sheet-x" onClick={closeSheet} aria-label={tr("قفل", "Close")}>×</button>
            <span className="logo lp-sheet-logo"><IconLogo /></span>
            <h2>{tr("ابدأ مجانًا", "Start free")}</h2>
            <p className="lp-sub">{tr("ادخل في ثانية — من غير باسورد ومن غير فيزا.", "Sign in in seconds — no password, no card.")}</p>
            {cloud ? (
              <div className="lp-sheet-body" id="start">
                {GOOGLE_LOGIN && (
                  <>
                    <GoogleButton />
                    <div className="or-sep">{tr("أو بالإيميل", "or with email")}</div>
                  </>
                )}
                <EmailLogin />
              </div>
            ) : (
              <div className="lp-sheet-body" id="start">
                <input className="input" value={name} onChange={(e) => setName(e.target.value.slice(0, 40))} placeholder={tr("اسمك", "Your name")} />
                <button className="btn primary block" onClick={() => onLocalStart(name.trim())}>{tr("ابدأ", "Start")}</button>
                <span className="tiny lp-sub">{tr("وضع العرض المحلي — من غير تسجيل.", "Local demo mode — no sign-up.")}</span>
              </div>
            )}
            <span className="tiny lp-sub">{tr("بالدخول إنت موافق على ", "By continuing you agree to the ")}<a href="/privacy.html">{tr("سياسة الخصوصية", "privacy policy")}</a>.</span>
          </div>
        </div>
      )}
    </div>
  );
}
