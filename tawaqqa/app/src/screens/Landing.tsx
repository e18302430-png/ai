import { useEffect, useState } from "react";
import { perDay } from "../lib/paywall";
import { cloud } from "../lib/supabase";
import { GoogleButton } from "../ui/GoogleButton";
import { EmailLogin } from "../ui/EmailLogin";
import { GOOGLE_LOGIN, PLAN, SUPPORT_WHATSAPP, waLink } from "../lib/config";
import { testimonials } from "../lib/cloudData";
import { UNIVERSITIES } from "../lib/catalog";
import { ChaosToOrder, PlanBuilder, UniMarquee, VsChatGPT, useReveal, useSpotlight } from "./LandingMotion";
import { IconLogo } from "../ui/icons";
import { useT } from "../ui/context";
import type { Lang } from "../lib/types";

type Stage = "school" | "azhar" | "uni";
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
};
const Ico = ({ d, size = 22 }: { d: React.ReactNode; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>
);

/**
 * Hero animation — the product in 6 seconds: files fly into the card, the AI "reads" them
 * (scan line + status), then the topics re-order themselves from most to least likely,
 * the bars fill, the percentages count up and the top topic gets the highlighter.
 * Loops; replays on stage change; reduced-motion shows the final state.
 */
function HeroDemo({ rows, ar }: { rows: [string, number][]; ar: boolean }) {
  const tr = (a: string, e: string) => (ar ? a : e);
  const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const [phase, setPhase] = useState<"files" | "scan" | "ranked">(reduce ? "ranked" : "files");
  const [cycle, setCycle] = useState(0);
  useEffect(() => {
    if (reduce) return;
    setPhase("files");
    const t1 = setTimeout(() => setPhase("scan"), 1300);
    const t2 = setTimeout(() => setPhase("ranked"), 3000);
    const t3 = setTimeout(() => setCycle((c) => c + 1), 11000);
    return () => [t1, t2, t3].forEach(clearTimeout);
  }, [cycle, reduce]);
  // Unranked order first (as the files come in), ranked order after the analysis.
  const shuffled = [2, 0, 3, 1];
  const order = rows.map((_, i) => (phase === "ranked" ? i : shuffled.indexOf(i)));
  const tone = (p: number) => (p >= 75 ? "var(--t-very)" : p >= 50 ? "var(--t-likely)" : "var(--t-possible)");
  const files = [tr("امتحان 2023", "Exam 2023"), tr("محاضرة 4", "Lecture 4"), tr("الملزمة", "Handout"), tr("امتحان 2021", "Exam 2021")];
  return (
    <div className={`lp-preview demo-${phase}`} aria-live="polite">
      <div className="lp-flying" aria-hidden>
        {files.map((f, i) => <span key={f} className="lp-file" style={{ ["--i" as string]: i }}>📄 {f}</span>)}
      </div>
      <div className="lp-preview-head">
        <b>{tr("خريطة الأهم", "What matters most")}</b>
        <span className={`lp-chip ${phase === "ranked" ? "done" : ""}`}>
          {phase === "files" ? tr("بنستلم ملفاتك…", "Receiving files…") : phase === "scan" ? tr("بنحلل امتحانات السنين…", "Analysing past exams…") : tr("✓ اترتبت من الأهم للأقل", "✓ Ranked by likelihood")}
        </span>
      </div>
      <div className="lp-rows" style={{ height: rows.length * 60 }}>
        {rows.map(([n, p], i) => (
          <div key={n} className={`lp-row ${phase === "ranked" && i === 0 ? "top" : ""}`} style={{ transform: `translateY(${order[i] * 60}px)` }}>
            <span className="lp-pct" style={{ color: tone(p) }} dir="ltr"><Counter to={phase === "ranked" ? p : 0} /></span>
            <span className="lp-name"><span className="lp-name-t">{n}</span><span className="lp-bar"><i style={{ width: phase === "ranked" ? `${p}%` : "0%", background: tone(p), transitionDelay: `${order[i] * 120}ms` }} /></span></span>
          </div>
        ))}
        {phase === "scan" && <span className="lp-scan" aria-hidden />}
      </div>
      <p className="lp-foot">{tr("مثال توضيحي — التوقع الحقيقي بيطلع من امتحانات مدرسك أو دكتورك أنت.", "Illustrative — real predictions come from your own teacher's exams.")}</p>
    </div>
  );
}

function Counter({ to }: { to: number }) {
  const [v, setV] = useState(to);
  useEffect(() => {
    if (to === 0) return setV(0);
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 900);
      setV(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return <>{v}%</>;
}

export function Landing({ onLang, onLocalStart }: { onLang: (l: Lang) => void; onLocalStart: (name: string) => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const tr = (a: string, e: string) => (ar ? a : e);
  const [name, setName] = useState("");
  const [sheet, setSheet] = useState(false);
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
  useEffect(() => {
    if (!sheet) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setSheet(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [sheet]);

  useReveal();
  const heroRef = useSpotlight<HTMLElement>();
  const start = () => setSheet(true);

  const stages: { id: Stage; title: string; sub: string; rows: [string, number][] }[] = [
    { id: "school", title: tr("ثانوي عام", "Secondary"), sub: tr("أولى · تانية · تالتة · بكالوريا", "Grades 1–3 · Baccalaureate"), rows: [[tr("الباب الأول — أسئلة المقال", "Unit 1 — essay questions"), 88], [tr("المسائل على القوانين", "Problems on the laws"), 74], [tr("النصوص والقراءة", "Texts & reading"), 61], [tr("التعريفات", "Definitions"), 40]] },
    { id: "azhar", title: tr("أزهري", "Azhar"), sub: tr("علمي · أدبي", "Science · Literary"), rows: [[tr("الفقه — أحكام العبادات", "Fiqh — worship rulings"), 86], [tr("النحو — الإعراب", "Grammar — i'rab"), 72], [tr("التفسير — الحفظ والمعنى", "Tafsir — memorise & meaning"), 58], [tr("المنطق", "Logic"), 37]] },
    { id: "uni", title: tr("جامعة", "University"), sub: tr(`${UNIVERSITIES.length} جامعة · كل الكليات`, `${UNIVERSITIES.length} universities · every faculty`), rows: [[tr("مواضيع الميدترم المتكررة", "Recurring midterm topics"), 90], [tr("أسئلة الدكتور المفضلة", "The professor's favourite questions"), 76], [tr("Chapter 4–6", "Chapters 4–6"), 55], [tr("المقدمة والتعريفات", "Intro & definitions"), 35]] },
  ];
  const cur = stages.find((s) => s.id === stage)!;
  const services: { icon: React.ReactNode; t: string; d: string; featured?: boolean }[] = [
    { icon: I.map, t: tr("خريطة الأهم", "What matters most"), d: tr("كل مواضيع المادة مرتبة حسب احتمال إنها تيجي — من امتحانات مدرسك أو دكتورك أنت، ومعاها السبب.", "Every topic ranked by how likely it is to come — from your own teacher's past exams, with the reason."), featured: true },
    { icon: I.plan, t: tr("خطة يوم بيوم", "A day-by-day plan"), d: tr("بتغطي المنهج كله وبتبدأ بالأهم، ومتظبطة على ميعاد امتحانك.", "Covers everything, most important first, fitted to your exam date.") },
    { icon: I.exam, t: tr("امتحان تجريبي", "Mock exams"), d: tr("بأسلوب الممتحن، وبابل شيت بالوقت، وبيتصحح فورًا.", "In the examiner's style, timed bubble sheet, graded instantly.") },
    { icon: I.tutor, t: tr("اسأل توقّع", "Ask Tawaqqa"), d: tr("مدرّس بيشرح من ملزمتك أنت، بالعامية، في أي وقت.", "A tutor that explains from your own material, any time.") },
    { icon: I.studio, t: tr("استوديو المحاضرة", "Lecture studio"), d: tr("PDF أو تسجيل ← ملخص، خريطة ذهنية، اختبار، وبودكاست بالمصري.", "PDF or recording → notes, mind map, quiz and a podcast.") },
    { icon: I.scan, t: tr("صوّرها وخلاص", "Snap & clean"), d: tr("الشيت المصوّر يطلع ملف نضيف جاهز للطباعة.", "Photographed sheets become clean printable notes.") },
    { icon: I.bell, t: tr("الجدول والتذكيرات", "Schedule & reminders"), d: tr("عدّاد لكل امتحان وتذكير قبل كل محاضرة.", "A countdown for every exam and a reminder before every lecture.") },
    { icon: I.library, t: tr("مكتبة المادة", "Course library"), d: tr("امتحانات قديمة ومحاضرات لكل جامعة وكلية، من دفعتك.", "Past exams and lectures for every faculty, from your batch.") },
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
    <div className="landing lp">
      <header className="lp-nav">
        <div className="lp-wrap lp-nav-row">
          <a className="lp-brand" href="#top" aria-label={tr("توقّع", "Tawaqqa")}>
            <span className="logo"><IconLogo /></span>
            <b>{tr("توقّع", "Tawaqqa")}</b>
          </a>
          <nav className="lp-links" aria-label={tr("أقسام الصفحة", "Page sections")}>
            <a href="#vs">{tr("ليه مش ChatGPT؟", "Why not ChatGPT?")}</a>
            <a href="#how">{tr("إزاي بيشتغل", "How it works")}</a>
            <a href="#services">{tr("الخدمات", "Services")}</a>
            <a href="#pricing">{tr("السعر", "Pricing")}</a>
            <a href="#faq">{tr("الأسئلة", "FAQ")}</a>
          </nav>
          <div className="lp-nav-cta">
            <button className="lp-lang" onClick={() => onLang(ar ? "en" : "ar")}>{ar ? "EN" : "ع"}</button>
            <button className="btn lp-ghost" onClick={start}>{tr("دخول", "Sign in")}</button>
            <button className="btn primary lp-cta-sm" onClick={start}>{tr("ابدأ مجانًا", "Start free")}</button>
          </div>
        </div>
      </header>

      <section className="lp-hero" id="top" ref={heroRef}>
        <div className="lp-wrap lp-hero-grid">
          <div className="lp-hero-copy">
            <span className="lp-eyebrow">{tr("لكل طالب في مصر — ثانوي، أزهري، بكالوريا، وكل الجامعات", "For every student in Egypt — secondary, Azhar, Baccalaureate & every university")}</span>
            <h1>{ar ? <>ادخل الامتحان<br />وإنت <span className="mark">متوقّعه</span>.</> : <>Walk into the exam<br />already <span className="mark">expecting it</span>.</>}</h1>
            <p className="lp-lede">{tr("ارفع ملازمك وامتحانات السنين اللي فاتت، وتوقّع يرتبلك المنهج من الأهم للأقل، ويديك خطة يوم بيوم ومدرّس يشرحلك بالعامية.", "Upload your handouts and past exams — Tawaqqa ranks the syllabus from most to least likely, gives you a daily plan and a tutor that explains in plain words.")}</p>
            <p className="lp-stage-line" aria-live="polite">{stage === "school" ? tr("الـ 30 يوم الأخيرة؟ اعرف تبدأ بإيه النهارده.", "Last 30 days? Know what to start with today.") : stage === "azhar" ? tr("المنهج تقيل؟ خده حتة حتة وبالترتيب.", "Heavy syllabus? Take it piece by piece, in order.") : tr("الميدترم بعد أسبوع؟ 3 ساعات على الأهم أحسن من ليلة على كله.", "Midterm next week? 3 hours on what matters beats a night on everything.")}</p>

            <div className="lp-stage" role="radiogroup" aria-label={tr("إنت في أنهي مرحلة؟", "Which stage are you in?")}>
              {stages.map((s) => (
                <button key={s.id} role="radio" aria-checked={stage === s.id} onClick={() => setStage(s.id)}>
                  <b>{s.title}</b>
                  <small>{s.sub}</small>
                </button>
              ))}
            </div>

            <div className="lp-cta-row">
              <button className="btn primary lp-cta" onClick={start}>{tr(`ابدأ توقّعك مجانًا — ${cur.title}`, `Start free — ${cur.title}`)}</button>
              <a className="lp-link" href="#how">{tr("شوف إزاي بيشتغل ↓", "See how it works ↓")}</a>
            </div>
            <ul className="lp-trust">
              <li><Ico d={I.check} size={16} /> {tr("من غير فيزا", "No card needed")}</li>
              <li><Ico d={I.check} size={16} /> {tr("احتمالات مش ضمانات", "Probabilities, not guarantees")}</li>
              <li><Ico d={I.check} size={16} /> {tr("ملفاتك ليك إنت بس", "Your files stay yours")}</li>
            </ul>
          </div>

          <HeroDemo key={stage} rows={cur.rows} ar={ar} />
        </div>
      </section>

      <section className="lp-proof">
        <div className="lp-wrap lp-proof-grid lp-reveal">
          <div><b>{tr("+880 ألف", "880k+")}</b><span>{tr("طالب ثانوية عامة في 2026", "Thanaweya students in 2026")}</span></div>
          <div><b>{tr("+4 مليون", "4M+")}</b><span>{tr("طالب جامعي في مصر", "university students in Egypt")}</span></div>
          <div><b dir="ltr">{UNIVERSITIES.length}</b><span>{tr("جامعة · 27 محافظة", "universities · 27 governorates")}</span></div>
          <div><b dir="ltr">{PLAN.egp}</b><span>{tr("جنيه للترم كله", "EGP for the whole term")}</span></div>
        </div>
        {quotes.length >= 3 && (
          <div className="lp-wrap lp-quotes">
            {quotes.slice(0, 8).map((q) => (
              <blockquote key={q.id} className="lp-quote">
                {q.comment && <p>«{q.comment}»</p>}
                <footer>{q.first_name} · {q.subject}</footer>
              </blockquote>
            ))}
          </div>
        )}
      </section>

      <UniMarquee ar={ar} />
      <ChaosToOrder ar={ar} />
      <VsChatGPT ar={ar} onStart={start} />

      <section className="lp-section" id="how">
        <div className="lp-wrap">
          <h2 className="lp-h2">{tr("3 خطوات وتبقى عارف تذاكر إيه", "Three steps to knowing what to study")}</h2>
          <ol className="lp-steps lp-reveal">
            <li><span className="lp-num">1</span><b>{tr("صوّر أو ارفع", "Snap or upload")}</b><p>{tr("الملزمة، المحاضرة، أو امتحانات السنين اللي فاتت — صور أو PDF أو تسجيل صوت.", "Handouts, lectures or past exams — photos, PDF or audio.")}</p></li>
            <li><span className="lp-num">2</span><b>{tr("توقّع يرتّب", "Tawaqqa ranks")}</b><p>{tr("في دقايق بيطلعلك المواضيع مرتبة من الأهم للأقل، بأسلوب ممتحنك.", "In minutes: topics ranked from most to least likely, in your examiner's style.")}</p></li>
            <li><span className="lp-num">3</span><b>{tr("ذاكر بخطة", "Study with a plan")}</b><p>{tr("خطة يوم بيوم لحد الامتحان، وامتحان تجريبي، ومدرّس يرد عليك 24 ساعة.", "A daily plan to exam day, mock exams and a tutor around the clock.")}</p></li>
          </ol>
        </div>
      </section>

      <section className="lp-section lp-alt" id="services">
        <div className="lp-wrap">
          <h2 className="lp-h2">{tr("كل اللي محتاجه للمذاكرة.. في مكان واحد", "Everything you need to study, in one place")}</h2>
          <div className="lp-services lp-reveal">
            {services.map((s) => (
              <article key={s.t} className={`lp-service ${s.featured ? "featured" : ""}`}>
                <span className="lp-ico"><Ico d={s.icon} /></span>
                <b>{s.t}</b>
                <p>{s.d}</p>
              </article>
            ))}
          </div>
          <p className="lp-honest"><Ico d={I.shield} size={18} /> {tr("مفيش امتحانات مسرّبة — بنحلل بس الامتحانات القديمة اللي إنت بترفعها. وأدوات الحل بتقف وقت امتحانات الثانوية العامة الرسمية.", "No leaked exams — we only analyse past papers you upload. Solving tools pause during official exam hours.")}</p>
        </div>
      </section>

      <PlanBuilder ar={ar} />

      <section className="lp-section" id="pricing">
        <div className="lp-wrap">
          <h2 className="lp-h2">{tr("سعر واحد للترم كله", "One price for the whole term")}</h2>
          <p className="lp-sub">{tr("جرّب ببلاش الأول. ولما تقتنع، اشترك.", "Try it free first. Subscribe when you're convinced.")}</p>
          <div className="lp-pricing">
            <div className="lp-plan paid">
              <span className="lp-badge">{tr("كل المواد في اشتراك واحد", "Every subject, one plan")}</span>
              <b className="lp-plan-name">{tr("الترم كله", "Whole term")}</b>
              <div className="lp-price"><span dir="ltr">{PLAN.egp}</span><small>{tr("جنيه — مرة واحدة", "EGP — once")}</small></div>
              <span className="lp-sub-note">{tr(`يعني حوالي ${perDay().egp} جنيه في اليوم لحد آخر الترم — أقل من تمن حصة واحدة`, `About ${perDay().egp} EGP a day until term end — less than one private lesson`)}</span>
              <ul>{(ar ? PLAN.featuresAr : PLAN.featuresEn).map((f) => <li key={f}><Ico d={I.check} size={16} /> {f}</li>)}</ul>
              <button className="btn primary block" onClick={start}>{tr(`ابدأ ببلاش واشترك بـ ${PLAN.egp} جنيه`, `Start free, then ${PLAN.egp} EGP`)}</button>
              <span className="lp-pay">{tr("فودافون كاش · InstaPay", "Vodafone Cash · InstaPay")}</span>
              <span className="lp-refund"><Ico d={I.shield} size={16} /> {tr("فلوسك ترجعلك كاملة خلال 7 أيام", "Full refund within 7 days")}</span>
            </div>
            <div className="lp-plan">
              <b className="lp-plan-name">{tr("مجاني", "Free")}</b>
              <div className="lp-price"><span dir="ltr">0</span><small>{tr("جنيه", "EGP")}</small></div>
              <ul>
                <li><Ico d={I.check} size={16} /> {tr("تحليل مادة كاملة بامتحاناتها القديمة", "One full subject analysis")}</li>
                <li><Ico d={I.check} size={16} /> {tr("أعلى 3 مواضيع متوقعة + أول 3 أيام من الخطة", "Top 3 topics + first 3 days of the plan")}</li>
                <li><Ico d={I.check} size={16} /> {tr("امتحان تجريبي بأسلوب الممتحن", "A mock exam in the examiner's style")}</li>
                <li><Ico d={I.check} size={16} /> {tr("5 أسئلة للمدرّس الذكي", "5 tutor questions")}</li>
                <li><Ico d={I.check} size={16} /> {tr("الجدول والتذكيرات ببلاش دايمًا", "Schedule & reminders — always free")}</li>
              </ul>
              <button className="btn block" onClick={start}>{tr("ابدأ مجانًا", "Start free")}</button>
            </div>
          </div>
        </div>
      </section>

      <section className="lp-section lp-alt" id="faq">
        <div className="lp-wrap lp-faq">
          <h2 className="lp-h2">{tr("أسئلة الطلاب والأهالي", "Questions from students & parents")}</h2>
          {faq.map(([q, a]) => (
            <details key={q} name="faq">
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="lp-final">
        <div className="lp-wrap">
          <h2>{tr("ذاكر بخطة، مش بخوف.", "Study with a plan, not with fear.")}</h2>
          <button className="btn lp-hl-btn" onClick={start}>{tr("ابدأ مجانًا دلوقتي", "Start free now")}</button>
        </div>
      </section>

      <footer className="lp-footer">
        <div className="lp-wrap lp-footer-row">
          <span className="lp-brand small"><span className="logo"><IconLogo /></span>© {new Date().getFullYear()} {tr("توقّع", "Tawaqqa")}</span>
          <span className="lp-footer-links">
            <a href="/privacy.html">{tr("سياسة الخصوصية", "Privacy")}</a>
            {SUPPORT_WHATSAPP && <a href={waLink(SUPPORT_WHATSAPP, tr("أهلًا فريق توقّع", "Hi Tawaqqa"))} target="_blank" rel="noreferrer">{tr("الدعم على واتساب", "WhatsApp support")}</a>}
          </span>
        </div>
      </footer>

      {sheet && (
        <div className="lp-sheet-back" onClick={() => setSheet(false)}>
          <div className="lp-sheet" role="dialog" aria-modal="true" aria-label={tr("ابدأ مجانًا", "Start free")} onClick={(e) => e.stopPropagation()}>
            <button className="lp-sheet-x" onClick={() => setSheet(false)} aria-label={tr("قفل", "Close")}>×</button>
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
