import { InAppEscape } from "../ui/InAppEscape";
import { SloganHero } from "../ui/SloganHero";
import { InstallApp } from "../ui/InstallApp";
import type { LearnQuizHistoryItem } from "../lib/api";
import type { QuotaStatus, SavedAnalysis } from "../lib/types";
import { countdown, nextLecture, type Exam, type Lecture } from "../lib/schedule";
import { Paywall } from "../ui/Paywall";
import { HOME_V2, OFFER_SHORT_PLANS, PLAN, SHORT_PLANS } from "../lib/config";
import { collectExams, examClock } from "../lib/examClock";
import { ExamClockBar, useNow } from "../ui/ExamClockBar";
import { lockedSummary } from "../lib/paywall";
import { ExamPath } from "../ui/ExamPath";
import { buildLibrary } from "../lib/library";
import { SubjectBoard } from "../ui/SubjectBoard";
import { SUBJECT_MAPS, SubjectMaps } from "../ui/SubjectMaps";
import type { Tab } from "./Result";
import { TelegramConnect } from "../ui/TelegramConnect";
import { InviteFriends } from "../ui/InviteFriends";
import { DailyBoost } from "../ui/DailyBoost";
import { BatchProof } from "../ui/BatchProof";
import { RoomEntry } from "../ui/RoomEntry";
import { InboxCard } from "../ui/InboxCard";
import { QueuedCard, type QueuedJob } from "../ui/QueuedCard";
import { SubscriberReview } from "../ui/SubscriberReview";
import { HowToUse } from "../ui/HowToUse";
import { PushCard } from "../ui/PushCard";
import { SupportPulse } from "../ui/SupportPulse";
import { ExamRush } from "../ui/ExamRush";
import { AfterExam } from "../ui/AfterExam";
import { PlanLadder } from "../ui/PlanLadder";
import { HoursPlan } from "../ui/HoursPlan";
import { FirstAsk } from "../ui/FirstAsk";
import { MyBooksCard } from "../ui/MyBooksCard";
import { examDateFromHours, hoursFilledDate, rememberHoursFilledDate, saveExamAt, savedExamAt, type HoursTool } from "../lib/hoursPlan";
import { useMemo, useState } from "react";
import { ASK_STARTS } from "./AskAnything";
import "../ui/home-simple.css";
import { subjectColor, useT } from "../ui/context";

/**
 * Students said «مش عارف أستخدم المنصة» (expert 30): before the first subject, Home shows ONE card (upload).
 * The hours plan stays for those who picked hours (the videos' promise); the ask box waits for a subject
 * (and isn't repeated under the queue card, which has its own). false = the old Home.
 */
const HOME_EMPTY_ONE = true;
/** «إيه أكتر حاجة مضايقاك؟» replaces the upload-only empty state (Thanaweya/Bac, Arabic). false = the old empty state. */
const FIRST_ASK = true;

