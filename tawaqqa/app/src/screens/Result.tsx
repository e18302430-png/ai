import { trackStep } from "../lib/track";
import { rememberTab } from "../lib/lastRoute";
import { GeneratedNote } from "../ui/GeneratedNote";
import { StudySession } from "../ui/StudySession";
import { topicQuestions } from "../lib/studySession";
import { MAP_ART, TopicMapArt } from "../ui/TopicMapArt";
import { arCount } from "../lib/arCount";
import { LectureReview } from "../ui/LectureReview";
import { ExamDebrief } from "../ui/ExamDebrief";
import { ExamEvidence } from "../ui/ExamEvidence";
import { useEffect, useMemo, useRef, useState } from "react";
import { shareCard } from "../lib/shareCard";
import { addMistakes } from "../lib/mistakes";
import { masteryFromExam } from "../lib/examMastery";
import { planFor } from "../lib/stats";
import { Share } from "@capacitor/share";
import type { AnalysisResult, DoctorSaid, Mode, MockQuestion, RankedTopic, SavedAnalysis } from "../lib/types";
import { daysUntil, toISODate, type PlanDay, type PlanTask } from "../lib/plan";
import { createChallenge, modeOf, recallCheck, report, solveMissingAnswers, ApiError, type RecallCheck } from "../lib/api";
import { TutorTab } from "./TutorTab";
import { Paywall } from "../ui/Paywall";
import { DEBRIEF_KEY } from "../ui/AfterExam";
import { FREE_TOPICS, lockedSummary, visibleTopicIds } from "../lib/paywall";
import { CardsTab } from "./CardsTab";
import { BubbleSheet } from "./BubbleSheet";
import { QBankTab } from "./QBankTab";
import { RouteTab } from "./RouteTab";
import { BookTool } from "./BookTool";
import { GradeBox } from "./GradeBox";
import { NextStepCard } from "../ui/NextStepCard";
import { Workflows } from "../ui/Workflows";
import { StagesStrip, StagesTab } from "../ui/Stages";
import { SolvedPapers } from "../ui/SolvedPapers";
import "../ui/home-simple.css";
import { LectureRecorder, LectureView } from "./LectureTool";
import { attachLecture, boostOf, doctorOn, doctorSaidOf, topicsFor } from "../lib/doctorSaid";
import { DoctorBadge, DoctorSaidStrip, LectureSavedNote } from "../ui/DoctorSaid";
import { FROM_EGP, waShare } from "../lib/config";
import { submitFeedback } from "../lib/cloudData";
import { cloud } from "../lib/supabase";
import { useNavState } from "../lib/nav";
import { STATE_LABEL, stateEvidence, topicStates, type TopicState } from "../lib/masteryState";
import { qTypeLabel } from "../lib/i18n";
import { IconExam, IconFlag, IconMap, IconMoon, IconPlan, IconShare } from "../ui/icons";
import { fmtDate, tierColor, useT } from "../ui/context";

export type Tab = "stages" | "route" | "map" | "files" | "papers" | "exam" | "plan" | "lectures" | "tutor" | "qbank" | "cards" | "book" | "summary";

/** Four doors, plain words: start here · explain · test me · my files. Everything else opens from «ابدأ هنا». */
const MAIN_TABS: Tab[] = ["map", "tutor", "exam", "files"];
/** Past papers, lectures and the book live together in «📂 ملفات المادة»; the old ids still open it. */
type FileSub = "papers" | "lectures" | "book";
const FILE_SUBS: Tab[] = ["papers", "lectures", "book"];

