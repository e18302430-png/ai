import { StudyJourney } from "./StudyJourney";
import type { LearnQuizHistoryItem } from "../lib/api";
import { TutorStart, type StudyDraft } from "./TutorStart";
import type { QuotaStatus, SavedAnalysis } from "../lib/types";
import { isSample } from "../lib/store";
import { countdown, nextLecture, type Exam, type Lecture } from "../lib/schedule";
import { Paywall } from "../ui/Paywall";
import { lockedSummary } from "../lib/paywall";
import { daysUntil } from "../lib/plan";
import { nextExam, tip, todayItems } from "../lib/stats";
import { BooksArt, Mascot } from "../ui/art";
import { IconBook, IconChevron, IconClock, IconRepeat, IconTarget } from "../ui/icons";
import { Ring } from "../ui/Ring";
import { NextStepCard } from "../ui/NextStepCard";
import type { StepTab } from "../lib/nextStep";
import { subjectColor, tierColor, useT } from "../ui/context";

export function Home(props: {
  name: string;
  items: SavedAnalysis[];
  quota: QuotaStatus | null;
  onNew: () => void;
  onBook: (id?: string) => void;
  onQuiz: (attempt: LearnQuizHistoryItem) => void;
  onGuide: () => void;
  onWhatsApp?: () => void;
  onOpen: (id: string, tab?: StepTab) => void;
  onSeeAll: () => void;
  onProfile: () => void;
  onSupport: () => void;
  onUpgrade: () => void;
  onNafas: () => void;
  lectures: Lecture[];
  exams: Exam[];
  onSchedule: () => void;
  onBank: () => void;
  onLectures: () => void;
  onLearn?: (draft: StudyDraft) => void;
  isAdmin?: boolean;
  onAdmin?: () => void;
  placeText?: string;
}) {
  const { t, lang } = useT();
  const { items, quota } = props;
  const hour = new Date().getHours();
  const greeting = hour < 15 ? t.greet_morning : t.greet_evening;
  const display = props.name || t.student;

  const today = todayItems(items);
  const next = nextExam(items);
  const nextToday = next ? today.filter((x) => x.analysisId === next.result.id) : [];
  const nextDone = nextToday.filter((x) => x.done).length;
  const advice = tip(items);

  // Group today's tasks by subject.
  const groups = items
    .map((a, i) => {
      const tasks = today.filter((x) => x.analysisId === a.result.id);
      return { a, i, tasks, done: tasks.filter((x) => x.done).length, minutes: tasks.reduce((s, x) => s + x.task.minutes, 0) };
    })
    .filter((g) => g.tasks.length > 0);

  return (
    <main className="screen wide stack-lg">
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
          <button className="icon-btn" onClick={props.onSupport} aria-label={t.nav_support}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17h.01" /></svg>
          </button>
        </div>
      </header>

      <div className="home-grid">
        <div className="stack-lg">
          <StudyJourney items={items} onOpen={props.onOpen} onBook={props.onBook} onQuiz={props.onQuiz} />
          <section className="study-workspace">
            <div>
              <h2>{lang === "ar" ? "تذاكر إيه النهارده؟" : "What are you studying today?"}</h2>
              <p>{lang === "ar" ? "ابدأ من ملفاتك أو ادخل على طول على الدرس اللي واقف معاك." : "Start from your files or go straight to the lesson you’re stuck on."}</p>
              <div className="study-workspace-actions">
                <button className="btn primary" onClick={props.onNew}>{lang === "ar" ? "ارفع موادك" : "Upload course materials"}</button>
                <button className="btn" onClick={() => props.onBook()}>{lang === "ar" ? "حلّل كتاب PDF" : "Analyse a textbook"}</button>
                {props.onWhatsApp && <button className="btn" onClick={props.onWhatsApp}>WhatsApp</button>}
                <button className="btn" onClick={props.onGuide}>{lang === "ar" ? "دليل البداية" : "Getting started"}</button>
              </div>
            </div>
            {props.onLearn && <TutorStart onStart={props.onLearn} />}
          </section>
          <section className="hero">
            {next ? (
              <>
                <h2>{next.result.meta.subject}</h2>
                <p>{t.days_left(daysUntil(next.examDate))} · {t.hero_tasks(nextDone, nextToday.length)}</p>
                <div className="progress"><span style={{ width: `${nextToday.length ? (nextDone / nextToday.length) * 100 : 0}%` }} /></div>
                <button className="btn light" onClick={() => props.onOpen(next.result.id, "plan")}>{t.continue_btn}</button>
              </>
            ) : items.length > 0 && isSample(items[0].result.id) ? (
              <>
                <span className="pill" style={{ background: "var(--hl)", color: "#14161F", justifySelf: "start" }}>🎁 {lang === "ar" ? "هدية أول يوم" : "Day-one gift"}</span>
                <h2>{lang === "ar" ? "شوف توقّع بيعمل إيه — على مادة جاهزة" : "See what Tawaqqa does — on a ready subject"}</h2>
                <p>{lang === "ar" ? "خريطة الأهم، خطة يوم بيوم، امتحان تجريبي بالبابل شيت، وبطاقات — كله جاهز تلعب فيه دلوقتي من غير ما تصرف من رصيدك." : "Prediction map, day-by-day plan, timed mock exam and flashcards — all ready to explore, free."}</p>
                <div className="row wrap" style={{ gap: 8 }}>
                  <button className="btn light" onClick={() => props.onOpen(items[0].result.id, "map")}>{lang === "ar" ? "افتح المادة التجريبية" : "Open the sample"}</button>
                  <button className="btn" style={{ background: "transparent", color: "#fff", borderColor: "rgba(255,255,255,.4)" }} onClick={props.onNew}>{lang === "ar" ? "حلّل مادتي" : "Analyse mine"}</button>
                </div>
              </>
            ) : items.length > 0 ? (
              <>
                <h2>{items[0].result.meta.subject}</h2>
                <p>{lang === "ar" ? "حدد ميعاد الامتحان عشان الخطة والعدّاد والتذكيرات يتظبطوا عليه." : "Set the exam date so your plan, countdown and reminders fit it."}</p>
                <div style={{ height: 14 }} />
                <button className="btn light" onClick={() => props.onOpen(items[0].result.id, "plan")}>{lang === "ar" ? "حدد ميعاد الامتحان" : "Set exam date"}</button>
              </>
            ) : (
              <>
                <h2>{t.hero_no_exam_title}</h2>
                <p>{t.hero_no_exam_body}</p>
                <div style={{ height: 14 }} />
                <button className="btn light" onClick={props.onNew}>{t.start_btn}</button>
              </>
            )}
            <BooksArt />
          </section>

          {props.isAdmin && props.onAdmin && (
            <button className="card nafas-card admin-entry" onClick={props.onAdmin}>
              <span aria-hidden>🛡️</span>
              <span>
                <b>{lang === "ar" ? "لوحة الإدارة" : "Admin panel"}</b>
                <span className="muted small" style={{ display: "block" }}>{lang === "ar" ? "المدفوعات والدعم والمكتبة والمشرفين — ظاهرة ليك إنت بس." : "Payments, support, library and admins — visible only to you."}</span>
              </span>
            </button>
          )}

          {(next ?? items[0]) && <NextStepCard item={(next ?? items[0])!} showSubject hide={["date"]} onGo={(tab) => props.onOpen((next ?? items[0])!.result.id, tab)} />}

          {quota && !quota.paid && (() => {
            // Paywall moment 4: an exam on the student's own schedule is ≤ 3 days away.
            const soon = props.exams.find((e) => { const d = (new Date(e.exam_at).getTime() - Date.now()) / 86_400_000; return d > 0 && d <= 3; });
            if (!soon) return null;
            const a = items.find((x) => x.result.meta.subject === soon.subject) ?? items[0];
            const L = a ? lockedSummary(a.result) : null;
            return (
              <Paywall
                headline={lang === "ar" ? `امتحان ${soon.subject} ${countdown(new Date(soon.exam_at), lang)}` : `${soon.subject} exam ${countdown(new Date(soon.exam_at), lang)}`}
                value={L && L.mass > 0 ? (lang === "ar" ? `حوالي ${L.mass}% من الأسئلة المتوقعة في مواضيع لسه مقفولة عندك.` : `About ${L.mass}% of the expected questions are in topics still locked for you.`) : (lang === "ar" ? "افتح الخريطة كاملة والمدرّس الذكي والخطة لحد الامتحان." : "Unlock the full map, tutor and plan.")}
                cta={lang === "ar" ? "افتح كل حاجة قبل الامتحان" : "Unlock everything before the exam"}
                onUpgrade={props.onUpgrade}
                subject={soon.subject}
              />
            );
          })()}

          <button className="studio-cta" onClick={props.onLectures}>
            <span className="sc-ico" aria-hidden>🎙️</span>
            <span style={{ minWidth: 0 }}>
              <b>{lang === "ar" ? "استوديو المحاضرة" : "Lecture studio"}</b>
              <span className="small">{lang === "ar" ? "ارفع PDF المحاضرة أو سجّلها صوت ← ملخص عبقري، وخريطة ذهنية، واختبار، وبطاقات، وبودكاست بالمصري تسمعه في المواصلات." : "Upload the lecture PDF or record it → notes, mind map, quiz, cards and a podcast."}</span>
            </span>
            <span className="sc-go" aria-hidden>←</span>
          </button>

          <UpNext lectures={props.lectures} exams={props.exams} onOpen={props.onSchedule} />

          <section className="stack">
            <div className="section-head">
              <h2>{t.todays_plan}</h2>
              {items.length > 0 && <button className="link-btn" onClick={props.onSeeAll}>{t.see_all}</button>}
            </div>
            {groups.length === 0 && (
              <div className="card empty">
                <Mascot mood="think" />
                <p className="muted small">{items.length === 0 ? t.home_empty_body : t.no_tasks_today}</p>
                {items.length === 0 && <button className="btn primary" onClick={props.onNew}>{t.start_btn}</button>}
              </div>
            )}
            {groups.map((g) => {
              const color = subjectColor(g.i);
              const learn = g.tasks.some((x) => x.task.kind === "learn");
              const mock = g.tasks.some((x) => x.task.kind === "mock");
              return (
                <button key={g.a.result.id} className="task-card" onClick={() => props.onOpen(g.a.result.id, "plan")}>
                  <span className="ico" style={{ background: color }}>{mock ? <IconTarget /> : learn ? <IconBook /> : <IconRepeat />}</span>
                  <span>
                    <b>{g.a.result.meta.subject}</b>
                    <span className="meta">
                      <span className="row" style={{ gap: 4 }}><span style={{ width: 14, height: 14, display: "inline-flex" }}><IconClock /></span>{t.fmt_hm(g.minutes)}</span>
                      <span>{t.tasks_count(g.tasks.length)}</span>
                    </span>
                  </span>
                  <Ring value={g.tasks.length ? g.done / g.tasks.length : 0} color={color} />
                </button>
              );
            })}
          </section>
        </div>

        <div className="stack-lg">
          {advice && (
            <button className="card tip" onClick={() => props.onOpen(advice.analysisId, "map")}>
              <Mascot />
              <span>
                <b>{t.ai_tip}</b>
                <span className="muted small" style={{ display: "block" }}>
                  {advice.topic ? t.tip_text(advice.subject, advice.topic, Math.round(advice.probability * 100)) : t.tip_generic}
                </span>
              </span>
            </button>
          )}

          <button className="card nafas-card" onClick={props.onBank}>
            <span aria-hidden>📚</span>
            <span>
              <b>{lang === "ar" ? "مكتبة المادة" : "Course library"}</b>
              <span className="muted small" style={{ display: "block" }}>{lang === "ar" ? "محاضرات وامتحانات قديمة وتوصيف مقررات لكل جامعة وكلية — من دفعتك ولدفعتك." : "Lectures, past exams and syllabi for every faculty — by your batch, for your batch."}</span>
            </span>
          </button>

          <button className="card nafas-card" onClick={props.onNafas}>
            <span aria-hidden>🫁</span>
            <span>
              <b>{lang === "ar" ? "متوتر؟" : "Stressed?"}</b>
              <span className="muted small" style={{ display: "block" }}>{lang === "ar" ? "دقيقتين نَفَس، وبعدين حاجتين بس للنهارده." : "Two minutes of breathing, then just two things for today."}</span>
            </span>
          </button>

          {items.length > 0 && (
            <section className="stack">
              <div className="section-head">
                <h2>{t.my_subjects}</h2>
                <span className="muted small">{t.subjects_count(items.length)}</span>
              </div>
              {items.map((a) => {
                const top = a.result.topics.slice(0, 8);
                return (
                  <button key={a.result.id} className="card subject-card" onClick={() => props.onOpen(a.result.id)}>
                    <div className="stack" style={{ gap: 2 }}>
                      <h3>{a.result.meta.subject}</h3>
                      <span className="muted small">
                        {a.result.meta.track}
                        {a.examDate ? ` · ${t.days_left(daysUntil(a.examDate))}` : ""}
                      </span>
                    </div>
                    <div className="row" style={{ gap: 8 }}>
                      <div className="mini-bars" aria-hidden>
                        {top.map((tp) => <span key={tp.id} style={{ height: `${tp.probability * 100}%`, background: tierColor(tp.probability) }} />)}
                      </div>
                      <span style={{ width: 18, height: 18, display: "inline-flex", color: "var(--muted)" }}><IconChevron rtl={lang === "ar"} /></span>
                    </div>
                  </button>
                );
              })}
            </section>
          )}
        </div>
      </div>
    </main>
  );
}

function UpNext({ lectures, exams, onOpen }: { lectures: Lecture[]; exams: Exam[]; onOpen: () => void }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const now = new Date();
  const lec = lectures.map((l) => ({ l, at: nextLecture(l, now) })).sort((a, b) => +a.at - +b.at)[0];
  const ex = exams.filter((e) => new Date(e.exam_at) > now).sort((a, b) => a.exam_at.localeCompare(b.exam_at))[0];
  if (!lec && !ex)
    return (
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