export function Home(props: {
  name: string;
  items: SavedAnalysis[];
  quota: QuotaStatus | null;
  onNew: () => void;
  onBook: (id?: string, resumeReading?: boolean) => void;
  onQuiz: (attempt: LearnQuizHistoryItem) => void;
  onGuide: () => void;
  onOpen: (id: string, tab?: Tab, taskId?: string) => void;
  onSeeAll: () => void;
  onProfile: () => void;
  /** ticket = open that very conversation. */
  onSupport: (ticket?: string) => void;
  onUpgrade: () => void;
  onNafas: () => void;
  lectures: Lecture[];
  exams: Exam[];
  onSchedule: () => void;
  onBank: () => void;
  onLectures: () => void;
  /** Opens «ارفع موادك» straight away (new subject, lecture, exam…). */
  onUpload: (subject?: string) => void;
  onTour?: () => void;
  /** «✍️ اسأل أي حاجة»: the open box (essay, paragraph, problem…). seed = what was typed here. */
  onAsk?: (seed?: string) => void;
  isAdmin?: boolean;
  onAdmin?: () => void;
  placeText?: string;
  /** «💬 أوضة الدفعة» (cloud only). */
  onRoom?: () => void;
  /** Saves a subject (the exam date picked in «فاضلّك كام ساعة؟»). */
  onChange?: (a: SavedAnalysis) => void;
  /** Analyses waiting in the server's retry queue (or that gave up lately). */
  queued?: QueuedJob[];
  onQueueSeen?: (id: string) => void;
  /** Thanaweya/Bac student: the empty Home asks «إيه أكتر حاجة مضايقاك؟» first. */
  firstAsk?: boolean;
  onTool?: (tool: "focus" | "calc") => void;
  /** «تدريب توفاس» — topical entry (البرمجة والذكاء الاصطناعي، أولى ثانوي). App passes it only for eligible students. */
  onTofas?: () => void;
}) {
  const { t, lang } = useT();
  const { quota } = props;
  // One entry per subject however many times it was uploaded; ordered by today's priority.
  const subjects = useMemo(() => buildLibrary(props.items), [props.items]);
  const items = useMemo(() => subjects.map((s) => s.main), [subjects]);
  const colorOf = (s: { main: SavedAnalysis }) => subjectColor(Math.max(0, props.items.indexOf(s.main)));
  const hour = new Date().getHours();
  const greeting = hour < 15 ? t.greet_morning : t.greet_evening;
  const display = props.name || t.student;

  // One subject in focus: today's priority, unless the student picked another.
  const [focusKey, setFocusKey] = useState<string | undefined>();
  const focusSubject = subjects.find((x) => x.key === focusKey) ?? subjects[0];
  const focus = focusSubject?.main;
  const ar = lang === "ar";
  const firstAskOn = FIRST_ASK && !!props.firstAsk && ar && !!props.onTool && !focus && !props.queued?.length;
  const paywall = quota && !quota.paid ? (() => {
    // Paywall moment 4: the nearest exam (own schedule or the date typed on a subject) is ≤ 10 days away.
    const dates = [...props.exams.map((e) => ({ subject: e.subject, exam_at: e.exam_at })), ...props.items.map((x) => ({ subject: x.result.meta.subject, exam_at: x.examDate || x.result.meta.examDate }))]
      .filter((e) => { const d = (new Date(e.exam_at).getTime() - Date.now()) / 86_400_000; return Number.isFinite(d) && d > 0 && d <= 10; })
      .sort((a, b) => +new Date(a.exam_at) - +new Date(b.exam_at));
    const soon = dates[0];
    if (!soon) return null;
    const close = (new Date(soon.exam_at).getTime() - Date.now()) / 86_400_000 <= 3;
    const a = items.find((x) => x.result.meta.subject === soon.subject) ?? items[0];
    const L = a ? lockedSummary(a.result) : null;
    return (
      <Paywall
        headline={ar ? `امتحان ${soon.subject} ${countdown(new Date(soon.exam_at), lang)}` : `${soon.subject} exam ${countdown(new Date(soon.exam_at), lang)}`}
        value={[
          L && L.mass > 0 ? (ar ? `حوالي ${L.mass}% من الأسئلة المتوقعة في مواضيع لسه مقفولة عندك.` : `About ${L.mass}% of the expected questions are in topics still locked.`) : "",
          close ? (OFFER_SHORT_PLANS ? (ar ? `محتاج الأيام دي بس؟ باقة ليلة الامتحان ${SHORT_PLANS[0].egp} جنيه (3 أيام).` : `Only need these days? Exam-night pass EGP ${SHORT_PLANS[0].egp} (3 days).`) : (ar ? `كل موادك للترم كله بـ${PLAN.egp} جنيه بس.` : `Every subject for the whole term, EGP ${PLAN.egp}.`)) : "",
        ].filter(Boolean).join(" ")}
        cta={ar ? "افتح كل حاجة قبل الامتحان" : "Unlock everything before the exam"}
        onUpgrade={props.onUpgrade}
        subject={soon.subject}
      />
    );
  })() : null;

  // ⏳ The plan from the videos, on the nearest exam the app knows (≤ 72 h); the student can set their own.
  // Further than 3 days (up to 60): the same card draws the road map of days.
  const upcoming = [...props.exams.map((e) => ({ subject: e.subject, at: new Date(e.exam_at).getTime() })), ...props.items.map((x) => ({ subject: x.result.meta.subject, at: new Date(`${x.examDate || x.result.meta.examDate}T09:00:00`).getTime() }))]
    .filter((e) => Number.isFinite(e.at) && e.at > Date.now() && e.at - Date.now() <= 60 * 86_400_000)
    .sort((a, b) => a.at - b.at)[0];
  const nearest = upcoming && upcoming.at - Date.now() <= 72 * 3_600_000 ? upcoming : undefined;
  const doHours = (tool: HoursTool) => {
    const a = (upcoming && items.find((x) => x.result.meta.subject === upcoming.subject)) ?? focus;
    if (tool === "upload" || !a) return props.onUpload(upcoming?.subject);
    if (tool === "podcast") {
      try { sessionStorage.setItem("tawaqqa.tutorStart", "podcast"); } catch { /* opens the tutor anyway */ }
      return props.onOpen(a.result.id, "tutor");
    }
    const tab: Partial<Record<HoursTool, Tab>> = { papers: "papers", quiz: "exam", mock: "exam", top: "map", mistakes: "cards" };
    props.onOpen(a.result.id, tab[tool] ?? "map");
  };

  // «فاضلّك كام ساعة؟» answered → that subject's exam date (only if it has none), so the next step,
  // the plan and every «فاضل N يوم» agree with what the student just said.
  const [pickedAt, setPickedAt] = useState(() => savedExamAt());
  const onHoursPicked = (at: number) => {
    setPickedAt(at);
    const a = (upcoming && items.find((x) => x.result.meta.subject === upcoming.subject)) ?? focus;
    const date = a ? examDateFromHours(a.examDate, at, hoursFilledDate(a.result.id)) : null;
    if (a && date) { rememberHoursFilledDate(a.result.id, date); props.onChange?.({ ...a, examDate: date }); }
  };

  // ⏱️ One clock for the whole screen (HOME_V2): which mode, which exam, how long.
  // The big second-by-second countdown lives in the hours plan; the bar only needs the minute.
  const now = useNow(false);
  const clock = useMemo(() => examClock(collectExams({
    exams: props.exams,
    items: items.map((x) => ({ subject: x.result.meta.subject, examDate: x.examDate || x.result.meta.examDate })),
    hoursAt: pickedAt,
    hoursSubject: upcoming?.subject ?? focus?.result.meta.subject,
  }), now), [props.exams, items, pickedAt, upcoming?.subject, focus, now]);
  const mode = HOME_V2 ? clock.mode : null;
  /** Exam night / morning / in the exam: only what helps right now. */
  // v2: the road reads the same exam day as the clock (a timetable exam counts even if the subject has no date).
  const pathItem = useMemo(() => {
    if (!HOME_V2 || !focus || focus.examDate || focus.result.meta.examDate) return null;
    const subj = focus.result.meta.subject.trim();
    const e = clock.upcoming.find((x) => x.subject.trim() === subj);
    if (!e) return null;
    const d = new Date(e.at);
    const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    return { ...focus, examDate: ymd };
  }, [focus, clock]);
  const crunch = mode === "night" || mode === "morning" || mode === "during";
  const during = mode === "during";

  // The hours picked here (or on the landing / from a Reel) count too: ≤ 72 h away, the countdown leads.
  const hoursFirst = (HOME_V2 && crunch) || !focus || !!nearest || (pickedAt !== null && pickedAt > Date.now() && pickedAt - Date.now() <= 72 * 3_600_000);
  const hours = <HoursPlan where="home" examAt={upcoming?.at} subject={upcoming?.subject ?? focus?.result.meta.subject} onDo={doHours} onPicked={onHoursPicked} />;

  const extras = (
    <>
      {/* «💬 أوضة الدفعة»: the batch, live (it's why students come back). */}
      {focus && props.onRoom && <RoomEntry onOpen={props.onRoom} />}
      {focus && lang === "ar" && <HowToUse />}
      {/* 📲 After the first analysis (they've seen the value): keep توقّع on the home screen; then notifications. */}
      {items.length > 0 && <InstallApp />}
      <PushCard />
      {focus && <BatchProof today />}
      {!props.isAdmin && <SubscriberReview />}
      {focus && <UpNext lectures={props.lectures} exams={props.exams} onOpen={props.onSchedule} quiet />}
      {focus && !quota?.paid && <InviteFriends />}
      {(focus || props.isAdmin) && <TelegramConnect admin={props.isAdmin} />}
    </>
  );

  return (
    <main className="screen wide stack-lg home-simple">
      <header className="topbar" style={{ marginBottom: 0 }}>
        <button className="greet" onClick={props.onProfile} style={{ background: "none", border: 0, padding: 0, cursor: "pointer", textAlign: "start" }}>
          <span className="avatar" aria-hidden>{display.trim().charAt(0).toUpperCase() || "✦"}</span>
          <div>
            <div className="hello">{greeting}</div>
            <div className="who">{display}</div>
            {props.placeText && <div className="tiny muted">{props.placeText}</div>}
          </div>
        </button>
        <div className="row" style={{ gap: 8 }}>
          {quota && (
            <button className={quota.paid ? "pill brand" : "pill"} style={{ border: 0, cursor: "pointer" }} onClick={props.onUpgrade}>
              {quota.paid ? t.premium : t.free_left(quota.remaining ?? 0)}
            </button>
          )}
          <button className="icon-btn" onClick={() => props.onSupport()} aria-label={t.nav_support}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17h.01" /></svg>
          </button>
        </div>
      </header>

      {/* 🎧 A reply from support / «أكّد إن مشكلتك اتحلت» / «بنتابع مشكلتك» — first thing they see. */}
      <InAppEscape />
      {props.onRoom && <SupportPulse onOpen={(id) => props.onSupport(id)} />}

      {/* ✨ شعار توقّع — a bold rotating Egyptian slogan, every visit, to bond students to the brand. */}
      <SloganHero variant="banner" />

      {/* ⏱️ ساعة الامتحان: the mode + the subject + the time left; everything below follows it. */}
      {HOME_V2 && (focus || clock.mode !== "none") && <ExamClockBar clock={clock} onSchedule={props.onSchedule} />}

      {/* ⚡ «تدريب توفاس»: topical البرمجة والذكاء الاصطناعي practice. App decides who's eligible. No dates, no guarantee. */}
      {props.onTofas && (
        <button className="card tofas-card" onClick={props.onTofas} style={{ textAlign: "start", cursor: "pointer", width: "100%", border: 0 }}>
          <div className="row between wrap" style={{ gap: 8, alignItems: "center" }}>
            <div>
              <b>⚡ {lang === "ar" ? "جاهز لامتحان توفاس؟" : "Ready for TOFAS?"}</b>
              <div className="muted small">{lang === "ar" ? "درّب نفسك على البرمجة والذكاء الاصطناعي بأسلوب الامتحان — من غير ما ترفع أي ملف." : "Practise Programming & AI in exam style — no upload needed."}</div>
            </div>
            <span className="pill brand" style={{ whiteSpace: "nowrap" }}>{lang === "ar" ? "ابدأ التدريب ←" : "Start ←"}</span>
          </div>
        </button>
      )}

      {/* ⏳ Uploaded but still in the retry queue: say so, instead of «ارفع أول ملف» as if nothing happened. */}
      {!!props.queued?.length && <QueuedCard jobs={props.queued} now={now} onOpen={(id) => { props.onQueueSeen?.(id); props.onOpen(id); }} onSeen={props.onQueueSeen} onAsk={props.onAsk ? () => props.onAsk!() : undefined} onSchedule={props.onSchedule} onUpload={props.onUpload} />}

      {/* No analysis yet: ONE thing first — upload. Everything else waits (experts: 239 sign-ups → 56 analyses). */}
      {!focus && ar && <MyBooksCard onOpen={(id) => props.onBook(id)} />}
      {firstAskOn && (
        <FirstAsk
          name={display.split(/\s+/)[0]}
          hours={<HoursPlan where="home" subject={undefined} onDo={doHours} onPicked={onHoursPicked} />}
          onAction={(a) => (a === "upload" ? props.onUpload() : a === "bank" ? props.onBank() : props.onTool!(a))}
        />
      )}
      {!focus && !props.queued?.some((q) => q.status === "pending" || q.status === "running") && !firstAskOn && (
        <section className="hm-empty">
          <span aria-hidden>📤</span>
          <h1>{lang === "ar" ? `يلا يا ${display.split(/\s+/)[0]}، نبدأ بموادك` : "Let's start with your material"}</h1>
          <p>{lang === "ar" ? "ارفع ملزمة، محاضرة أو امتحان قديم، أو صوّر صفحة من كتابك. وتوقّع يقولك تذاكر إيه بالظبط ويرسملك الطريق لحد يوم الامتحان." : "Upload a subject, lecture or exam — Tawaqqa tells you exactly what to study and maps the way to exam day."}</p>
          <button className="btn primary" onClick={() => props.onUpload()}>{lang === "ar" ? "📤 ارفع أول ملف" : "📤 Upload"}</button>
          <small className="hm-empty-steps">{lang === "ar" ? "① ترفع  ② نحلل في دقايق  ③ تبدأ تذاكر" : "① Upload  ② We analyse in minutes  ③ Start studying"}</small>
        </section>
      )}

      {/* ⏳ «فاضلّك كام ساعة؟» — exactly what the videos promised, first: before any subject, and whenever the
          exam is ≤ 72 h away (the minute-by-minute plan beats everything). Otherwise it comes right after the next step. */}
      {ar && hoursFirst && !during && !firstAskOn && (!HOME_EMPTY_ONE || focus || pickedAt !== null) && hours}

      {/* 🚨 The 48 hours before an exam: nothing matters more. */}
      {!during && <AfterExam items={items} onOpen={props.onOpen} />}
      {/* v2: ExamRush's job is done by the clock + the hours plan (night) or ExamPath (week). Kept for v1. */}
      {!HOME_V2 && !nearest && <ExamRush items={items} exams={props.exams} onOpen={props.onOpen} paid={!quota || quota.paid || props.isAdmin} onUpgrade={props.onUpgrade} />}

      {/* 📬 What «موظف توقّع» sent this student (fixes, delayed answers) — reaches students without Telegram. */}
      {!during && props.onRoom && <InboxCard onTelegram={props.onProfile} />}

      {/* 1 · Every subject, today's priority first — everything below follows the one picked. */}
      {!crunch && subjects.length > 1 && focusSubject && <SubjectBoard subjects={subjects} focus={focusSubject.key} onFocus={setFocusKey} colorOf={colorOf} />}

      {/* 2 · «النهارده»: the ONE next step, high on the screen. On exam night the hours plan above is the step. */}
      {(!crunch || !ar) && !during && focus && (
        <ExamPath key={focus.result.id} home item={pathItem ?? focus} onOpen={(tab) => props.onOpen(focus.result.id, tab)} />
      )}
      {/* v2: the hours card stays where it isn't a second «road» (no date yet, or just after an exam). */}
      {ar && !hoursFirst && (!HOME_V2 || mode === "none" || mode === "after") && hours}

      {/* The open box: any question at all, no tabs. */}
      {!during && props.onAsk && (!HOME_EMPTY_ONE || (focus && !props.queued?.length)) && <HomeAsk onAsk={props.onAsk} />}

      {/* 3 · Two doors only: the whole subject, or add files to it. */}
      {!during && focus && focusSubject && (
        <div className="hm-doors">
          <button type="button" className="hm-door primary" onClick={() => props.onOpen(focus.result.id)}>
            <span aria-hidden>📚</span>
            <span><b>{lang === "ar" ? `افتح «${focusSubject.name}»` : `Open "${focusSubject.name}"`}</b><small>{lang === "ar" ? "اشرحلي، اختبرني، ملفاتي" : "Learn, test, files"}</small></span>
          </button>
          <button type="button" className="hm-door" onClick={() => props.onUpload(focusSubject.name)}>
            <span aria-hidden>➕</span>
            <span><b>{lang === "ar" ? "ضيف ملفات" : "Add files"}</b><small>{lang === "ar" ? "امتحان، محاضرة، أو مادة جديدة" : "Exam, lecture or new subject"}</small></span>
          </button>
        </div>
      )}

      {/* 🗺️ One map per uploaded subject (tabs), the same graphic as inside the subject. */}
      {SUBJECT_MAPS && !crunch && !during && subjects.length > 0 && (
        <SubjectMaps subjects={subjects} focus={focusSubject?.key} paid={!quota || quota.paid || !!props.isAdmin} colorOf={colorOf} onOpen={(id) => props.onOpen(id, "map")} onUpgrade={props.onUpgrade} />
      )}

      {/* 2½ · «🔥 سلسلة المذاكرة» + «سؤال اليوم»: one small reason to open the app every day. */}
      {!crunch && focus && <DailyBoost key={`dy-${focus.result.id}`} item={focus} onOpen={() => props.onOpen(focus.result.id, "exam")} />}

      {/* One pay moment at a time: the exam-near paywall, else the plan card. */}
      {!during && paywall}
      {!crunch && !(HOME_V2 && paywall) && focus && quota && !quota.paid && !props.isAdmin && <PlanLadder onPick={props.onUpgrade} />}

      {props.isAdmin && props.onAdmin && (
        <button className="card nafas-card admin-entry" onClick={props.onAdmin}>
          <span aria-hidden>🛡️</span>
          <span><b>{lang === "ar" ? "لوحة الإدارة" : "Admin panel"}</b><span className="muted small" style={{ display: "block" }}>{lang === "ar" ? "ظاهرة ليك إنت بس." : "Visible only to you."}</span></span>
        </button>
      )}

      {/* The «nice to have» cards: inline in v1; in v2 one fold, and nothing at all on exam night. */}
      {!crunch && (HOME_V2 ? (
        <details className="hm-more">
          <summary>{ar ? "⋯ حاجات تانية (الدفعة، تيليجرام، التطبيق…)" : "⋯ More (batch, Telegram, app…)"}</summary>
          <div>{extras}</div>
        </details>
      ) : extras)}
    </main>
  );
}