export function Result(props: {
  onAttempt?: (id: string) => void;
  /** All the student's subjects → a switcher at the top, so a 2nd/3rd upload never gets lost. */
  items?: SavedAnalysis[];
  onOpen?: (id: string) => void;
  item: SavedAnalysis;
  initialTab?: Tab;
  taskId?: string;
  /** Free trial: only the top 3 topics are visible on the map. */
  paid?: boolean;
  onUpgrade?: () => void;
  /** «💬 اسأل دفعتك» on a topic → the batch room with the question started. */
  onAskBatch?: (topic: string) => void;
  demo: boolean;
  onNew?: () => void;
  onBack: () => void;
  onChange: (a: SavedAnalysis) => void;
  onDelete: () => void;
}) {
  const { t, lang } = useT();
  // «tab|fileSub» in one value: every tab the student opens is one step of «رجوع» (lib/nav.ts).
  const [view, setView] = useNavState<string>(FILE_SUBS.includes(props.initialTab as Tab) ? `files|${props.initialTab}` : `${props.initialTab ?? "map"}|`);
  const tab = view.split("|")[0] as Tab;
  const fileSub = (view.split("|")[1] || null) as FileSub | null;
  const setFileSub = (x: FileSub) => setView(`files|${x}`);
  const setTab = (x: Tab) => {
    if (FILE_SUBS.includes(x)) setView(`files|${x}`); else setView(`${x}|${x === "files" ? fileSub ?? "" : ""}`);
  };
  const { item } = props;
  const r = item.result;
  // A reload reopens this same tab (lib/lastRoute.ts).
  useEffect(() => { rememberTab(r.id, tab === "files" && fileSub ? fileSub : tab); }, [r.id, tab, fileSub]);
  const openStage = (topicId: string) => { setView(`stages|${topicId}`); window.scrollTo({ top: 0, behavior: "smooth" }); };
  // Lectures saved before «⭐ الدكتور قال مهم» existed: build the index once and save it, so Telegram sees it too.
  const needsIndex = !!item.extras?.lectures?.length && !item.extras?.doctorSaid;
  useEffect(() => {
    if (needsIndex) props.onChange({ ...item, extras: { ...(item.extras ?? {}), doctorSaid: doctorSaidOf(item) } });
  }, [needsIndex]); // eslint-disable-line react-hooks/exhaustive-deps

  async function share() {
    try {
      await Share.share({ title: t.appName, text: t.share_text(r.meta.subject), dialogTitle: t.share });
    } catch {
      /* user cancelled or unsupported */
    }
  }

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: "map", label: t.tab_map, icon: <IconMap /> },
    { id: "stages", label: lang === "ar" ? "🎯 ذاكر المهم بس" : "🎯 Key stages", icon: <IconFlag /> },
    { id: "files", label: lang === "ar" ? "📂 ملفات المادة" : "📂 Files", icon: <IconExam /> },
    { id: "papers", label: lang === "ar" ? `🧾 امتحاناتك${r.examPapers?.length ? ` (${r.examPapers.length})` : ""}` : "Solved papers", icon: <IconExam /> },
    { id: "route", label: lang === "ar" ? "🏁 أقصر طريق لهدفك" : "Route", icon: <IconFlag /> },
    { id: "exam", label: t.tab_exam, icon: <IconExam /> },
    { id: "plan", label: t.tab_plan, icon: <IconPlan /> },
    { id: "lectures", label: lang === "ar" ? "المحاضرات" : "Lectures", icon: <IconPlan /> },
    { id: "tutor", label: lang === "ar" ? "🧑‍🏫 ذاكر معايا" : "Tutor", icon: <IconPlan /> },
    { id: "qbank", label: lang === "ar" ? "❓ أسئلة تدريب" : "Practice questions", icon: <IconPlan /> },
    { id: "cards", label: lang === "ar" ? "🃏 بطاقات مراجعة" : "Review cards", icon: <IconPlan /> },
    { id: "book", label: lang === "ar" ? "الكتاب" : "Book", icon: <IconPlan /> },
    { id: "summary", label: t.tab_summary, icon: <IconMoon /> },
  ];

  const ar = lang === "ar";
  const DOORS: { id: Tab; icon: string; label: string }[] = [
    { id: "map", icon: "🎯", label: ar ? "ابدأ هنا" : "Start" },
    { id: "tutor", icon: "🧑‍🏫", label: ar ? "اشرحلي" : "Explain" },
    { id: "exam", icon: "📝", label: ar ? "اختبرني" : "Test me" },
    { id: "files", icon: "📂", label: ar ? "ملفاتي" : "My files" },
  ];
  /** Everything else in the subject, one tap from «ابدأ هنا» (no hidden «المزيد» menu). */
  const subjectTools: { id: Tab; icon: string; t: string; d: string }[] = [
    { id: "plan", icon: "📅", t: ar ? "خطة كل يوم" : "Daily plan", d: ar ? "تذاكر إيه النهارده" : "What to study today" },
    { id: "route", icon: "🏁", t: ar ? "أقصر طريق لهدفك" : "Shortest route", d: ar ? "أقل دروس لأعلى درجة" : "Fewest lessons, top mark" },
    { id: "qbank", icon: "❓", t: ar ? "أسئلة تدريب" : "Practice questions", d: ar ? "سؤال سؤال بالحل" : "One by one, with answers" },
    { id: "cards", icon: "🃏", t: ar ? "بطاقات مراجعة" : "Review cards", d: ar ? "راجع قبل ما تنسى" : "Before you forget" },
    { id: "summary", icon: "🌙", t: ar ? "ورقة ليلة الامتحان" : "Night-before sheet", d: ar ? "كل المهم في صفحة" : "Essentials on one page" },
    { id: "papers", icon: "🧾", t: ar ? "امتحاناتي محلولة" : "Solved papers", d: r.examPapers?.length ? (ar ? `${arCount(r.examPapers.length, "exam")} بالحل` : `${r.examPapers.length} solved`) : (ar ? "ارفع امتحان ونحلّه" : "Upload one") },
  ];

  return (
    <main className="screen wide">
      <header className="topbar">
        <button className="btn res-home" onClick={props.onBack}>
          🏠 {lang === "ar" ? "الرئيسية" : "Home"}
        </button>
        <span className="row" style={{ gap: 8 }}>
          <button className="btn story-btn" onClick={() => shareCard(r, lang)}>📸 {lang === "ar" ? "ستوري" : "Story"}</button>
          <button className="icon-btn" onClick={share} aria-label={t.share}>
            <IconShare />
          </button>
        </span>
      </header>

      {(props.items?.length ?? 0) > 1 && props.onOpen && (
        <nav className="subj-switch" aria-label={lang === "ar" ? "موادك" : "Your subjects"}>
          {props.items!.map((x) => (
            <button key={x.result.id} className={x.result.id === r.id ? "on" : ""} aria-current={x.result.id === r.id ? "page" : undefined} onClick={() => x.result.id !== r.id && props.onOpen!(x.result.id)} dir="auto">
              📚 {x.result.meta.subject}
            </button>
          ))}
          {props.onNew && <button className="add" onClick={props.onNew}>➕ {lang === "ar" ? "مادة جديدة" : "New"}</button>}
        </nav>
      )}

      <section className="result-head rh">
        <div className="rh-title">
          <h2 dir="auto">{r.meta.subject}</h2>
          {item.examDate && <span className="rh-days">⏳ {t.days_left(daysUntil(item.examDate))}</span>}
        </div>
        <details className="rh-more">
          <summary>{lang === "ar" ? "ℹ️ تفاصيل التحليل" : "ℹ️ Analysis details"}</summary>
          <div className="row wrap" style={{ gap: 6 }}>
            {r.meta.track && <span className="pill">{r.meta.track}{r.meta.teacher ? ` · ${r.meta.teacher}` : ""}</span>}
            <span className={r.confidence === "high" ? "pill brand" : "pill"}>
              {t.confidence}: {r.confidence === "high" ? t.conf_high : r.confidence === "medium" ? t.conf_medium : t.conf_low}
            </span>
            <span className="pill">{t.disclaimer_short}</span>
            {r.meta.mode && <span className="pill">🌐 {r.meta.mode === "mixed" ? (lang === "ar" ? "إنجليزي + شرح عربي" : "English + Arabic notes") : r.meta.mode === "en" ? "English" : "العربية"}</span>}
          </div>
          {!!r.detectedFiles?.length && <DetectedFiles files={r.detectedFiles} />}
        </details>
        {props.demo && <div className="banner">{t.demo_banner}</div>}
        {r.readNote && <div className="banner" role="note">{r.readNote}</div>}
      </section>

      {/* Four doors that always fit on a phone; a tool opened from «ابدأ هنا» lights «ابدأ هنا» and shows the way back. */}
      <nav className="res-doors" role="tablist" aria-label={r.meta.subject}>
        {DOORS.map((x) => {
          const on = x.id === tab || (x.id === "map" && !MAIN_TABS.includes(tab));
          return (
            <button key={x.id} role="tab" aria-selected={on} className={on ? "on" : ""} onClick={() => setTab(x.id)}>
              <span aria-hidden>{x.icon}</span>{x.label}
            </button>
          );
        })}
      </nav>
      {!MAIN_TABS.includes(tab) && (
        <div className="res-crumb">
          <button className="link-btn" onClick={() => setTab("map")}>{lang === "ar" ? "→ ابدأ هنا" : "← Start here"}</button>
          <b>{tabs.find((x) => x.id === tab)?.label}</b>
        </div>
      )}

      {/* Guidance lives on the overview tab only, so every other tab opens straight on its content. */}
      {tab === "map" && (
        <>
          <StagesStrip item={item} paid={props.paid ?? true} onOpen={openStage} />
          <div style={{ marginBottom: 14 }}>
            <NextStepCard item={item} onGo={(x) => { setTab(x); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
          </div>
          <section className="res-tools" aria-label={ar ? "كل أدوات المادة" : "Subject tools"}>
            <h3>🧰 {ar ? "كل حاجة في المادة" : "Everything in this subject"}</h3>
            <div>
              {subjectTools.map((x) => (
                <button key={x.id} type="button" onClick={() => { setTab(x.id); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                  <span aria-hidden>{x.icon}</span><b>{x.t}</b><small>{x.d}</small>
                </button>
              ))}
            </div>
          </section>
          <h3 className="res-map-title">🔮 {ar ? "إيه الأكتر احتمالًا في امتحانك؟" : "What's likely to come?"}</h3>
        </>
      )}
      {tab === "map" && <MapTab item={item} onChange={props.onChange} paid={props.paid ?? true} onUpgrade={props.onUpgrade} onAskBatch={props.onAskBatch} />}
      {tab === "files" && <FilesTab item={item} sub={fileSub} setSub={setFileSub} onChange={props.onChange} onUpgrade={props.onUpgrade} onAttempt={props.onAttempt} onAsk={() => { try { sessionStorage.setItem("tawaqqa.tutorStart", "explain"); } catch { /* opens anyway */ } setTab("tutor"); window.scrollTo({ top: 0, behavior: "smooth" }); }} />}
      {tab === "stages" && <StagesTab key={fileSub ?? ""} item={item} onChange={props.onChange} paid={props.paid ?? true} onUpgrade={props.onUpgrade} startId={fileSub} />}
      {tab === "route" && <RouteTab item={item} onChange={props.onChange} paid={props.paid ?? true} onUpgrade={props.onUpgrade} onOpen={setTab} />}
      {tab === "exam" && <ExamTab item={item} paid={props.paid ?? true} onUpgrade={props.onUpgrade} onChange={props.onChange} />}
      {tab === "plan" && <PlanTab taskId={props.taskId} item={item} onChange={props.onChange} paid={props.paid ?? true} onUpgrade={props.onUpgrade} />}
      {tab === "tutor" && <TutorTab item={item} onUpgrade={props.onUpgrade} />}
      {tab === "qbank" && <QBankTab item={item} onChange={props.onChange} onUpgrade={props.onUpgrade} paid={props.paid ?? true} />}
      {tab === "cards" && <CardsTab item={item} onChange={props.onChange} visibleOnly={props.paid === false ? visibleTopicIds(item.result) : undefined} onUpgrade={props.onUpgrade} />}
      {tab === "summary" && <SummaryTab item={item} paid={props.paid ?? true} onUpgrade={props.onUpgrade} />}

      {tab === "map" && (
        <details className="map-why" style={{ marginTop: 14 }}>
          <summary>🚀 {lang === "ar" ? "مش عارف تبدأ منين؟ مسارات جاهزة خطوة بخطوة" : "Not sure where to start? Step-by-step paths"}</summary>
          <Workflows item={item} tab={tab} onTab={setTab} compact />
        </details>
      )}
      {tab === "map" && (
        <div style={{ marginTop: 28, textAlign: "center" }}>
          <button className="link-btn muted-link" onClick={props.onDelete}>{t.delete_analysis}</button>
        </div>
      )}

    </main>
  );
}

/* ---------------- Prediction map ---------------- */

const GROUPS: { tiers: RankedTopic["tier"][]; ar: [string, string]; en: [string, string]; cls: string }[] = [
  { tiers: ["very_likely"], ar: ["🔥 الأكتر تكرارًا", "ابدأ بيهم — دول قلب الامتحان"], en: ["🔥 Very likely", "Start here — the core of the exam"], cls: "hot" },
  { tiers: ["likely"], ar: ["⚡ محتمل", "بعد ما تخلّص اللي فوق"], en: ["⚡ Likely", "Right after the ones above"], cls: "warm" },
  { tiers: ["possible", "unlikely"], ar: ["💤 احتمال أقل", "آخر حاجة لو الوقت سمح"], en: ["💤 Less likely", "Last, if time allows"], cls: "cool" },
];

function MapTab({ item, onChange, paid, onUpgrade, onAskBatch }: { item: SavedAnalysis; onChange: (a: SavedAnalysis) => void; paid: boolean; onUpgrade?: () => void; onAskBatch?: (topic: string) => void }) {
  // Opened from Home «خرجت من الامتحان؟»: start with the debrief open and in view.
  const debriefRef = useRef<HTMLDetailsElement>(null);
  const [debriefOpen] = useState(() => { try { const id = sessionStorage.getItem(DEBRIEF_KEY); if (id === item.result.id) { sessionStorage.removeItem(DEBRIEF_KEY); return true; } } catch { /* private mode */ } return false; });
  useEffect(() => { if (debriefOpen) { const t = setTimeout(() => debriefRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 300); return () => clearTimeout(t); } }, [debriefOpen]);
  const { t, lang } = useT();
  const ar = lang === "ar";
  const r = item.result;
  const [open, setOpen] = useState<string | null>(null);
  const states = useMemo(() => topicStates(item), [item]);

  const seen = r.topics[0]?.exams_seen ?? 0;
  const top = [...r.topics].sort((a, b) => b.times_asked - a.times_asked || b.probability - a.probability)[0];
  const teacher = r.meta.teacher || (ar ? (r.meta.level === "thanaweya" ? "الوزارة" : "مدرسك") : "your examiner");
  const rank = new Map(r.topics.map((tp, i) => [tp.id, i]));
  const strong = r.topics.filter((tp) => (item.mastery[tp.id] ?? 0) === 2).length;
  const hot = r.topics.filter((tp) => tp.tier === "very_likely");
  const hotLeft = hot.filter((tp) => (item.mastery[tp.id] ?? 0) < 2).length;
  const reveal = (id: string) => {
    setOpen(id);
    requestAnimationFrame(() => document.getElementById("ranked-topic-" + id)?.scrollIntoView({ block: "start", behavior: "smooth" }));
  };
  const L = !paid ? lockedSummary(r) : null;

  return (
    <div className="stack map2">
      <div className="map-sum">
        <div className="hot"><b>{hot.length}</b><span>{ar ? "مواضيع بتتكرر أكتر" : "most repeated topics"}</span></div>
        <div className="ok"><b>{strong}<small>/{r.topics.length}</small></b><span>{ar ? "قفلتهم ✅" : "mastered"}</span></div>
        <div><b>{hotLeft}</b><span>{ar ? "فاضلين من المهم" : "key ones left"}</span></div>
      </div>
      {MAP_ART && (
        <TopicMapArt
          subject={r.meta.subject}
          topics={r.topics}
          mastery={item.mastery}
          locked={(id) => !paid && (rank.get(id) ?? 0) >= FREE_TOPICS}
          onPick={(id) => { if (!paid && (rank.get(id) ?? 0) >= FREE_TOPICS) { onUpgrade?.(); return; } reveal(id); }}
        />
      )}
      <DoctorSaidStrip item={item} max={3} onTopic={reveal} />
      <p className="map-how">{ar ? "👇 المواضيع مترتبة من الأهم للأقل. دوس على أي موضوع تشوف أهم نقطه وتقيّم نفسك فيه." : "👇 Topics are ordered from most to least likely. Tap one to see its key points and rate yourself."}</p>

      {GROUPS.map((g) => {
        // Within a tier, what the doctor stressed comes first (stable otherwise).
        const list = r.topics.filter((tp) => g.tiers.includes(tp.tier)).map((tp, i) => ({ tp, i, b: boostOf(doctorOn(item, tp.id)) })).sort((a, b) => b.b - a.b || a.i - b.i).map((x) => x.tp);
        if (!list.length) return null;
        const done = list.filter((tp) => (item.mastery[tp.id] ?? 0) === 2).length;
        return (
          <section key={g.cls} className={`map-group ${g.cls}`}>
            <header>
              <div><h3>{(ar ? g.ar : g.en)[0]} <em>{list.length}</em></h3><small>{(ar ? g.ar : g.en)[1]}</small></div>
              <span className="mg-done">{done}/{list.length} ✅</span>
            </header>
            <div className="topics-grid">
              {list.map((tp) => {
                const locked = !paid && (rank.get(tp.id) ?? 0) >= FREE_TOPICS;
                return (
                  <div key={tp.id} className={locked ? "locked" : undefined} aria-hidden={locked || undefined}>
                    <TopicCard
                      tp={tp}
                      doctor={doctorOn(item, tp.id)}
                      open={!locked && open === tp.id}
                      onToggle={() => !locked && setOpen(open === tp.id ? null : tp.id)}
                      mastery={item.mastery[tp.id] ?? 0}
                      state={states.get(tp.id)}
                      item={item}
                      onMastery={(m) => {
                        const mastery = { ...item.mastery, [tp.id]: m };
                        onChange({ ...item, mastery });
                        // «قوي» → close it and walk straight to the next topic still to study.
                        if (m === 2) {
                          const next = r.topics.find((x, i) => (mastery[x.id] ?? 0) < 2 && (paid || i < FREE_TOPICS));
                          if (next) reveal(next.id); else setOpen(null);
                        }
                      }}
                      analysisId={r.id}
                      onAskBatch={onAskBatch}
                    />
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}

      {L && L.count > 0 && (
        <Paywall
          headline={ar ? `فاضل ${arCount(L.count, "topic")}، منهم ${L.high} احتمالهم عالي ولسه ما شفتهمش` : `${L.count} more topics — ${L.high} of them high-probability`}
          value={ar ? `المواضيع المقفولة فيها حوالي ${L.mass}% من وزن الامتحان المتوقع. افتحها وذاكر بالترتيب الصح.` : `Locked topics hold about ${L.mass}% of the expected exam weight.`}
          cta={ar ? `افتح الخريطة كاملة — من ${FROM_EGP} ج بس` : `Unlock the full map — from EGP ${FROM_EGP}`}
          onUpgrade={onUpgrade}
          subject={r.meta.subject}
        />
      )}

      <details className="map-why">
        <summary>🔎 {ar ? "ليه رتبناها كده؟ (الدليل وأسلوب الممتحن)" : "Why this order? (evidence & examiner style)"}</summary>
        <div className="stack">
          {seen >= 2 && top && top.times_asked > 0 ? (
            <div className="evidence-card">
              <span className="ev-ico" aria-hidden>🔎</span>
              <div>
                <b>{ar ? `حللنا ${seen} امتحانات لـ${teacher}.` : `We analysed ${seen} of ${teacher}'s past exams.`}</b>
                <p>{ar ? <>«{top.name}» اتسأل <mark>{top.times_asked} من {seen}</mark>{top.last_asked ? `، وآخر مرة ${top.last_asked}` : ""}. الترتيب ده من عدّ أسئلة ورقك أنت — مش من إحساس.</> : <>“{top.name}” was asked <mark>{top.times_asked} of {seen}</mark> times{top.last_asked ? `, last in ${top.last_asked}` : ""}. Counted from your own papers.</>}</p>
              </div>
            </div>
          ) : seen < 2 ? (
            <div className="evidence-card low">
              <span className="ev-ico" aria-hidden>💡</span>
              <div>
                <b>{ar ? "عدد الامتحانات القديمة أقل من اتنين." : "Fewer than two past papers."}</b>
                <p>{ar ? "ضيف امتحان قديم واحد أو اتنين، والخريطة هتتحسب من أسئلة الممتحن نفسه وتبقى أدق." : "Add one or two past exams and the map will be counted from the examiner's own questions."}</p>
              </div>
            </div>
          ) : null}
          {r.confidence_reason && <p className="muted small">{r.confidence_reason}</p>}
          <ExamEvidence result={r} paid={paid} review={reveal} />
          {r.examiner_style.summary && (
            <div className="card stack" style={{ gap: 6 }}>
              <b>{t.examiner}</b>
              <p className="small">{r.examiner_style.summary}</p>
              <div className="row wrap" style={{ gap: 6 }}>
                {r.examiner_style.type_mix.map((m) => (
                  <span key={m.type} className="pill">{qTypeLabel[lang][m.type] ?? m.type} {Math.round(m.share * 100)}%</span>
                ))}
              </div>
              <ReportButton analysisId={r.id} itemRef="examiner_style" content={r.examiner_style.summary} />
            </div>
          )}
        </div>
      </details>

      <details className="map-why" open={debriefOpen} ref={debriefRef}>
        <summary>🧾 {ar ? "خرجت من الامتحان؟ سجّل الأسئلة اللي افتكرتها" : "Just sat the exam? Log what you remember"}</summary>
        <ExamDebrief key={r.id} item={item} paid={paid} onChange={onChange} />
      </details>

      <FeedbackCard item={item} />
      <p className="muted small">{r.disclaimer}</p>
    </div>
  );
}

function TopicCard(props: {
  tp: RankedTopic;
  open: boolean;
  onToggle: () => void;
  mastery: 0 | 1 | 2;
  onMastery: (m: 0 | 1 | 2) => void;
  state?: TopicState;
  item?: SavedAnalysis;
  analysisId: string;
  doctor?: DoctorSaid | null;
  onAskBatch?: (topic: string) => void;
}) {
  const { t, lang } = useT();
  const { tp } = props;
  const color = tierColor(tp.probability);
  const pct = Math.round(tp.probability * 100);
  return (
    <article className="card topic" id={"ranked-topic-" + tp.id}>
      <button className="topic-head" onClick={props.onToggle} aria-expanded={props.open}>
        <div className="pct" style={{ color }}>
          {pct}<small>%</small>
        </div>
        <div style={{ minWidth: 0 }}>
          <h3>{tp.name}</h3>
          <div className="meta">
            {props.doctor && <DoctorBadge count={props.doctor.count} />}
            {props.state ? (props.state.state !== "new" && <span className={`tm ${STATE_LABEL[props.state.state].cls}`} title={stateEvidence(props.state, lang === "ar")}>{STATE_LABEL[props.state.state].emoji} {lang === "ar" ? STATE_LABEL[props.state.state].ar : STATE_LABEL[props.state.state].en}</span>)
              : props.mastery === 2 ? <span className="tm ok">✅ {lang === "ar" ? "قفلته" : "Mastered"}</span> : props.mastery === 1 ? <span className="tm mid">🟡 {lang === "ar" ? "نص نص" : "So-so"}</span> : null}
            {tp.chapter && <span>{tp.chapter}</span>}
            {tp.exams_seen > 0 && <span>{tp.times_asked > 0 ? t.asked_x_of_y(tp.times_asked, tp.exams_seen) : t.never_asked}</span>}
          </div>
          {tp.exams_seen > 0 && tp.exams_seen <= 12 && (
            <div className="asked-dots" aria-label={t.asked_x_of_y(tp.times_asked, tp.exams_seen)}>
              {Array.from({ length: tp.exams_seen }, (_, i) => <i key={i} className={i < tp.times_asked ? "on" : ""} style={i < tp.times_asked ? { background: color } : undefined} />)}
            </div>
          )}
          <div className="heat"><span style={{ width: `${pct}%`, background: color }} /></div>
        </div>
      </button>
      {props.open && (
        <div className="details">
          {props.doctor && (
            <div className="ds-quote">
              <b>⭐ {lang === "ar" ? "الدكتور قال:" : "The doctor said:"}</b>
              {props.doctor.quotes.map((q, i) => <div key={i}><q dir="auto">{q.quote}</q> <small>🎙️ {q.title}{q.time ? ` · ${q.time}` : ""}</small></div>)}
            </div>
          )}
          {props.state && props.state.state !== "new" && <div className="small muted">📊 {lang === "ar" ? "حالتك في الدرس ده: " : "Your state here: "}<b>{lang === "ar" ? STATE_LABEL[props.state.state].ar : STATE_LABEL[props.state.state].en}</b> — {stateEvidence(props.state, lang === "ar")}</div>}
          {props.item && <SessionLauncher item={props.item} tp={tp} mastery={props.mastery} onMastery={props.onMastery} />}
          <RecallPanel tp={tp} analysisId={props.analysisId} />
          {tp.why && (
            <div><b>{t.evidence}: </b><span>{tp.why}</span></div>
          )}
          {tp.emphasis_evidence.length > 0 && (
            <div className="row wrap" style={{ gap: 6 }}>
              {tp.emphasis_evidence.map((e, i) => <span key={i} className="pill brand">“{e}”</span>)}
            </div>
          )}
          <div className="signals">
            <div><b>{Math.round(tp.signals.frequency * 100)}</b>{lang === "ar" ? "التكرار" : "Frequency"}</div>
            <div><b>{Math.round(tp.signals.emphasis * 100)}</b>{lang === "ar" ? "تركيز المدرس" : "Emphasis"}</div>
            <div><b>{Math.round(tp.signals.coverage * 100)}</b>{lang === "ar" ? "حجمه في المنهج" : "Coverage"}</div>
          </div>
          {tp.key_points.length > 0 && (
            <div>
              <b>{t.key_points}</b>
              <ul>{tp.key_points.map((k, i) => <li key={i}>{k}</li>)}</ul>
            </div>
          )}
          {tp.likely_question_forms.length > 0 && (
            <div>
              <b>{t.forms}</b>
              <ul>{tp.likely_question_forms.map((k, i) => <li key={i}>{k}</li>)}</ul>
            </div>
          )}
          <div className="row between wrap">
            <div className="field">
              <span className="small">{t.mastery}</span>
              <div className="seg" role="group">
                {([0, 1, 2] as const).map((m) => (
                  <button key={m} aria-pressed={props.mastery === m} onClick={() => props.onMastery(m)}>
                    {[t.m0, t.m1, t.m2][m]}
                  </button>
                ))}
              </div>
            </div>
            {props.onAskBatch && <button type="button" className="btn ghost sm" onClick={() => props.onAskBatch!(tp.name)}>💬 {lang === "ar" ? "اسأل دفعتك فيه" : "Ask your batch"}</button>}
            <ReportButton analysisId={props.analysisId} itemRef={`topic:${tp.id}`} content={JSON.stringify({ name: tp.name, why: tp.why, key_points: tp.key_points, forms: tp.likely_question_forms })} />
          </div>
        </div>
      )}
    </article>
  );
}

function ReportButton({ analysisId, itemRef, content }: { analysisId: string; itemRef: string; content: string }) {
  const { t } = useT();
  const [state, setState] = useState<"idle" | "sent" | "failed">("idle");
  if (state === "sent") return <span className="muted small">{t.report_thanks}</span>;
  return (
    <button
      className="link-btn row"
      style={{ gap: 4 }}
      onClick={async () => {
        const reason = window.prompt(t.report_prompt);
        if (reason === null) return;
        setState((await report(analysisId, itemRef, reason, content)) ? "sent" : "failed");
      }}
    >
      <span style={{ width: 16, height: 16, display: "inline-flex" }}><IconFlag /></span>
      {state === "failed" ? t.report_failed : t.report}
    </button>
  );
}

/* ---------------- Mock exam ---------------- */

function ExamTab({ item, paid, onUpgrade, onChange }: { item: SavedAnalysis; paid: boolean; onUpgrade?: () => void; onChange?: (a: SavedAnalysis) => void }) {
  const { t, lang } = useT();
  const exam = item.result.mock_exam;
  // Answers live in this tab only: keep them for the session so a trip to «اشرحلي» (or back) doesn't wipe a half-done exam.
  const saveKey = `tawaqqa.mock.${item.result.id}`;
  const saved = useMemo(() => {
    try { return JSON.parse(sessionStorage.getItem(saveKey) || "null") as { answers?: Record<number, number>; sure?: Record<number, boolean>; submitted?: boolean } | null; } catch { return null; }
  }, [saveKey]);
  const [answers, setAnswers] = useState<Record<number, number>>(() => saved?.answers ?? {});
  const [submitted, setSubmitted] = useState(() => !!saved?.submitted);
  const [shown, setShown] = useState<Record<number, boolean>>({});
  /** «واثق؟» — certainty per answer → calibration mirror after submitting (certainty-based marking). */
  const [sure, setSure] = useState<Record<number, boolean>>(() => saved?.sure ?? {});
  useEffect(() => {
    try { sessionStorage.setItem(saveKey, JSON.stringify({ answers, sure, submitted })); } catch { /* private mode: nothing kept */ }
  }, [saveKey, answers, sure, submitted]);

  const objective = exam.questions.filter((q) => q.correct_option !== null && q.options.length > 0);
  const score = objective.filter((q) => answers[q.n] === q.correct_option).length;
  const [bubble, setBubble] = useState(false);
  useEffect(() => { trackStep("mock", "open"); }, []);
  if (bubble) return <BubbleSheet questions={exam.questions} minutesPerQuestion={item.result.meta.level === "thanaweya" ? 1.5 : 2} revealAnswers={paid} onExit={() => setBubble(false)} />;
  if (!exam.questions.length) return (
    <div className="card" style={{ textAlign: "center", padding: 24 }}>
      <p style={{ margin: 0 }}>{lang === "ar" ? "⏳ الامتحان التجريبي ماخلصش المرة دي عشان الوقت — باقي التحليل كامل. جرّب «📝 اختبرني» من تبويب البطاقات أو حلّل تاني بعد شوية." : "The mock exam didn't finish in time — the rest of the analysis is complete."}</p>
    </div>
  );

  return (
    <div className="stack">
      {objective.length >= 3 && (
        <button className="card bubble-cta" onClick={() => setBubble(true)}>
          <span aria-hidden>⏱️</span>
          <span>
            <b>{lang === "ar" ? "محاكي البابل شيت" : "Bubble-sheet simulator"}</b>
            <span className="muted small" style={{ display: "block" }}>{lang === "ar" ? "حل الأسئلة بالوقت على ورقة إجابة زي الامتحان الحقيقي، واعرف الوقت راح فين." : "Timed, on a real-style answer sheet — see where your time went."}</span>
          </span>
        </button>
      )}
      <ChallengeCard item={item} />
      <div className="card stack" style={{ gap: 6 }}>
        <h3>{exam.title}</h3>
        <span className="muted small">{t.minutes(exam.duration_minutes)} · {lang === "ar" ? arCount(exam.questions.length, "question") : `${exam.questions.length} questions`}</span>
        <p className="small">{exam.instructions}</p>
        <GeneratedNote />
      </div>

      {submitted && (
        <div className="card stack" style={{ gap: 4 }}>
          <span className="score">{t.your_score(score, objective.length)}</span>
          {score < objective.length && <span className="small">📕 {lang === "ar" ? `الـ ${objective.length - score} أسئلة اللي غلطت فيهم اتحفظوا في «دفتر الأخطاء» (في تبويب البطاقات) — هيرجعولك بكرة وبعدها على فترات لحد ما تتقنهم.` : `Your ${objective.length - score} wrong answers are saved to the Mistakes notebook (Cards tab).`}</span>}
          <span className="muted small">{t.self_grade}</span>
        </div>
      )}
      {submitted && Object.keys(sure).length >= 3 && (() => {
        const rated = objective.filter((q) => answers[q.n] !== undefined && sure[q.n] !== undefined);
        const danger = rated.filter((q) => sure[q.n] && answers[q.n] !== q.correct_option);
        const lucky = rated.filter((q) => !sure[q.n] && answers[q.n] === q.correct_option);
        const solid = rated.filter((q) => sure[q.n] && answers[q.n] === q.correct_option);
        return (
          <div className="card stack calib" style={{ gap: 8 }}>
            <b>🎯 {lang === "ar" ? "مرآة الثقة" : "Confidence mirror"}</b>
            <div className="calib-grid">
              <div className="ok"><b>{solid.length}</b><span>{lang === "ar" ? "واثق وصح — ثابتين" : "Sure & right"}</span></div>
              <div className="warn"><b>{lucky.length}</b><span>{lang === "ar" ? "مش متأكد وصح — راجعهم" : "Unsure but right"}</span></div>
              <div className="bad"><b>{danger.length}</b><span>{lang === "ar" ? "واثق وغلط — الأخطر!" : "Sure but wrong — danger!"}</span></div>
            </div>
            {danger.length > 0 && <p className="small" style={{ margin: 0 }}>{lang === "ar" ? `⚠️ ${danger.length} سؤال كنت متأكد منهم وطلعوا غلط — دول اللي بيضيّعوا درجات في اللجنة لأنك مش هتراجعهم. اتحطوا أول حاجة في «دفتر الأخطاء».` : `⚠️ ${danger.length} confident mistakes — the ones that cost marks because you won't re-check them.`}</p>}
          </div>
        );
      })()}
      {submitted && !paid && (
        <Paywall
          headline={lang === "ar" ? `جبت ${score} من ${objective.length}. كمّل على باقي المنهج` : `You scored ${score}/${objective.length}. Keep going on the whole syllabus`}
          value={lang === "ar" ? "افتح كل مواضيع المادة (مش أول ٣ بس)، عشان تتمرن على المنهج كله بنفس الطريقة لحد الامتحان." : "Unlock every topic of the subject (not just the top 3) and practise the whole syllabus the same way."}
          cta={lang === "ar" ? "افتح باقي المواضيع" : "Unlock the other topics"}
          onUpgrade={onUpgrade}
          subject={item.result.meta.subject}
        />
      )}

      {exam.questions.map((q, i) => (
        <QuestionCard
          key={i}
          mode={modeOf(item.result, lang)}
          q={q}
          chosen={answers[q.n]}
          submitted={submitted}
          shown={!!shown[q.n] || submitted}
          onChoose={(i) => { if (submitted) return; trackStep("mock", "start"); setAnswers({ ...answers, [q.n]: i }); }}
          sure={sure[q.n]}
          onSure={!submitted && answers[q.n] !== undefined && q.correct_option !== null ? (v) => setSure({ ...sure, [q.n]: v }) : undefined}
          onToggle={() => setShown({ ...shown, [q.n]: !shown[q.n] })}
          analysisId={item.result.id}
        />
      ))}

      {!submitted ? (
        <button className="btn primary block" onClick={() => {
          setSubmitted(true);
          trackStep("mock", "done");
          // Every wrong MCQ goes to «دفتر الأخطاء» and comes back on a spaced schedule.
          const wrong = objective.filter((q) => answers[q.n] !== undefined && answers[q.n] !== q.correct_option)
            .map((q) => ({ source: "mock" as const, topicId: q.topic_id, stem: q.prompt, options: q.options, correct: q.correct_option!, chosen: answers[q.n], explanation: q.model_answer }));
          // The answers, not the self-rating, now move each topic's mastery (and so the expected mark).
          const graded = objective.filter((q) => answers[q.n] !== undefined).map((q) => ({ topicId: q.topic_id, right: answers[q.n] === q.correct_option }));
          if (onChange && (wrong.length || graded.length)) onChange({ ...addMistakes(item, wrong), mastery: masteryFromExam(item.mastery, graded) });
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}>
          {t.submit_exam}
        </button>
      ) : (
        <button className="btn block" onClick={() => { setSubmitted(false); setAnswers({}); setShown({}); setSure({}); }}>
          {t.retry}
        </button>
      )}
    </div>
  );
}

function QuestionCard(props: {
  sure?: boolean;
  onSure?: (v: boolean) => void;
  lockedAnswer?: boolean;
  q: MockQuestion;
  chosen: number | undefined;
  submitted: boolean;
  shown: boolean;
  onChoose: (i: number) => void;
  onToggle: () => void;
  analysisId: string;
  mode: Mode;
}) {
  const { t, lang } = useT();
  const { q } = props;
  const objective = q.correct_option !== null && q.options.length > 0;
  return (
    <article className="card q">
      <div className="row between">
        <span className="num">{lang === "ar" ? "س" : "Q"}{q.n}</span>
        <span className="muted small">{qTypeLabel[lang][q.type] ?? q.type} · {q.marks} {lang === "ar" ? "درجة" : "marks"}</span>
      </div>
      <p style={{ whiteSpace: "pre-wrap" }}>{q.prompt}</p>
      {objective &&
        q.options.map((o, i) => {
          const cls = !props.submitted
            ? "opt"
            : props.lockedAnswer // trial: show right/wrong on the student's choice only, never reveal the answer
              ? props.chosen === i ? (i === q.correct_option ? "opt correct" : "opt wrong") : "opt"
              : i === q.correct_option ? "opt correct" : props.chosen === i ? "opt wrong" : "opt";
          return (
            <button key={i} className={cls} aria-pressed={props.chosen === i} onClick={() => props.onChoose(i)}>
              <b>{(lang === "ar" ? ["أ", "ب", "ج", "د"] : ["A", "B", "C", "D"])[i] ?? i + 1}</b>
              <span>{o}</span>
            </button>
          );
        })}
      {props.onSure && (
        <div className="sure-row" role="group" aria-label={lang === "ar" ? "متأكد من إجابتك؟" : "How sure are you?"}>
          <span className="tiny muted">{lang === "ar" ? "متأكد؟" : "Sure?"}</span>
          <button className={props.sure === true ? "on" : ""} onClick={() => props.onSure!(true)}>{lang === "ar" ? "💪 متأكد" : "💪 Sure"}</button>
          <button className={props.sure === false ? "on" : ""} onClick={() => props.onSure!(false)}>{lang === "ar" ? "🤔 بخمّن" : "🤔 Guessing"}</button>
        </div>
      )}
      {!objective && !props.submitted && !props.lockedAnswer && (
        <button className="link-btn" onClick={props.onToggle}>{props.shown ? t.hide_answer : t.show_answer}</button>
      )}
      {!props.lockedAnswer && (props.shown || (objective && props.submitted)) && <div className="answer">{q.model_answer}</div>}
      {!objective && props.submitted && <GradeQuestion q={q} mode={props.mode} />}
      {props.lockedAnswer && props.submitted && <div className="answer muted small">🔒 {lang === "ar" ? "الإجابة النموذجية والشرح للمشتركين" : "Model answer for subscribers"}</div>}
      <ReportButton analysisId={props.analysisId} itemRef={`question:${q.n}`} content={JSON.stringify({ prompt: q.prompt, options: q.options, answer: q.model_answer })} />
    </article>
  );
}

/* ---------------- Study plan ---------------- */

function PlanTab({ item, onChange, paid, onUpgrade, taskId }: { taskId?: string; item: SavedAnalysis; onChange: (a: SavedAnalysis) => void; paid: boolean; onUpgrade?: () => void }) {
  const { t, lang } = useT();
  const topics = item.result.topics;
  const byId = useMemo(() => new Map(topics.map((x) => [x.id, x])), [topics]);
  // No date yet: the field stays empty (it used to show today+14 as if it were set, while «الخطوة الجاية» kept asking).
  const examDate = item.examDate;
  // Same plan as Home/«النهارده» (incl. the no-exam-date horizon), continuing from real progress.
  const plan = useMemo(() => planFor(item), [item]);
  const todayIso = toISODate(new Date());
  const left = examDate ? daysUntil(examDate) : null;
  useEffect(() => {
    if (taskId) document.getElementById("scheduled-task-" + taskId)?.focus();
  }, [taskId]);
  const available = !taskId || plan.some((day,index) => (paid || index < 3) && day.tasks.some(task => task.id === taskId));

  const label = (task: PlanTask) =>
    task.kind === "mock" ? (task.title ? `${t.task_mock}: ${task.title}` : t.task_mock) : task.kind === "summary" ? t.task_summary : `${task.kind === "learn" ? t.task_learn : t.task_review}: ${(task.topicId ? byId.get(task.topicId)?.name : undefined) ?? task.title ?? ""}`;
  const mine = item.extras?.planMode === "mine";
  const ar = lang === "ar";
  const setMode = (m: "auto" | "mine") => onChange({ ...item, extras: { ...(item.extras ?? {}), planMode: m } });

  return (
    <div className="stack">
      {/* Who makes the plan: Tawaqqa, or the student — switch any time, nothing is lost. */}
      <div className="plan-mode" role="radiogroup" aria-label={ar ? "مين يعمل الخطة؟" : "Who makes the plan?"}>
        <button role="radio" aria-checked={!mine} className={!mine ? "on" : ""} onClick={() => setMode("auto")}>
          <span aria-hidden>🤖</span><b>{ar ? "توقّع يعملها" : "Tawaqqa makes it"}</b><small>{ar ? "بالأهم الأول وعلى قد وقتك" : "Most important first"}</small>
        </button>
        <button role="radio" aria-checked={mine} className={mine ? "on" : ""} onClick={() => setMode("mine")}>
          <span aria-hidden>✍️</span><b>{ar ? "أعملها بنفسي" : "I'll make it"}</b><small>{ar ? "إنت تحدد كل يوم تذاكر إيه" : "You choose each day"}</small>
        </button>
      </div>
      {mine && <MyPlanEditor item={item} onChange={onChange} auto={buildAutoForCopy(item)} />}
      <div className="card stack" style={{ gap: 8 }}>
        <label className="field">
          <span>{t.exam_date}</span>
          <input className="input" type="date" value={examDate} min={todayIso} onChange={(e) => onChange({ ...item, examDate: e.target.value })} />
        </label>
        <b>{left === null ? (ar ? "📅 اختار ميعاد امتحانك فوق. لحد ما تختاره، الخطة مؤقتة على أسبوعين." : "📅 Pick your exam date above. Until then the plan covers two weeks.") : t.days_left(left)}</b>
        <span className="muted small">{t.plan_hint}</span>
      </div>
      {!available && <p role="status">{lang === "ar" ? "الخطة الحالية اتغيّرت. راجع المهام المتاحة وحدّد جلستك من الرئيسية." : "The current plan changed. Review the available tasks and update your session from Home."}</p>}
      {plan.map((d, di) => {
        const mins = d.tasks.reduce((a, x) => a + x.minutes, 0);
        const lockedDay = !mine && !paid && di >= 3;
        return (
          <div key={d.date} style={{ display: "contents" }}>
          {!mine && !paid && di === 3 && (
            <Paywall
              headline={lang === "ar" ? `خطتك لحد يوم الامتحان جاهزة — فاضل ${arCount(plan.length - 3, "day")}` : `Your plan to exam day is ready — ${plan.length - 3} more days`}
              value={lang === "ar" ? "الأيام الجاية فيها المواضيع المقفولة والمراجعات المتباعدة وامتحان ليلة الامتحان." : "The coming days cover the locked topics, spaced reviews and the final mock."}
              cta={lang === "ar" ? "افتح الخطة كاملة" : "Unlock the full plan"}
              onUpgrade={onUpgrade}
              subject={item.result.meta.subject}
            />
          )}
          <section className={lockedDay ? "card day locked-day" : "card day"} aria-hidden={lockedDay || undefined}>
            <div className="day-head">
              <b>{d.date === todayIso ? t.today : fmtDate(d.date, lang)}</b>
              <span className="muted small">{mins > 0 ? t.minutes(mins) : ""}</span>
            </div>
            {d.tasks.length === 0 && <span className="muted small">—</span>}
            {d.tasks.map((task) => {
              const done = !!item.done[task.id];
              return (
                <label key={task.id} className={done ? "task done" : "task"}>
                  {mine && <button type="button" className="link-btn muted-link task-del" aria-label={ar ? "امسح المهمة" : "Delete task"} onClick={(e) => { e.preventDefault(); removeMine(item, onChange, task.id); }}>✕</button>}
                  <input id={"scheduled-task-" + task.id} type="checkbox" disabled={lockedDay} checked={done} onChange={(e) => onChange({ ...item, done: { ...item.done, [task.id]: e.target.checked ? toISODate(new Date()) : false } })} />
                  <span className="lbl" style={{ flex: 1 }}>{label(task)}</span>
                  <span className={`kind ${task.kind}`}>{t.minutes(task.minutes)}</span>
                </label>
              );
            })}
          </section>
          </div>
        );
      })}
    </div>
  );
}

/** The auto plan without the student's own mode, to copy it as a starting point. */
function buildAutoForCopy(item: SavedAnalysis) {
  return planFor({ ...item, extras: { ...(item.extras ?? {}), planMode: "auto" } });
}
function removeMine(item: SavedAnalysis, onChange: (a: SavedAnalysis) => void, id: string) {
  const myPlan = (item.extras?.myPlan ?? []).map((d) => ({ ...d, tasks: d.tasks.filter((x) => x.id !== id) })).filter((d) => d.tasks.length);
  onChange({ ...item, extras: { ...(item.extras ?? {}), myPlan } });
}

/** «✍️ أعملها بنفسي»: add a task in one line — day, lesson (or anything), study/review/exam, minutes. */
function MyPlanEditor({ item, onChange, auto }: { item: SavedAnalysis; onChange: (a: SavedAnalysis) => void; auto: PlanDay[] }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const tr = (a: string, e: string) => (ar ? a : e);
  const topics = item.result.topics;
  const [date, setDate] = useState(toISODate(new Date()));
  const [topic, setTopic] = useState(topics[0]?.id ?? "__other");
  const [other, setOther] = useState("");
  const [kind, setKind] = useState<"learn" | "review" | "mock">("learn");
  const [minutes, setMinutes] = useState(45);
  const myPlan = item.extras?.myPlan ?? [];
  const count = myPlan.reduce((n, d) => n + d.tasks.length, 0);
  const save = (next: typeof myPlan) => onChange({ ...item, extras: { ...(item.extras ?? {}), planMode: "mine", myPlan: next } });
  const add = () => {
    const free = topic === "__other";
    if (free && !other.trim()) return;
    const task = { id: `my-${Date.now().toString(36)}`, kind, minutes, topicId: free ? null : topic, ...(free ? { title: other.trim().slice(0, 120) } : {}) };
    const days = myPlan.some((d) => d.date === date) ? myPlan.map((d) => (d.date === date ? { ...d, tasks: [...d.tasks, task] } : d)) : [...myPlan, { date, tasks: [task] }];
    save(days.sort((a, b) => a.date.localeCompare(b.date)));
    setOther("");
  };
  return (
    <section className="card stack my-plan" aria-label={tr("خطتي أنا", "My plan")}>
      <b>✍️ {tr("ضيف مهمة لخطتك", "Add a task to your plan")}</b>
      <div className="my-plan-row">
        <label className="field"><span>{tr("اليوم", "Day")}</span><input className="input" type="date" value={date} min={toISODate(new Date())} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="field"><span>{tr("هعمل إيه", "What")}</span>
          <select className="input" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            <option value="learn">{tr("📖 أذاكر", "📖 Study")}</option>
            <option value="review">{tr("🔁 أراجع", "🔁 Review")}</option>
            <option value="mock">{tr("📝 أمتحن نفسي", "📝 Test myself")}</option>
          </select>
        </label>
      </div>
      <label className="field"><span>{tr("الدرس", "Lesson")}</span>
        <select className="input" value={topic} onChange={(e) => setTopic(e.target.value)}>
          {topics.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          <option value="__other">{tr("✏️ حاجة تانية (اكتبها)", "✏️ Something else (type it)")}</option>
        </select>
      </label>
      {topic === "__other" && <input className="input" value={other} maxLength={120} onChange={(e) => setOther(e.target.value)} placeholder={tr("مثلًا: حل امتحان 2023، أو الفصل التالت", "e.g. Solve the 2023 paper")} dir="auto" />}
      <div className="my-plan-mins" role="radiogroup" aria-label={tr("المدة", "Duration")}>
        {[15, 30, 45, 60, 90].map((m) => <button key={m} type="button" role="radio" aria-checked={minutes === m} className={minutes === m ? "on" : ""} onClick={() => setMinutes(m)}>{ar ? `${m} د` : `${m}m`}</button>)}
      </div>
      <button type="button" className="btn primary" onClick={add} disabled={topic === "__other" && !other.trim()}>➕ {tr("ضيفها", "Add it")}</button>
      {count === 0 && auto.length > 0 && (
        <button type="button" className="btn" onClick={() => save(auto.map((d) => ({ date: d.date, tasks: d.tasks.map((x) => ({ ...x, id: `my-${x.id}` })) })))}>
          📋 {tr("أو ابدأ من خطة توقّع وعدّل عليها", "Or start from Tawaqqa's plan and edit it")}
        </button>
      )}
      {count === 0 && <span className="muted small">{tr("لسه مفيش مهام. اللي هتضيفه هيظهر تحت وفي الرئيسية كل يوم.", "No tasks yet. What you add shows below and on Home each day.")}</span>}
    </section>
  );
}

/* ---------------- Night before ---------------- */

function SummaryTab({ item, paid, onUpgrade }: { item: SavedAnalysis; paid: boolean; onUpgrade?: () => void }) {
  const { t, lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const r = item.result;
  const top = (paid ? r.topics.filter((x) => x.probability >= 0.3) : r.topics.slice(0, FREE_TOPICS)).slice(0, 10);
  return (
    <div className="stack">
      <section className="card stack no-print-wrap">
        <div className="row between wrap print-hide">
          <div>
            <h3>📄 {tr("ورقة الصفحة الواحدة", "One-page sheet")}</h3>
            <span className="muted small">{tr("أهم المواضيع مرتبة بالاحتمال + ملخص ليلة الامتحان، على ورقة A4 واحدة.", "Top topics by likelihood + night-before summary on one A4 page.")}</span>
          </div>
          <button className="btn primary" onClick={() => window.print()}>{tr("اطبعها / PDF", "Print / PDF")}</button>
        </div>
        <div className="print-area">
          <div className="row between" style={{ marginBottom: 8 }}>
            <b style={{ fontFamily: "var(--f-display)", fontSize: 18 }}>{r.meta.subject}</b>
            <span className="tiny muted">{tr("توقّع · احتمالات مش ضمان", "Tawaqqa · probabilities, not guarantees")}</span>
          </div>
          <div className="sheet">
            {top.map((tp) => (
              <div key={tp.id} className="blk">
                <b>{tp.name} <span style={{ color: tierColor(tp.probability) }}>{Math.round(tp.probability * 100)}%</span></b>
                <ul>{tp.key_points.slice(0, 4).map((k, i) => <li key={i}>{k}</li>)}</ul>
              </div>
            ))}
            <div className="blk">
              <b>{t.tab_summary}</b>
              <ul>{r.last_night_summary.map((s, i) => <li key={i}>{s}</li>)}</ul>
            </div>
          </div>
        </div>
      </section>
      {!paid && (
        <Paywall
          compact
          headline={lang === "ar" ? "الورقة دي فيها أعلى 3 مواضيع بس" : "This sheet shows the top 3 topics only"}
          value={lang === "ar" ? "اشترك عشان تطلع الورقة بكل المواضيع المهمة." : "Subscribe for the full sheet."}
          cta={lang === "ar" ? "طلّع الورقة كاملة" : "Get the full sheet"}
          onUpgrade={onUpgrade}
        />
      )}
      <section className="card summary print-hide">
        <h3 style={{ marginBottom: 8 }}>{t.tab_summary}</h3>
        <ul>{item.result.last_night_summary.map((s, i) => <li key={i}>{s}</li>)}</ul>
        <ReportButton analysisId={item.result.id} itemRef="last_night_summary" content={item.result.last_night_summary.join("\n")} />
      </section>
      <p className="muted small print-hide">{item.result.disclaimer}</p>
    </div>
  );
}

/* ---------------- «تحدّي الدفعة» ---------------- */

function ChallengeCard({ item }: { item: SavedAnalysis }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const objective = item.result.mock_exam.questions.filter((q) => q.correct_option !== null && q.options.length >= 2).length;
  if (objective < 3) return null;
  const text = (url: string) => tr(`تحدي ${item.result.meta.subject} على توقّع 🏆 10 أسئلة بأسلوب الدكتور. ورّيني هتجيب كام 👀\n${url}`, `${item.result.meta.subject} challenge on Tawaqqa 🏆 Can you beat me?\n${url}`);
  return (
    <section className="card stack challenge-card">
      <div>
        <h3>🏆 {tr("تحدّي الدفعة", "Class challenge")}</h3>
        <span className="muted small">{tr("اعمل لينك من أسئلة الامتحان ده وابعته لجروب الدفعة. صحابك يحلّوا من غير تسجيل، وتطلعلكم لوحة ترتيب.", "Make a link from this exam's questions for your class group. Friends play without signing up, with a leaderboard.")}</span>
      </div>
      {!link ? (
        <button
          className="btn primary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setErr(null);
            try {
              const id = await createChallenge(item.result);
              setLink(`${location.origin}/c/${id}`);
            } catch {
              setErr(tr("مقدرناش نعمل التحدي دلوقتي.", "Couldn't create the challenge."));
            } finally {
              setBusy(false);
            }
          }}
        >
          {tr("اعمل لينك التحدي", "Create challenge link")}
        </button>
      ) : (
        <div className="row wrap" style={{ gap: 8 }}>
          <a className="btn wa-btn" href={waShare(text(link))} target="_blank" rel="noreferrer">{tr("ابعته على واتساب", "Share on WhatsApp")}</a>
          <button className="btn" onClick={() => { navigator.clipboard?.writeText(link).then(() => setCopied(true), () => {}); }}>{copied ? tr("اتنسخ ✓", "Copied ✓") : tr("انسخ اللينك", "Copy link")}</button>
          <a className="link-btn" href={link} target="_blank" rel="noreferrer" dir="ltr">{link.replace(/^https?:\/\//, "")}</a>
        </div>
      )}
      {err && <div className="error" role="alert">{err}</div>}
    </section>
  );
}

/* ---------------- "what students say": post-exam feedback ---------------- */

function FeedbackCard({ item }: { item: SavedAnalysis }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [rating, setRating] = useState(0);
  const [hit, setHit] = useState<number | null>(null);
  const [comment, setComment] = useState("");
  const [publicOk, setPublicOk] = useState(true);
  const [state, setState] = useState<"idle" | "sent" | "error">("idle");
  const past = item.examDate && daysUntil(item.examDate) <= 0;
  if (!cloud || !past) return null;
  if (state === "sent") return <div className="banner">{tr("شكرًا يا بطل 💜 رأيك بيخلي التوقعات أدق للدفعات الجاية.", "Thank you 💜 Your feedback makes predictions sharper for future students.")}</div>;
  return (
    <section className="card stack">
      <h3>{tr("الامتحان جه؟ قولنا رأيك", "How did the exam go? Tell us")}</h3>
      <div className="row" role="radiogroup" aria-label={tr("التقييم", "Rating")}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} className="star" aria-pressed={rating >= n} onClick={() => setRating(n)} aria-label={`${n}`}>★</button>
        ))}
      </div>
      <div className="field">
        <span className="small">{tr("كام موضوع من أعلى 5 توقعات جه فعلًا؟", "How many of the top-5 predicted topics came?")}</span>
        <div className="seg" role="group">
          {[0, 1, 2, 3, 4, 5].map((n) => <button key={n} aria-pressed={hit === n} onClick={() => setHit(n)}>{n}</button>)}
        </div>
      </div>
      <textarea className="input" maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={tr("كلمتين عن تجربتك (اختياري)", "A few words about your experience (optional)")} />
      <label className="check"><input type="checkbox" checked={publicOk} onChange={(e) => setPublicOk(e.target.checked)} /><span>{tr("موافق إن رأيي يظهر للطلاب التانيين (باسمي الأول بس)", "OK to show my review to other students (first name only)")}</span></label>
      {state === "error" && <div className="error" role="alert">{tr("ما اتبعتش، جرّب تاني.", "Not sent, try again.")}</div>}
      <button
        className="btn primary"
        disabled={rating === 0}
        onClick={async () => {
          try {
            await submitFeedback({ analysis_id: item.result.id, subject: item.result.meta.subject, rating, topics_hit: hit, comment: comment.trim(), public_ok: publicOk });
            setState("sent");
          } catch {
            setState("error");
          }
        }}
      >
        {tr("ابعت رأيي", "Send")}
      </button>
    </section>
  );
}

/** Written question → "photograph your answer and get graded". */
function GradeQuestion({ q, mode }: { q: MockQuestion; mode: Mode }) {
  const { lang } = useT();
  const [open, setOpen] = useState(false);
  if (!open) return <button className="link-btn" onClick={() => setOpen(true)}>📸 {lang === "ar" ? "اكتب إجابتك على ورقة وصحّحها بالصورة" : "Write it on paper and get it graded from a photo"}</button>;
  return <GradeBox question={q.prompt} modelAnswer={q.model_answer} marks={q.marks} mode={mode} />;
}

/** Lectures of THIS subject: record / upload PDF → studio, saved with the subject. */
/**
 * «📂 ملفات المادة» — one place for everything the student uploaded for this subject:
 * what the doctor stressed first, then past exams (solved), lectures and the book.
 */
function FilesTab({ item, sub, setSub, onChange, onUpgrade, onAttempt, onAsk }: {
  item: SavedAnalysis; sub: FileSub | null; setSub: (s: FileSub) => void;
  onChange: (a: SavedAnalysis) => void; onUpgrade?: () => void; onAttempt?: (id: string) => void; onAsk: () => void;
}) {
  const { lang } = useT();
  const ar = lang === "ar";
  const r = item.result;
  const papers = r.examPapers?.length ?? 0;
  const lectures = item.extras?.lectures?.length ?? 0;
  const current: FileSub = sub ?? (papers ? "papers" : "lectures");
  const chips: { id: FileSub; icon: string; label: string; n?: number; hint: string }[] = [
    { id: "papers", icon: "🧾", label: ar ? "امتحانات سابقة" : "Past exams", n: papers, hint: ar ? "محلولة سؤال سؤال" : "Solved, question by question" },
    { id: "lectures", icon: "🎙️", label: ar ? "محاضرات" : "Lectures", n: lectures, hint: ar ? "ملخص + اختبار + «مهم»" : "Notes, quiz and «important»" },
    { id: "book", icon: "📚", label: ar ? "الكتاب" : "Book", hint: ar ? "فصل فصل" : "Chapter by chapter" },
  ];
  return (
    <div className="stack files-tab">
      <section className="card files-head">
        <div>
          <b>📂 {ar ? `كل ملفات «${r.meta.subject}» في مكان واحد` : `Everything for “${r.meta.subject}”`}</b>
          <small className="muted">{ar ? "اختار نوع الملف — وأي حاجة جديدة ترفعها بتتربط بالخريطة والخطة وتيليجرام لوحدها." : "Pick a type — anything new links to your map, plan and Telegram by itself."}</small>
        </div>
      </section>
      <DoctorSaidStrip item={item} max={4} empty={!lectures} />
      <div className="files-chips" role="tablist" aria-label={ar ? "نوع الملف" : "File type"}>
        {chips.map((c) => (
          <button key={c.id} role="tab" aria-selected={current === c.id} className={current === c.id ? "on" : ""} onClick={() => setSub(c.id)}>
            <span aria-hidden>{c.icon}</span>
            <b>{c.label}{c.n ? ` (${c.n})` : ""}</b>
            <small>{c.hint}</small>
          </button>
        ))}
      </div>
      {current === "papers" && (papers ? <SolvedPapers result={r} onAsk={onAsk} onSolve={async () => { const x = await solveMissingAnswers(r.id); onChange({ ...item, result: x.result }); return x; }} /> : (
        <section className="card files-empty">
          <b>🧾 {ar ? "مفيش امتحانات سابقة للمادة دي لسه" : "No past exams yet"}</b>
          <small className="muted">{ar ? "ارفع امتحان قديم من «➕ مادة جديدة» أو من الرئيسية — هنحلّه كله ونعلّي توقّعاتك بيه." : "Upload an old exam from «New» or Home — we solve it and sharpen your predictions."}</small>
          <button className="btn" onClick={() => setSub("lectures")}>🎙️ {ar ? "ضيف محاضرة بدالها" : "Add a lecture instead"}</button>
        </section>
      ))}
      {current === "lectures" && <LecturesTab item={item} onChange={onChange} onUpgrade={onUpgrade} embedded />}
      {current === "book" && <BookTool onAttempt={onAttempt} item={item} onChange={onChange} onUpgrade={onUpgrade} />}
    </div>
  );
}

function LecturesTab({ item, onChange, onUpgrade, embedded }: { item: SavedAnalysis; onChange: (a: SavedAnalysis) => void; onUpgrade?: () => void; embedded?: boolean }) {
  const { lang } = useT();
  const r = item.result;
  const list = item.extras?.lectures ?? [];
  const [saved, setSaved] = useState<number | null>(null);
  return (
    <div className="stack">
      <section className="card stack">
        <b>🎙️ {lang === "ar" ? "ضيف محاضرة للمادة دي" : "Add a lecture to this subject"}</b>
        <span className="muted small">{lang === "ar" ? "PDF أو صور الشيت أو تسجيل صوتي — هنفهمها ونعملك منها ملخص وخريطة ذهنية واختبار وبودكاست." : "PDF, photos or a recording — we build notes, a mind map, a quiz and a podcast."}</span>
        <LectureRecorder
          subject={r.meta.subject}
          level={r.meta.level}
          track={r.meta.track}
          mode={modeOf(r, lang)}
          onUpgrade={onUpgrade}
          topics={topicsFor(item)}
          onDone={(l) => { const out = attachLecture(item, l); onChange(out.item); setSaved(out.found); }}
        />
      </section>
      {saved !== null && <LectureSavedNote subject={r.meta.subject} found={saved} onClose={() => setSaved(null)} />}
      {!embedded && <DoctorSaidStrip item={item} max={6} empty />}
      <LectureReview key={r.id} item={item} onChange={onChange} />
      {list.map((l) => <LectureView key={l.id} r={l} />)}
    </div>
  );
}

/** «فرّغ دماغك» — write everything you remember (no notes), AI checks it against YOUR material's key points. */
/** Ch.24: «🎯 جلسة الدرس» — opens the ten-step session for this topic (resumes if one was left open). */
function SessionLauncher({ item, tp, mastery, onMastery }: { item: SavedAnalysis; tp: RankedTopic; mastery: 0 | 1 | 2; onMastery: (m: 0 | 1 | 2) => void }) {
  const { lang } = useT();
  const [open, setOpen] = useState(false);
  const questions = useMemo(() => (open ? topicQuestions(item, tp.id) : []), [open, item, tp.id]);
  if (!open) return <button className="btn primary" onClick={() => setOpen(true)}>🎯 {lang === "ar" ? "جلسة ١٠ دقايق للدرس ده" : "10-minute session on this topic"}</button>;
  return <StudySession item={item} tp={tp} questions={questions} mastery={mastery} onMastery={onMastery} onClose={() => setOpen(false)} />;
}

function RecallPanel({ tp, analysisId }: { tp: RankedTopic; analysisId: string }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState<RecallCheck | null>(null);
  const [err, setErr] = useState<string | null>(null);
  if (!open)
    return <button className="btn recall-cta" onClick={() => setOpen(true)}>🧠 {tr("فرّغ دماغك: اكتب كل اللي فاكره من غير ما تبص", "Brain dump: write all you remember, no peeking")}</button>;
  return (
    <div className="recall stack" style={{ gap: 8 }}>
      <b className="small">🧠 {tr(`اكتب كل اللي فاكره عن «${tp.name}» — من غير كتاب. هنقولك نسيت إيه بالظبط من ملزمتك.`, `Write everything you remember about “${tp.name}” — we'll show exactly what you missed.`)}</b>
      {!r && (
        <>
          <textarea className="input" rows={5} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} placeholder={tr("قوانين، تعريفات، خطوات، أمثلة… أي حاجة فاكرها", "Laws, definitions, steps, examples… anything")} />
          <button className="btn primary" disabled={busy || text.trim().length < 20} onClick={async () => {
            setBusy(true); setErr(null);
            try {
              setR(await recallCheck({ id: analysisId } as AnalysisResult, tp, text, lang));
            } catch (e) {
              const code = e instanceof ApiError ? e.code : "";
              setErr(code === "quota_exceeded" ? tr("خلص رصيد الأسئلة النهارده — دي بتتحسب زي سؤال للمدرّس.", "Out of tutor questions for today.") : tr("محصلش، جرّب تاني.", "Something went wrong."));
            } finally { setBusy(false); }
          }}>{busy ? tr("بنقارن بملزمتك…", "Checking against your material…") : tr("قارن باللي في ملزمتي", "Check against my material")}</button>
          {err && <div className="error small">{err}</div>}
        </>
      )}
      {r && (
        <div className="stack" style={{ gap: 6 }}>
          <div className="recall-score"><b dir="ltr">{Math.round(r.score)}%</b><span>{tr("من النقط المهمة فاكرها", "of the key points recalled")}</span></div>
          {r.remembered.length > 0 && <div className="small"><b style={{ color: "var(--ok)" }}>✓ {tr("فاكره:", "Recalled:")}</b> {r.remembered.join(" · ")}</div>}
          {r.missed.length > 0 && <div className="small"><b style={{ color: "var(--bad)" }}>✗ {tr("نسيت:", "Missed:")}</b><ul style={{ margin: "4px 0 0", paddingInlineStart: 20 }}>{r.missed.map((m, i) => <li key={i}>{m}</li>)}</ul></div>}
          {r.wrong.length > 0 && <div className="small"><b style={{ color: "var(--warn)" }}>⚠️ {tr("صحّح دي:", "Fix these:")}</b><ul style={{ margin: "4px 0 0", paddingInlineStart: 20 }}>{r.wrong.map((w, i) => <li key={i}>«{w.said}» ← {w.correct}</li>)}</ul></div>}
          <p className="small" style={{ margin: 0 }}>💡 {r.tip}</p>
          <button className="link-btn small" onClick={() => { setR(null); setText(""); }}>{tr("جرّب تاني بعد ما تراجع", "Try again after reviewing")}</button>
        </div>
      )}
    </div>
  );
}

/** «توقّع اتعرّف على موادك» — what the AI decided each uploaded file is. */
function DetectedFiles({ files }: { files: NonNullable<AnalysisResult["detectedFiles"]> }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const label: Record<string, [string, string, string]> = { past_exam: ["🧾", "امتحان", "exam"], lecture: ["🎓", "محاضرة", "lecture"], notes: ["📝", "مذكرة", "notes"], book: ["📚", "كتاب", "book"], solutions: ["✅", "نموذج إجابة", "answer key"], other: ["📄", "ملف", "file"] };
  const counts = files.reduce<Record<string, number>>((m, f) => ({ ...m, [f.kind]: (m[f.kind] ?? 0) + 1 }), {});
  return (
    <details className="detected">
      <summary>🔎 {ar ? "توقّع اتعرّف على موادك:" : "Tawaqqa recognised:"} {Object.entries(counts).map(([k, n]) => <span key={k} className="pill">{label[k]?.[0]} {n} {label[k]?.[ar ? 1 : 2]}</span>)}</summary>
      <ul>{files.map((f, i) => <li key={i}><span aria-hidden>{label[f.kind]?.[0]}</span> <b dir="auto">{f.title}</b> <small dir="auto">{f.name}</small></li>)}</ul>
    </details>
  );
}
