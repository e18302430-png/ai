import { bootShown, hideBoot, takeBootTap } from "../lib/boot";
import { InAppEscape, escapeHref, ITEM as INAPP_ITEM } from "../ui/InAppEscape";
import { InstallApp } from "../ui/InstallApp";
import { lazyRetry } from "../lib/lazy";
import { TutorStart, arrivedWithStudy, peekStudyDraft, type StudyDraft } from "./TutorStart";
import { QuickTry } from "../ui/QuickTry";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
const TelegramDemo = lazyRetry(() => import("./landing/TelegramDemo").then((m) => ({ default: m.TelegramDemo })));
const DemoSample = lazyRetry(() => import("../ui/DemoSample").then((m) => ({ default: m.DemoSample })));
import { brandRise, brandSting } from "../lib/brandSound";
import { prefersReduced } from "./landing/fx";
import { perDay } from "../lib/paywall";
import { cloud } from "../lib/supabase";
import { GoogleButton, OneTap } from "../ui/GoogleButton";
import { inAppBrowser, openInBrowserUrl } from "../lib/inApp";
import { EmailLogin } from "../ui/EmailLogin";
import { PHONE_LOGIN } from "../lib/phoneLogin";
import { trackVisit } from "../lib/track";
import { FROM_EGP, GOOGLE_LOGIN, OFFER_SHORT_PLANS, PLAN, SHORT_PLANS, SUPPORT_WHATSAPP, waLink } from "../lib/config";
import { testimonials } from "../lib/cloudData";
import { ReviewWall } from "../ui/ReviewWall";
import { ProofStrip } from "../ui/ProofStrip";
import { HoursPlan } from "../ui/HoursPlan";
import { saveExamAt } from "../lib/hoursPlan";
import { FACULTIES, UNIVERSITIES } from "../lib/catalog";
import { subjectsFor } from "../lib/subjects";
import { UniMarquee, useReveal } from "./LandingMotion";
import { useCountUp } from "../ui/motion";
import { Particles, type Bar } from "./landing/Particles";
import { Story } from "./landing/Story";
import { useCycle, useMagnets, usePointerVars, useScrollProgress, useSectionProgress } from "./landing/fx";
import { IconLogo } from "../ui/icons";
import { useT } from "../ui/context";
import type { Lang } from "../lib/types";
import "./landing/landing.css";
import { FightPrivate } from "../ui/FightPrivate";
import { PROMISE_BAND, PromiseBand } from "./landing/PromiseBand";
import { TECH_BAND, TechBand } from "./landing/TechBand";
import { BacGuide } from "../ui/BacGuide";

type Stage = "school" | "azhar" | "uni";
const STAGE_KEY = "tawaqqa.landingStage";
/**
 * «صفحة ترحيب سهلة»: one short path on a phone — what Tawaqqa does → the 3 steps → try it → price → questions.
 * The long sections (tech band, Baccalaureate guide, promise band, story, private-lessons fight) are hidden, not
 * deleted: false brings the old page back, «?all=1» shows everything, and «/#bac» still opens the Baccalaureate guide.
 */