function HomeAsk({ onAsk }: { onAsk: (seed?: string) => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const [q, setQ] = useState("");
  return (
    <section className="hm-ask" aria-label={ar ? "اسأل أي حاجة" : "Ask anything"}>
      <b>✍️ {ar ? "اسأل أي حاجة" : "Ask anything"}</b>
      <form onSubmit={(e) => {
        e.preventDefault();
        // The videos say «اكتبله: فاضلّي كام ساعة؟» — so typing it here opens the hours plan, not a chat.
        if (ar && /كام\s*ساع|فاض?ل+ّ?ي/.test(q)) {
          const n = Number((q.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).match(/\d+/) ?? [])[0]);
          if (n > 0 && n <= 72) { saveExamAt(Date.now() + n * 3_600_000); location.reload(); return; }
          document.getElementById("hours")?.scrollIntoView({ behavior: "smooth" });
          return;
        }
        onAsk(q.trim() || undefined);
      }}>
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} maxLength={4000} dir="auto"
          placeholder={ar ? "مقال، برجراف، مسألة، ترجمة… اكتب طلبك" : "Essay, paragraph, problem, translation…"} />
        <button className="btn primary">{ar ? "اسأل" : "Ask"}</button>
      </form>
      <div className="chips-row">
        {ASK_STARTS.slice(0, 5).map((x) => (
          <button key={x.ar} type="button" onClick={() => setQ(ar ? x.ar : x.en)}>{x.icon} {(ar ? x.ar : x.en).replace(/[ :]+$/, "")}</button>
        ))}
      </div>
    </section>
  );
}