export const SIMPLE_LANDING = true;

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
  arrow: <path d="M5 12h14m-6-6 6 6-6 6" />,
  chat: <path d="M4 20l1.4-4.2A8 8 0 1 1 8.2 18.6L4 20Z" />,
};
const Ico = ({ d, size = 22 }: { d: ReactNode; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>
);

/** Words rise in one after another when the block scrolls into view (Arabic is split by word, never by letter). */
const Split = ({ text, as: Tag = "h2", className = "" }: { text: string; as?: "h1" | "h2" | "p"; className?: string }) => (
  <Tag className={`wx-split lp-reveal ${className}`} aria-label={text}>
    {text.split(" ").map((w, i) => <span key={i}><span aria-hidden style={{ ["--i" as string]: i }}>{w}</span>{" "}</span>)}
  </Tag>
);

const INAPP_NAME: Record<string, string> = { instagram: "إنستجرام", facebook: "فيسبوك", tiktok: "تيك توك", snapchat: "سناب شات" };

export function Landing({ onLang, onLocalStart, onStudy }: { onLang: (l: Lang) => void; onLocalStart: (name: string) => void; onStudy: (draft: StudyDraft | null) => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const tr = (a: string, e: string) => (ar ? a : e);
  const [name, setName] = useState("");
  // A video's link can carry the hours («?h=8»): the plan from that very video opens ready.
  // The site continues the videos: almost every visitor comes from a Reel (through the bio link, which
  // carries no «?h=»), so every Arabic visit opens on the videos' promise, «فاضلّك كام ساعة؟».
  const [withHours] = useState(() => {
    try {
      const h = Number(new URLSearchParams(location.search).get("h"));
      if (h > 0 && h <= 60 * 24) { saveExamAt(Date.now() + h * 3_600_000); return true; }
    } catch { /* plain visit */ }
    return false;
  });
  const fromVideo = true;
  const toHours = () => document.getElementById("hours")?.scrollIntoView({ behavior: prefersReduced() ? "auto" : "smooth", block: "start" });
  // A video's «اللينك في البايو» can point at /#bac: open straight on the Baccalaureate guide.
  useEffect(() => {
    const to = location.hash === "#bac" ? "bac" : location.hash === "#models" ? "bac-models" : "";
    if (!to) return;
    trackVisit(to === "bac" ? "bac_link" : "bac_models_link");
    const id = window.setTimeout(() => document.getElementById(to)?.scrollIntoView({ block: "start" }), 700);
    return () => clearTimeout(id);
  }, []);
  useEffect(() => { if (withHours) setTimeout(toHours, 400); }, [withHours]); // eslint-disable-line react-hooks/exhaustive-deps
  // The fast boot shell (index.html) already showed the hero words: no second entrance, then hand over.
  const [booted] = useState(bootShown);
  useEffect(() => { hideBoot(); if (takeBootTap()) setTimeout(toHours, 350); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [sheet, setSheet] = useState(false);
  // A short page for students (one promise, one button). «?all=1» still shows every old section (nothing deleted).
  const [showAll] = useState(() => { try { return new URLSearchParams(location.search).has("all"); } catch { return false; } });
  const simple = SIMPLE_LANDING && !showAll;
  const [bacLink] = useState(() => { try { return location.hash === "#bac" || location.hash === "#models"; } catch { return false; } });
  const [kept, setKept] = useState<string | null>(() => (arrivedWithStudy ? peekStudyDraft()?.lesson ?? null : null));
  // Arrived from Instagram/TikTok with the tried lesson in the link: open the sign-in straight away.
  useEffect(() => { if (arrivedWithStudy && peekStudyDraft()) { const d = peekStudyDraft()!; onStudy(d); setSheet(true); } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Jumped out of Instagram/TikTok after «ابدأ»: open the sign-in right away (once; the flag leaves the URL).
  useEffect(() => {
    try {
      const u = new URL(location.href);
      if (u.searchParams.get("signin") !== "1") return;
      u.searchParams.delete("signin");
      history.replaceState(history.state, "", u.toString());
      if (!inAppBrowser()) { trackVisit("signin_reopen"); setSheet(true); }
    } catch { /* keep the page as is */ }
  }, []);
  const inApp = inAppBrowser();
  // Funnel step for the admin: «فتحوا التسجيل» (between «زاروا» and «سجّلوا»).
  useEffect(() => { if (sheet) trackVisit("signin_open"); }, [sheet]);
  const [faculty, setFaculty] = useState("");
  const [demo, setDemo] = useState(false);
  const [allTools, setAllTools] = useState(false);
  // Did the visitor actually choose a stage? Until then the hero speaks to everyone, not to Thanaweya.
  const [stagePicked, setStagePicked] = useState(() => { try { return !!localStorage.getItem(STAGE_KEY); } catch { return false; } });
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
    if (!stagePicked) return; // remember only a real choice, not the default
    try {
      localStorage.setItem(STAGE_KEY, stage);
    } catch {
      /* private mode */
    }
  }, [stage, stagePicked]);
  // Closing keeps a tried lesson (it expires by itself): «ابدأ» later still saves it.
  const closeSheet = () => { if (!kept) onStudy(null); setSheet(false); };
  useEffect(() => {
    if (!sheet) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") closeSheet(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [sheet, onStudy]);

  useReveal();
  useCountUp();
  useMagnets();
  const [navRef, scrolled] = useScrollProgress<HTMLElement>();
  // The hero text waits for the word to lock in: the opening is the first thing the student feels.
  const [introDone, setIntroDone] = useState(false);
  const revealHero = useCallback(() => { brandSting(); setIntroDone(true); }, []);
  /**
   * The opening waits as a glowing cloud until the sound can play with it: at once when the
   * browser allows sound by itself, otherwise on the visitor's first touch (browsers never let a
   * page start sound before that). Nobody waits more than 3 seconds.
   */
  const hold = useRef({ current: !prefersReduced() }).current;
  const [waiting, setWaiting] = useState(hold.current);
  // The words never wait for the animation: the promise is readable from the first second.
  useEffect(() => { if (hold.current) setIntroDone(true); }, [hold]);
  useEffect(() => {
    if (!hold.current) return;
    const evs = ["pointerdown", "touchstart", "keydown"] as const;
    let timer = 0;
    const cleanup = () => { clearTimeout(timer); for (const e of evs) removeEventListener(e, onTouch, { capture: true }); };
    const go = () => { if (!hold.current) return; hold.current = false; setWaiting(false); cleanup(); };
    function onTouch() { void brandRise(); go(); }
    for (const e of evs) addEventListener(e, onTouch, { capture: true, passive: true });
    timer = window.setTimeout(go, 3000);
    void brandRise().then((ok) => { if (ok) go(); });
    return cleanup;
  }, [hold]);
  const hero = useSectionProgress<HTMLElement>(2);
  const bentoRef = usePointerVars<HTMLDivElement>();
  // Inside Instagram/TikTok on Android, Google sign-in is blocked (28% got in vs 88% in a real browser):
  // «ابدأ» jumps straight to Chrome. The sheet (with email) still opens in case the jump is refused.
  const start = () => {
    // A lesson tried before (this tab, a reload inside Instagram, or the jump to Chrome) stays kept.
    const pending = peekStudyDraft();
    if (pending) { onStudy(pending); setKept(pending.lesson); } else { onStudy(null); setKept(null); }
    setSheet(true);
    const out = inApp ? openInBrowserUrl(escapeHref(inApp)) : null;
    if (out) { trackVisit("inapp_escape_auto"); location.href = out; }
  };

  const toTry = () => {
    const el = document.getElementById("quick");
    el?.scrollIntoView({ behavior: prefersReduced() ? "auto" : "smooth", block: "start" });
    setTimeout(() => el?.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true }), 500);
  };
  // After trying a lesson: keep it (it opens again after sign-in) and open sign-in — the lesson also
  // travels in the link if the student jumps out of Instagram/TikTok.
  const saveAndSignIn = (draft: StudyDraft) => {
    onStudy(draft);
    setKept(draft.lesson);
    setSheet(true);
    const out = inApp ? openInBrowserUrl(escapeHref(inApp)) : null;
    if (out) { trackVisit("inapp_escape_auto"); location.href = out; }
  };

  const words = ar ? ["الملزمة", "المحاضرة", "امتحانات الدكتور", "تسجيل الحصة"] : ["handout", "lecture", "past exams", "class recording"];
  const w = useCycle(words.length, 2000);

  const bars: Bar[] = useMemo(() => [
    { pct: 91, color: "#FF5A36" }, { pct: 84, color: "#FF7A3D" }, { pct: 72, color: "#FFB020" }, { pct: 58, color: "#19C39C" }, { pct: 31, color: "#9AA3B5" },
  ], []);
  const barNames = [tr("مسائل الباب التالت", "Unit 3 problems"), tr("مقال الباب الأول", "Unit 1 essay"), tr("قوانين الحركة", "Laws of motion"), tr("الرسومات البيانية", "Graphs"), tr("التعريفات", "Definitions")];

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

  const services: { icon: ReactNode; t: string; d: string; cls: string }[] = [
    { icon: I.map, cls: "c1 wide", t: tr("خريطة الأهم", "What matters most"), d: tr("كل مواضيع المادة مرتبة حسب احتمال إنها تيجي — من امتحانات مدرسك أو دكتورك أنت، ومعاها السبب.", "Every topic ranked by how likely it is to come — from your own teacher's past exams, with the reason.") },
    { icon: I.studio, cls: "c2", t: tr("استوديو المحاضرة", "Lecture studio"), d: tr("PDF أو تسجيل ← ملخص، خريطة ذهنية، اختبار، وبودكاست بالمصري.", "PDF or recording → notes, mind map, quiz and a podcast.") },
    { icon: I.tutor, cls: "c3", t: tr("اسأل توقّع", "Ask Tawaqqa"), d: tr("مدرّس بيشرح من ملزمتك أنت، بالعامية، في أي وقت.", "A tutor that explains from your own material, any time.") },
    { icon: I.plan, cls: "c4", t: tr("خطة يوم بيوم", "A day-by-day plan"), d: tr("بتغطي المنهج كله وبتبدأ بالأهم، ومتظبطة على ميعاد امتحانك.", "Covers everything, most important first, fitted to your exam date.") },
    { icon: I.exam, cls: "c5", t: tr("امتحان تجريبي", "Mock exams"), d: tr("بأسلوب الممتحن، وبابل شيت بالوقت، وبيتصحح فورًا.", "In the examiner's style, timed bubble sheet, graded instantly.") },
    { icon: I.scan, cls: "c6", t: tr("صوّرها وخلاص", "Snap & clean"), d: tr("الشيت المصوّر يطلع ملف نضيف جاهز للطباعة.", "Photographed sheets become clean printable notes.") },
    { icon: I.bell, cls: "c7", t: tr("الجدول والتذكيرات", "Schedule & reminders"), d: tr("عدّاد لكل امتحان وتذكير قبل كل محاضرة.", "A countdown for every exam and a reminder before every lecture.") },
    { icon: I.library, cls: "c8 wide", t: tr("مكتبة المادة", "Course library"), d: tr("دوّر على محاضرات وامتحانات قديمة حسب جامعتك وكليتك والملفات المتاحة.", "Search available lectures and past exams by university and faculty.") },
  ];

  const faq = [
    [tr("هل الأسئلة دي هتيجي في الامتحان؟", "Will these questions come in the exam?"), tr("محدش يقدر يضمن ده. إحنا بنرتب المواضيع حسب تكرارها في امتحانات مدرسك القديمة واهتمامه في المحاضرات. النسب بين 5% و95% وعمرها ما بتوصل 100%.", "No one can guarantee that. We rank topics by how often they appeared in your teacher's past exams and how much they were emphasised. Probabilities stay between 5% and 95%.")],
    [tr("ليه توقّع مش غش؟", "Why isn't Tawaqqa cheating?"), tr("مفيش عندنا ولا هيبقى عندنا أي امتحان لسه ما اتعملش — بنحلل بس الامتحانات القديمة اللي إنت بترفعها، بالظبط زي ما المدرس الشاطر بيعمل في المراجعة النهائية. الخطة بتغطي المنهج كله، وأدوات الحل بتقف تلقائيًا وقت امتحانات الثانوية العامة الرسمية.", "We never have any upcoming exam — we only analyse past papers you upload, like a good teacher's final review. The plan covers the whole syllabus, and solving tools pause during official exam hours.")],
    [tr("ده تسريب امتحانات؟", "Is this exam leaking?"), tr("لأ خالص. مفيش عندنا ولا هيبقى عندنا أي امتحان لسه ما اتعملش. بنحلل بس الامتحانات القديمة اللي إنت بترفعها. وأي محتوى مسرّب بيتمسح والحساب بيتقفل.", "Absolutely not. We never have any upcoming exam — we only analyse past papers you upload. Leaked content is removed and the account closed.")],
    [tr("ملفاتي بيشوفها مين؟", "Who sees my files?"), tr("إنت بس. الملفات بتتبعت لمزوّدي الذكاء الاصطناعي (زي Google Gemini وxAI) عشان تتحلل، وبتتمسح من عندنا بعدها، ومش بنبيعها ولا بنشاركها مع أي حد. التفاصيل في سياسة الخصوصية.", "Only you. Files go to our AI providers (such as Google Gemini and xAI) for analysis and are then deleted from our side; never sold or shared. Details in the privacy policy.")],
    [tr("ينفع يغني عن الدرس أو المدرس؟", "Does it replace my teacher?"), tr("لأ. توقّع بيخليك تستفيد من درسك أكتر وتذاكر بترتيب. المدرس هو الأساس، وإحنا بنرتبلك مذاكرتك.", "No. It helps you get more out of your lessons and study in order.")],
    [tr("لو الذكاء الاصطناعي غلط؟", "What if the AI is wrong?"), tr("كل إجابة بتقولك جاية من أنهي موضوع في مادتك عشان تراجعها، وفي زرار «الإجابة دي غلط» على كل رد بنراجعه بنفسنا.", "Every answer names the topic it came from, and every reply has a \"this is wrong\" button we review.")],
    [tr("ابني/بنتي تحت 18 سنة، ده آمن؟", "My child is under 18 — is it safe?"), tr("التسجيل لأقل من 18 بيتطلب موافقة ولي الأمر، ومفيش إعلانات، ورقم الموبايل للدعم بس. وتقدر تطلب مسح البيانات في أي وقت.", "Under-18 sign-up requires guardian consent, there are no ads, the phone number is for support only, and data can be deleted anytime.")],
    [tr("الدفع إزاي؟ وآمن؟", "How do I pay? Is it safe?"), tr(`${OFFER_SHORT_PLANS ? `من ${FROM_EGP} جنيه لليلة الامتحان، ${SHORT_PLANS[1].egp} لأسبوع مادة، أو ${PLAN.egp} مرة واحدة للترم كله` : `${PLAN.egp} جنيه بس مرة واحدة، للترم كله وكل المواد`} — فودافون كاش أو InstaPay على الرقم الرسمي الظاهر جوه المنصة بس، وترفع صورة الإيصال. إحنا عمرنا ما هنكلمك على الخاص نطلب فلوس.`, `${OFFER_SHORT_PLANS ? `From EGP ${FROM_EGP} for exam night, ${SHORT_PLANS[1].egp} for a subject week, or ${PLAN.egp} once for the term` : `EGP ${PLAN.egp} once, for the whole term and every subject`}, via Vodafone Cash or InstaPay to the official number inside the platform only.`)],
    [tr("لو ما عجبنيش؟", "What if I don't like it?"), tr("جرّب الأول ببلاش من غير أي دفع. ولو اشتركت ومعجبكش، فلوسك ترجعلك كاملة خلال 7 أيام، مرة واحدة لكل طالب.", "Try it free first. If you subscribe and it's not for you, full refund within 7 days (once per student).")],
  ];
  const howSection = (
        <section className="wx-how" aria-label={tr("إزاي بيشتغل", "How it works")}>
          <h2>{tr("إزاي توقّع بيشتغل؟", "How does it work?")}</h2>
          <ol>
            <li><b>1</b><span><strong>{tr("ارفع اللي معاك", "Upload what you have")}</strong>{tr("الملزمة، أو المحاضرة، أو امتحانات السنين اللي فاتت — حتى صورة صفحة.", "Notes, a lecture or past papers — even one photo.")}</span></li>
            <li><b>2</b><span><strong>{tr("توقّع يرتّب المنهج", "Tawaqqa ranks the syllabus")}</strong>{tr("كل درس ومعاه احتمال إنه ييجي والسبب، من امتحانات مدرّسك أنت.", "Every topic with its chance and the reason, from your own teacher's exams.")}</span></li>
            <li><b>3</b><span><strong>{tr("تذاكر بخطة لحد الامتحان", "Study with a plan to exam day")}</strong>{tr("شرح بالمصري، وأسئلة، وامتحان تجريبي بأسلوب الممتحن.", "Explanations, questions and a mock in the examiner's style.")}</span></li>
          </ol>
          <button className="btn wx-dark wx-cta" onClick={start}>{tr("ابدأ ببلاش", "Start free")} <Ico d={I.arrow} size={18} /></button>
        </section>
  );
  return (
    <div className="landing lp wx">
      <InAppEscape startSmall />
      {cloud && GOOGLE_LOGIN && !inApp && <OneTap />}
      <header className={`wx-nav ${scrolled ? "scrolled" : ""}`} ref={navRef}>
        <div className="lp-wrap wx-nav-row">
          <a className="lp-brand wx-brand" href="#top" aria-label={tr("توقّع", "Tawaqqa")}>
            <span className="logo"><IconLogo /></span>
            <b>{tr("توقّع", "Tawaqqa")}</b>
          </a>
          <nav className="wx-links" aria-label={tr("أقسام الصفحة", "Page sections")}>
            <a href={ar ? "#quick" : "#try"}>{tr("جرّب دلوقتي", "Try it")}</a>
            <a href="#story">{tr("إزاي بيشتغل", "How it works")}</a>
            <a href="#pricing">{tr("السعر", "Pricing")}</a>
            <a href="#faq">{tr("الأسئلة", "FAQ")}</a>
          </nav>
          <div className="wx-nav-cta">
            <InstallApp variant="pill" />
            <button className="wx-lang" onClick={() => onLang(ar ? "en" : "ar")}>{ar ? "EN" : "ع"}</button>
            <button className="btn wx-ghost" onClick={start}>{tr("دخول", "Sign in")}</button>
            <button className="btn wx-dark wx-cta-sm" onClick={start}>{tr("ابدأ مجانًا", "Start free")}</button>
          </div>
        </div>
        <span className="wx-progress" aria-hidden />
      </header>

      {/* <main> (display: contents, so the layout is unchanged): screen readers can jump straight to the content. */}
      <main className="wx-main" style={{ display: "contents" }}>
      {/* ── HERO: the word becomes the ranking ── */}
      <section className={`wx-hero ${introDone ? "intro-done" : ""}${booted ? " no-enter" : ""}`} id="top" ref={hero.ref}>
        <div className="wx-hero-pin">
          <div className="wx-hero-bg" aria-hidden />
          <Particles word={tr("توقّع", "Tawaqqa")} bars={bars} progress={hero.progress} dir={ar ? "rtl" : "ltr"} onLock={revealHero} hold={hold} />
          {waiting && !SIMPLE_LANDING && <div className="wx-touch" aria-hidden><span className="wx-touch-ring" /><span className="wx-touch-text">{tr("المس الشاشة ✨", "Tap anywhere ✨")}</span></div>}
          <div className="wx-hero-top">
            <span className="wx-pill"><i />{tr("لكل طالب في مصر — ثانوي، أزهري، بكالوريا، وكل الجامعات", "For every student in Egypt — secondary, Azhar, Baccalaureate & every university")}</span>
          </div>
          <div className="wx-hero-intro">
            {/* One promise: from a «فاضلّك كام ساعة» video → the hours plan; otherwise → explain a lesson now. */}
            <h1 className="wx-h1">{ar && !fromVideo ? "مش فاهم درس أو محاضرة؟" : tr("فاضلّك كام ساعة على الامتحان؟", "Huge syllabus. Little time.")} <span className="wx-grad">{ar && !fromVideo ? "توقّع يشرحهولك بالمصري في ثواني." : tr("توقّع يعملك الخطة بالدقيقة.", "Know where to start.")}</span></h1>
            <p className="wx-lede">
              {tr("ارفع ", "Upload the ")}<span className="wx-rotor" aria-live="polite"><b key={w}>{words[w]}</b></span>{tr(" — وتوقّع يرتّبلك المنهج من الأهم للأقل، ويبنيلك خطة لحد الامتحان.", " — Tawaqqa ranks your syllabus by what matters and builds your plan to exam day.")}
            </p>
            <div className="wx-hero-cta">
              {ar && !fromVideo && <button className="btn wx-dark wx-cta" data-magnet onClick={toTry}>✨ جرّبه دلوقتي — من غير تسجيل <Ico d={I.arrow} size={18} /></button>}
              {ar && fromVideo && <button className="btn wx-dark wx-cta" data-magnet onClick={toHours}>⏳ اعملّي خطتي بالساعة <Ico d={I.arrow} size={18} /></button>}
              {!ar && <button className="btn wx-dark wx-cta" data-magnet onClick={start}>{stagePicked ? `Start free — ${cur.title}` : "Start free — any stage"} <Ico d={I.arrow} size={18} /></button>}
              <button type="button" className="wx-link wx-demo-btn" onClick={start}>{tr("عندك حساب؟ ادخل", "Have an account? Sign in")}</button>
            </div>
            <ul className="wx-trust">
              <li><Ico d={I.check} size={15} /> {tr("من غير فيزا", "No card needed")}</li>
              <li><Ico d={I.check} size={15} /> {tr("احتمالات مش ضمانات", "Probabilities, not guarantees")}</li>
              <li><Ico d={I.check} size={15} /> {tr("ملفاتك ليك إنت بس", "Your files stay yours")}</li>
            </ul>
            {/* A real student's own words, first thing on the page — only ones they agreed to share (never invented). */}
            {quotes[0]?.comment && (
              <figure className="wx-hero-quote">
                <blockquote>«{quotes[0].comment.length > 160 ? `${quotes[0].comment.slice(0, 157)}…` : quotes[0].comment}»</blockquote>
                <figcaption><span aria-label={`${quotes[0].rating}/5`}>{"★".repeat(quotes[0].rating)}</span> {quotes[0].first_name}{quotes[0].subject && !["توقّع", "اشتراك توقّع"].includes(quotes[0].subject) ? ` · ${quotes[0].subject}` : ""} · {quotes[0].subscriber ? tr("✅ مشترك في توقّع", "✅ Tawaqqa subscriber") : tr("طالب على توقّع", "Tawaqqa student")}</figcaption>
              </figure>
            )}
          </div>
          <div className="wx-chart-labels" aria-hidden={hero.step === 0}>
            {bars.map((b, i) => (
              <span key={i} className="wx-bar-label" style={{ ["--i" as string]: i, ["--pct" as string]: b.pct }}>
                <b dir="ltr">{b.pct}%</b><em>{barNames[i]}</em>
              </span>
            ))}
            <div className="wx-chart-cap">
              <b>{tr("ده نفس المنهج.. بعد ما توقّع رتّبه.", "Same syllabus — after Tawaqqa ranked it.")}</b>
              <span>{tr("من امتحانات مدرسك أنت · مثال توضيحي", "From your teacher's own exams · illustrative")}</span>
            </div>
          </div>
          <span className="wx-scroll-hint" aria-hidden><i /></span>
        </div>
      </section>

      {/* «صفحة سهلة»: what happens, in 3 steps, right under the promise. */}
      {simple && howSection}

      {/* 🧠 What's inside: the pipeline, a live smart board, the study methods (honest, no numbers). */}
      {TECH_BAND && !simple && <TechBand ar={ar} onStart={start} />}

      {/* ✨ Value before the wall: a real explanation first, sign-up after (to keep it). */}
      {ar && fromVideo && <div className="wx-hours"><HoursPlan where="landing" onDo={start} /></div>}
      {/* 🎓 The Baccalaureate in a minute: what counts, the 60% rule, how to gather the syllabus (#bac links here). */}
      {ar && (!simple || bacLink) && <BacGuide onStart={start} />}
      {ar && <section className="wx-quick" id="quick"><QuickTry initial={stage} onSave={saveAndSignIn} /></section>}

      {/* ⏳ What the videos promise: «ادخل على توقّع واكتبله: فاضلّي كام ساعة؟» — no account needed to see it. */}
      {ar && !fromVideo && <div className="wx-hours"><HoursPlan where="landing" onDo={start} /></div>}
      {ar && <ProofStrip />}
      <ReviewWall ar={ar} />
      {PROMISE_BAND && !simple && <PromiseBand ar={ar} onStart={start} />}

      {showAll && <>
      <section className="wx-numbers">
        <div className="lp-wrap wx-num-grid lp-reveal">
          <div><b data-count="880" data-prefix="+" data-suffix={tr(" ألف", "k")}>{tr("+880 ألف", "+880k")}</b><span>{tr("عدد طلاب الثانوية العامة في مصر 2026", "Thanaweya students in Egypt, 2026")}</span></div>
          <small className="wx-num-note">{tr("أرقام عن التعليم في مصر، مش عدد مستخدمينا.", "Figures about education in Egypt, not our user count.")}</small>
          <div><b data-count="4" data-prefix="+" data-suffix={tr(" مليون", "M")}>{tr("+4 مليون", "+4M")}</b><span>{tr("عدد طلاب الجامعات في مصر", "University students in Egypt")}</span></div>
          <div><b dir="ltr" data-count={UNIVERSITIES.length} data-prefix="" data-suffix="">{UNIVERSITIES.length}</b><span>{tr("جامعة · 27 محافظة", "universities · 27 governorates")}</span></div>
          <div><b dir="ltr" data-count={FROM_EGP} data-prefix="" data-suffix="">{FROM_EGP}</b><span>{OFFER_SHORT_PLANS ? tr(`جنيه تبدأ بيهم · والترم كله ${PLAN.egp}`, `EGP to start · whole term ${PLAN.egp}`) : tr("جنيه بس · الترم كله وكل المواد", "EGP · whole term, every subject")}</span></div>
        </div>
      </section>
      <UniMarquee ar={ar} />
      </>}

      {!simple && howSection}

      {!simple && <Story ar={ar} />}

      {showAll && <>
      {/* ── Telegram ── */}
      <section className="wx-wa" id="telegram">
        <div className="lp-wrap wx-wa-grid">
          <div className="wx-wa-head">
            <span className="wx-kicker light">{tr("مساعد توقّع على تيليجرام", "Tawaqqa on Telegram")}</span>
            <Split className="wx-h2 light" text={tr("مدرّسك الخاص في جيبك.. 24 ساعة، ومجاني.", "Your private tutor in your pocket — 24/7, free.")} />
            <span className="wx-wa-free">✈️ {tr("مجاني تمامًا · رسمي · من غير ما تسيب رقمك", "Completely free · official · no phone number needed")}</span>
          </div>
          {/* The demo plays first; the details follow it. */}
          <div className="wx-wa-phone"><Suspense fallback={null}><TelegramDemo ar={ar} /></Suspense></div>
          <div className="wx-wa-copy">
            <p className="wx-wa-lede">{tr("نفس المخ اللي على الموقع، بنفس موادك وتاريخك. اسأل في أي درس وإنت في المواصلات، اختبر نفسك بأسئلة بتتصحح في ثانية، وراجع ببطاقات بتعرف إمتى تفكّرك.", "The same brain as the website, with your material and history. Ask about any lesson on the bus, test yourself with instantly-marked questions, and review with cards that know when to remind you.")}</p>
            <ul className="wx-wa-list">
              <li><b>{tr("ربط بضغطة واحدة", "Linked in one tap")}</b><span>{tr("من الإعدادات دوس «افتح تيليجرام واربط» ← Start ← خلاص. من غير كود ولا باسورد.", "Settings → «Open Telegram & link» → Start. No code, no password.")}</span></li>
              <li><b>{tr("قايمة جاهزة تحت الشات", "A menu under the chat")}</b><span>{tr("جاهزيتي، طريقي لهدفي، اختبرني، بطاقة، الامتحان قرّب — ضغطة واحدة لكل حاجة.", "Readiness, my route, quiz me, a card, exam is close — one tap each.")}</span></li>
              <li><b>{tr("اختبار بيتصحح فورًا", "Instantly-marked quizzes")}</b><span>{tr("سؤال من الامتحان المتوقع، تختار، يقولك صح ولا غلط وليه — في نفس اللحظة.", "A question from the predicted exam: pick, and see right/wrong and why at once.")}</span></li>
              <li><b>{tr("بيعرف هدفك", "Knows your goal")}</b><span>{tr("بيقولك فاضلك كام على هدفك، وأقل مواضيع توصلك، وتقييمك بيحدّث الجاهزية على الموقع.", "How far you are from your goal, the fewest topics to get there; your ratings update the site.")}</span></li>
              <li><b>{tr("صباح الخير كل يوم ☀️", "Good morning, every day ☀️")}</b><span>{tr("رسالة الصبح: إنت فين، وتبدأ بإيه النهارده — بزرار واحد تبدأ.", "A morning message: where you are and what to start today — one tap to begin.")}</span></li>
              <li><b>{tr("بيحترم وقتك", "Respects your time")}</b><span>{tr("بيقف وقت الامتحانات الرسمية، و/stop يوقف الرسايل في أي وقت.", "Pauses during official exams; /stop ends messages any time.")}</span></li>
            </ul>
            <button className="btn wx-wa-btn" data-magnet onClick={start}><Ico d={I.chat} size={18} /> {tr("ابدأ واربط تيليجرام", "Start & link Telegram")}</button>
          </div>
        </div>
      </section>

      {/* ── tools ── */}
      <section className="wx-section" id="services">
        <div className="lp-wrap">
          <span className="wx-kicker">{tr("كل الأدوات", "Every tool")}</span>
          <Split className="wx-h2" text={tr("كل اللي محتاجه للمذاكرة.. في مكان واحد.", "Everything you need to study, in one place.")} />
          <div className="wx-bento lp-reveal" ref={bentoRef}>
            {(allTools ? services : services.slice(0, 4)).map((s, i) => (
              <article key={s.t} className={`wx-card ${s.cls}`} data-glow style={{ ["--i" as string]: i }}>
                <span className="wx-card-ico"><Ico d={s.icon} size={24} /></span>
                <b>{s.t}</b>
                <p>{s.d}</p>
              </article>
            ))}
          </div>
          {!allTools && <button type="button" className="btn wx-ghost wx-more-tools" onClick={() => setAllTools(true)}>{tr(`+ ${services.length - 4} أدوات كمان`, `+ ${services.length - 4} more tools`)}</button>}
          <p className="wx-honest"><Ico d={I.shield} size={18} /> {tr("مفيش امتحانات مسرّبة — بنحلل بس الامتحانات القديمة اللي إنت بترفعها. وأدوات الحل بتقف وقت امتحانات الثانوية العامة الرسمية.", "No leaked exams — we only analyse past papers you upload. Solving tools pause during official exam hours.")}</p>
        </div>
      </section>


      {/* ── «💬 أوضة الدفعة» ── */}
      <section className="wx-section wx-room-sec" id="room">
        <div className="lp-wrap wx-room-grid">
          <div className="wx-room-copy lp-reveal">
            <span className="wx-kicker">{tr("جديد · أوضة الدفعة", "New · Batch room")}</span>
            <Split className="wx-h2" text={tr("دفعتك كلها في أوضة واحدة.. ومحدش يعرف إنت مين.", "Your whole batch in one room — and nobody knows who you are.")} />
            <p className="wx-sub">{tr("اسأل في الحاجة اللي مكسوف تسأل فيها قدّام الناس. كل طالب بيظهر باسم حيوان بس (🦊 ثعلب 27) — لا اسم ولا صورة ولا رقم.", "Ask what you'd be shy to ask in public. Everyone shows as an animal nickname only — no name, photo or number.")}</p>
            <ul className="wx-room-points">
              <li>🎓 {tr("أوضة لكل دفعة: نفس الكلية والفرقة، أو نفس شعبة الثانوي أو الأزهر", "A room per batch: same faculty and year, or same Thanaweya/Azhar track")}</li>
              <li>🤖 {tr("محدش رد؟ توقّع يجاوب في ثواني", "No answer yet? Tawaqqa answers in seconds")}</li>
              <li>✅ {tr("صاحب السؤال بيعلّم على الحل الصح — والأفضل بيطلع فوق", "The asker marks the right answer — the best rises to the top")}</li>
              <li>🛡️ {tr("مفيش أرقام ولا لينكات ولا امتحانات متسربة — أوضة مذاكرة نضيفة", "No numbers, links or leaked exams — a clean study room")}</li>
            </ul>
            <button className="btn primary" data-magnet onClick={start}>{tr("ادخل أوضة دفعتك ببلاش", "Join your batch room — free")}</button>
          </div>
          <div className="wx-room-phone lp-reveal" aria-label={tr("مثال توضيحي", "Illustration")}>
            <div className="wx-room-top"><b>💬 {tr("أوضة الدفعة", "Batch room")}</b><small>{tr("مثال توضيحي", "Illustration")}</small></div>
            <div className="wx-room-msg"><span>🦊</span><div><b>{tr("ثعلب 27", "Fox 27")}</b><p>{tr("حد فاهم الفرق بين الـ mitosis والـ meiosis؟ مش داخلة دماغي 😅", "Anyone get mitosis vs meiosis? 😅")}</p></div></div>
            <div className="wx-room-msg ai"><span>🤖</span><div><b>{tr("توقّع", "Tawaqqa")}</b><p>{tr("الـ mitosis بتطلّع خليتين زي الأم، والـ meiosis بتطلّع 4 بنص الكروموسومات… 👇", "Mitosis makes 2 identical cells; meiosis makes 4 with half the chromosomes… 👇")}</p></div></div>
            <div className="wx-room-msg best"><span>🦁</span><div><b>{tr("أسد 18", "Lion 18")} <i>✅ {tr("ده الحل", "answer")}</i></b><p>{tr("افتكرها كده: mi = مثل بعض، mei = نُص 👌", "Remember: mi = mirror, mei = halve 👌")}</p></div></div>
          </div>
        </div>
      </section>

      {/* ── try it now ── */}
      <section className="wx-section wx-try-sec" id="try">
        <div className="lp-wrap wx-try-grid">
          <div className="wx-try-copy">
            <span className="wx-kicker">{tr("جرّب دلوقتي", "Try it now")}</span>
            <Split className="wx-h2 start" text={tr("قولّنا إنت مين.. والباقي علينا.", "Tell us who you are. We'll do the rest.")} />
            <div className="wx-stage" role="radiogroup" aria-label={tr("إنت في أنهي مرحلة؟", "Which stage are you in?")}>
              {stages.map((s) => (
                <button key={s.id} role="radio" aria-checked={stage === s.id} onClick={() => { setStage(s.id); setStagePicked(true); }}>
                  <b>{s.title}</b>
                  <small>{s.sub}</small>
                </button>
              ))}
            </div>
            <p className="wx-stage-line" aria-live="polite">{stageLine}</p>
            {stage === "uni" && (
              <div className="lp-faculty-picker wx-faculty">
                <label htmlFor="landing-faculty">{tr("كليتك", "Your faculty")}</label>
                <select id="landing-faculty" className="input" value={faculty} onChange={(event) => setFaculty(event.target.value)}>
                  <option value="">{tr("اختار كليتك لو تحب تشوف اقتراحات مواد", "Choose a faculty to see suggested subjects")}</option>
                  {FACULTIES.map((item) => <option key={item.id} value={item.id}>{ar ? item.ar : item.en}</option>)}
                </select>
              </div>
            )}
          </div>
          <div className="wx-try-card">
            <TutorStart suggestions={stage === "uni" && faculty ? subjectsFor(faculty).slice(0, 4).map((item) => ar ? item.ar : item.en) : []} signIn={cloud} onStart={(draft) => { onStudy(draft); setSheet(true); }} />
          </div>
        </div>
      </section>



      {!simple && <FightPrivate onStart={start} />}
      </>}

      <section className="wx-section" id="pricing">
        <div className="lp-wrap">
          <span className="wx-kicker">{tr("السعر", "Pricing")}</span>
          <Split className="wx-h2" text={tr("ادفع على قد امتحانك.", "Pay for what you need.")} />
          <p className="wx-sub">{OFFER_SHORT_PLANS ? tr(`جرّب ببلاش الأول. امتحانك بعد يومين؟ ${SHORT_PLANS[0].egp} جنيه. أسبوع لمادة؟ ${SHORT_PLANS[1].egp}. الترم كله؟ ${PLAN.egp}.`, `Try it free first. Exam in two days? EGP ${SHORT_PLANS[0].egp}. A week for one subject? ${SHORT_PLANS[1].egp}. The whole term? ${PLAN.egp}.`) : tr(`جرّب ببلاش الأول. وبعدها ${PLAN.egp} جنيه بس مرة واحدة: الترم كله، وكل المواد.`, `Try it free first. Then EGP ${PLAN.egp} once: the whole term, every subject.`)}</p>
          <div className="wx-pricing lp-reveal">
            <div className="wx-plan paid">
              <span className="wx-plan-badge">{tr("كل المواد في اشتراك واحد", "Every subject, one plan")}</span>
              <b className="wx-plan-name">{tr("الترم كله", "Whole term")}</b>
              <div className="wx-price">{PLAN.was > PLAN.egp && <s className="wx-was" dir="ltr">{PLAN.was}</s>}<span dir="ltr">{PLAN.egp}</span><small>{tr("جنيه — مرة واحدة", "EGP — once")}</small></div>
              <span className="wx-muted">{tr(`يعني حوالي ${perDay().egp} جنيه في اليوم لحد آخر الترم — أقل من تمن حصة واحدة`, `About ${perDay().egp} EGP a day until term end — less than one private lesson`)}</span>
              <ul>{(ar ? PLAN.featuresAr : PLAN.featuresEn).map((f) => <li key={f}><Ico d={I.check} size={16} /> {f}</li>)}</ul>
              <button className="btn block wx-light-btn" data-magnet onClick={start}>{tr(`ابدأ ببلاش واشترك بـ ${PLAN.egp} جنيه`, `Start free, then ${PLAN.egp} EGP`)}</button>
              <span className="wx-muted">{tr("فودافون كاش · InstaPay", "Vodafone Cash · InstaPay")}</span>
              <span className="wx-refund"><Ico d={I.shield} size={16} /> {tr("فلوسك ترجعلك كاملة خلال 7 أيام", "Full refund within 7 days")}</span>
            </div>
            {OFFER_SHORT_PLANS && <div className="wx-plan">
              <span className="wx-plan-badge">{tr("لما الامتحان يقرّب", "When the exam is close")}</span>
              <b className="wx-plan-name">{tr("باقات قصيرة", "Short passes")}</b>
              <div className="wx-price"><span dir="ltr">{SHORT_PLANS[0].egp}</span><small>{tr("جنيه · 3 أيام", "EGP · 3 days")}</small></div>
              <span className="wx-muted">{tr(`أو ${SHORT_PLANS[1].egp} جنيه لأسبوع تراجع فيه مادتك لحد الامتحان`, `Or EGP ${SHORT_PLANS[1].egp} for a week to revise one subject`)}</span>
              <ul>
                <li><Ico d={I.check} size={16} /> {tr("كل حاجة مفتوحة زي الترم بالظبط", "Everything unlocked, like the term plan")}</li>
                <li><Ico d={I.check} size={16} /> {tr("ولو كمّلت الترم، اللي دفعته بيتخصم", "Move to the term later and it's deducted")}</li>
              </ul>
              <button className="btn block ghost" onClick={start}>{tr(`ابدأ ببلاش — وبعدين ${SHORT_PLANS[0].egp} ج بس`, `Start free — then just EGP ${SHORT_PLANS[0].egp}`)}</button>
            </div>}
            <div className="wx-plan">
              <b className="wx-plan-name">{tr("مجاني", "Free")}</b>
              <div className="wx-price"><span dir="ltr">0</span><small>{tr("جنيه", "EGP")}</small></div>
              <ul>
                <li><Ico d={I.check} size={16} /> {tr("تحليل مادة كاملة بامتحاناتها القديمة", "One full subject analysis")}</li>
                <li><Ico d={I.check} size={16} /> {tr("أعلى 3 مواضيع متوقعة + أول 3 أيام من الخطة", "Top 3 topics + first 3 days of the plan")}</li>
                <li><Ico d={I.check} size={16} /> {tr("امتحان تجريبي بأسلوب الممتحن", "A mock exam in the examiner's style")}</li>
                <li><Ico d={I.check} size={16} /> {tr("3 أسئلة للمدرّس الذكي", "3 tutor questions")}</li>
                <li><Ico d={I.check} size={16} /> {tr("الجدول والتذكيرات ببلاش دايمًا", "Schedule & reminders — always free")}</li>
              </ul>
              <button className="btn block wx-ghost" onClick={start}>{tr("ابدأ مجانًا", "Start free")}</button>
            </div>
          </div>
        </div>
      </section>

      <section className="wx-section wx-faq-sec" id="faq">
        <div className="lp-wrap wx-faq">
          <span className="wx-kicker">{tr("أسئلة", "FAQ")}</span>
          <Split className="wx-h2" text={tr("أسئلة الطلاب والأهالي", "Questions from students & parents")} />
          {faq.map(([q, a]) => (
            <details key={q} name="faq">
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="wx-final">
        <div className="lp-wrap wx-final-in">
          <Split className="wx-final-h" text={tr("ذاكر بخطة، مش بخوف.", "Study with a plan, not with fear.")} />
          <p>{tr("أول تحليل ببلاش. خلال دقايق هتعرف تبدأ منين.", "Your first analysis is free. In minutes you'll know where to start.")}</p>
          <button className="btn wx-final-btn" data-magnet onClick={start}>{tr("ابدأ مجانًا دلوقتي", "Start free now")} <Ico d={I.arrow} size={18} /></button>
        </div>
      </section>

      </main>
      <footer className="wx-footer">
        <div className="lp-wrap wx-footer-row">
          <span className="lp-brand small"><span className="logo"><IconLogo /></span>© {new Date().getFullYear()} {tr("توقّع", "Tawaqqa")}</span>
          <span className="wx-footer-links">
            <a href="/privacy.html">{tr("سياسة الخصوصية", "Privacy")}</a>
            {SUPPORT_WHATSAPP && <a href={waLink(SUPPORT_WHATSAPP, tr("أهلًا فريق توقّع", "Hi Tawaqqa"))} target="_blank" rel="noreferrer">{tr("الدعم على واتساب", "WhatsApp support")}</a>}
          </span>
        </div>
      </footer>

      {demo && <Suspense fallback={null}><DemoSample stage={stage} onClose={() => setDemo(false)} onStart={() => { setDemo(false); start(); }} /></Suspense>}
      {sheet && (
        <div className="lp-sheet-back" onClick={closeSheet}>
          <div className="lp-sheet" role="dialog" aria-modal="true" aria-label={tr("ابدأ مجانًا", "Start free")} onClick={(e) => e.stopPropagation()}>
            <button className="lp-sheet-x" onClick={closeSheet} aria-label={tr("قفل", "Close")}>×</button>
            <span className="logo lp-sheet-logo"><IconLogo /></span>
            <h2>{kept ? `💾 احفظ شرح «${kept.length > 40 ? kept.slice(0, 38) + "…" : kept}»` : tr("ابدأ مجانًا", "Start free")}</h2>
            <p className="lp-sub">{kept ? (PHONE_LOGIN ? "سجّل برقم موبايلك وكلمة سر في ثانية، والشرح هيفتحلك جوه مع ٦ أسئلة عليه." : "سجّل بإيميل وكلمة سر في ثانية، والشرح هيفتحلك جوه مع ٦ أسئلة عليه.") : (PHONE_LOGIN ? tr("رقم موبايلك + كلمة سر تختارها… وخلاص. مجانًا ومن غير فيزا.", "Your phone number + a password. Free, no card.") : tr("ادخل بإيميل وكلمة سر في ثانية ومن غير فيزا.", "Email + password, in seconds. No card."))}</p>
            {/* No prices at sign-in: one job on this screen (prices stay in «السعر» below). */}
            {cloud ? (
              <div className="lp-sheet-body" id="start">
                {inApp && (
                  // Inside Instagram/Facebook/TikTok Google refuses to sign in: send them to the real browser, or email.
                  <div className="inapp-card" role="note">
                    <b>{tr(`⚠️ إنت فاتح من جوه ${INAPP_NAME[inApp] ?? "تطبيق تاني"}`, `⚠️ You're inside ${INAPP_NAME[inApp] ?? "another app"}`)}</b>
                    <span className="small">{tr("جوجل مش بيسمح بالدخول من هنا. افتح في المتصفح وادخل بجوجل في ثانية، أو ادخل بالإيميل تحت.", "Google blocks sign-in here. Open in your browser, or use email below.")}</span>
                    {openInBrowserUrl(escapeHref(inApp)) ? (
                      <a className="btn primary block" href={openInBrowserUrl(escapeHref(inApp))!}>{tr("🌐 افتح في Chrome وادخل بجوجل", "🌐 Open in Chrome")}</a>
                    ) : (
                      <span className="small"><b>{tr(`اضغط ⋯ فوق ← «${INAPP_ITEM[inApp] ?? "Open in browser"}»`, `Tap ⋯ → «${INAPP_ITEM[inApp] ?? "Open in browser"}»`)}</b></span>
                    )}
                  </div>
                )}
                {GOOGLE_LOGIN && !inApp && (
                  <>
                    <GoogleButton />
                    <div className="or-sep">{PHONE_LOGIN ? tr("أو برقم الموبايل / الإيميل", "or with phone / email") : tr("أو بالإيميل", "or with email")}</div>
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