function UpNext({ lectures, exams, onOpen, quiet }: { lectures: Lecture[]; exams: Exam[]; onOpen: () => void; /** Show nothing (no «add your schedule» card) when there's nothing coming. */ quiet?: boolean }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const now = new Date();
  const lec = lectures.map((l) => ({ l, at: nextLecture(l, now) })).sort((a, b) => +a.at - +b.at)[0];
  const ex = exams.filter((e) => new Date(e.exam_at) > now).sort((a, b) => a.exam_at.localeCompare(b.exam_at))[0];
  if (!lec && !ex)
    return quiet ? null : (
      <button className="card nafas-card" onClick={onOpen}>
        <span aria-hidden>🗓️</span>
        <span>
          <b>{tr("ضيف جدول محاضراتك وامتحاناتك", "Add your lectures & exams")}</b>
          <span className="muted small" style={{ display: "block" }}>{tr("وتوقّع يفكّرك بكل حاجة على الإيميل.", "Tawaqqa will remind you of everything by email.")}</span>
        </span>
      </button>
    );
  return (
    <div className="upnext">
      {lec && (
        <button className="card" onClick={onOpen}>
          <span className="lbl">⏰ {tr("المحاضرة الجاية", "Next lecture")}</span>
          <b>{lec.l.subject}</b>
          <span className="muted small">{countdown(lec.at, lang)}{lec.l.place ? ` · ${lec.l.place}` : ""}</span>
        </button>
      )}
      {ex && (
        <button className="card" onClick={onOpen}>
          <span className="lbl">📅 {tr("أقرب امتحان", "Next exam")}</span>
          <b>{ex.subject}</b>
          <span className="muted small">{countdown(new Date(ex.exam_at), lang)}</span>
        </button>
      )}
    </div>
  );
}
