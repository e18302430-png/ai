import { SessionBudget } from "../ui/SessionBudget";
import { StudyJourney } from "./StudyJourney";
import { DailyBoost } from "../ui/DailyBoost";
import type { LearnQuizHistoryItem } from "../lib/api";
import type { QuotaStatus, SavedAnalysis } from "../lib/types";
import { countdown, nextLecture, type Exam, type Lecture } from "../lib/schedule";
import { Paywall } from "../ui/Paywall";
import { lockedSummary } from "../lib/paywall";
import { daysUntil } from "../lib/plan";
import { nextExam, tip, todayItems } from "../lib/stats";
import { Mascot } from "../ui/art";
import { IconBook, IconChevron, IconClock, IconRepeat, IconTarget } from "../ui/icons";
import { Ring } from "../ui/Ring";
import { NextStepCard } from "../ui/NextStepCard";
import { JourneyBar } from "../ui/JourneyBar";
import type { Tab } from "./Result";
import { HomeFlows } from "../ui/HomeFlows";
import { TelegramConnect } from "../ui/TelegramConnect";
import { useState } from "react";
import "../ui/home-simple.css";
import { subjectColor, tierColor, useT } from "../ui/context";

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
  onSupport: () => void;
  onUpgrade: () => void;
  onNafas: () => void;
  lectures: Lecture[];
  exams: Exam[];
  onSchedule: () => void;
  onBank: () => void;
  onLectures: () => void;
  /** Opens «ارفع موادك» straight away (new subject, lecture, exam…). */
  onUpload: () => void;
  onTour?: () => void;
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
  const advice = tip(items);

  // Group today's tasks by subject.
  const groups = items
    .map((a, i) => {
      const tasks = today.filter((x) => x.analysisId === a.result.id);
      return { a, i, tasks, done: tasks.filter((x) => x.done).length, minutes: tasks.reduce((s, x) => s + x.task.minutes, 0) };
    })
    .filter((g) => g.tasks.length > 0);

  // One subject in focus: the next exam's, unless the student picked another.
  const [focusId, setFocusId] = useState<string | undefined>();
  const focus = items.find((x) => x.result.id === focusId) ?? next ?? items[0];
  const fid = focus?.result.id ?? "";
  const ar = lang === "ar";
  const hasPapers = !!focus?.result.examPapers?.length;
  const actions = [
    { id: "tutor", icon: "🧑‍🏫", t: ar ? "اشرحلي درس" : "Explain a lesson", d: ar ? "مدرّس خاص من موادك" : "A tutor from your files", go: () => props.onOpen(fid, "tutor") },
    { id: "exam", icon: "📝", t: ar ? "اختبرني" : "Test me", d: ar ? "امتحان بأسلوب الممتحن" : "A mock in the examiner's style", go: () => props.onOpen(fid, "exam") },
    { id: "papers", icon: "🧾", t: ar ? "امتحاناتي محلولة" : "Solved papers", d: hasPapers ? (ar ? "كل سؤال بحلّه" : "Every question solved") : (ar ? "ارفع امتحان ونحلّه" : "Upload a paper"), go: () => (hasPapers ? props.onOpen(fid, "papers") : props.onUpload()) },
    { id: "route", icon: "🎯", t: ar ? "طريقي لهدفي" : "Route to my goal", d: ar ? "أقل مواضيع، أعلى درجة" : "Fewest topics, top score", go: () => props.onOpen(fid, "route") },
    { id: "cards", icon: "🃏", t: ar ? "راجع بسرعة" : "Quick review", d: ar ? "بطاقات قبل ما تنسى" : "Cards before you forget", go: () => props.onOpen(fid, "cards") },
    { id: "summary", icon: "🌙", t: ar ? "ليلة الامتحان" : "Night before", d: ar ? "كل المهم في صفحة" : "Essentials on one page", go: () => props.onOpen(fid, "summary") },
  ];
  const paywall = quota && !quota.paid ? (() => {
    // Paywall moment 4: an exam on the student's own schedule is ≤ 3 days away.
    const soon = props.exams.find((e) => { const d = (new Date(e.exam_at).getTime() - Date.now()) / 86_400_000; return d > 0 && d <= 3; });
    if (!soon) return null;
    const a = items.find((x) => x.result.meta.subject === soon.subject) ?? items[0];
    const L = a ? lockedSummary(a.result) : null;
    return (
      <Paywall
        headline={ar ? `امتحان ${soon.subject} ${countdown(new Date(soon.exam_at), lang)}` : `${soon.subject} exam ${countdown(new Date(soon.exam_at), lang)}`}
        value={L && L.mass > 0 ? (ar ? `حوالي ${L.mass}% من الأسئلة المتوقعة في مواضيع لسه مقفولة عندك.` : `About ${L.mass}% of the expected questions are in topics still locked.`) : ""}
        cta={ar ? "افتح كل حاجة قبل الامتحان" : "Unlock everything before the exam"}
        onUpgrade={props.onUpgrade}
        subject={soon.subject}
      />
    );
  })() : null;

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
          <button className="icon-btn" onClick={props.onSupport} aria-label={t.nav_support}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17h.01" /></svg>
          </button>
        </div>
      </header>

      {/* 1 · Which subject — everything below follows it. */}
      {items.length > 1 && (
        <div className="hm-subjects" role="tablist" aria-label={lang === "ar" ? "مادتك" : "Your subject"}>
          {items.map((x, n) => (
            <button key={x.result.id} type="button" role="tab" aria-selected={x.result.id === focus?.result.id} onClick={() => setFocusId(x.result.id)}>
              <i style={{ background: subjectColor(n) }} aria-hidden />{x.result.meta.subject}
            </button>
          ))}
        </div>
      )}

      {/* 2 · The one thing to do now. */}
      {focus ? (
        <section className="hm-now">
          <JourneyBar item={focus} subject />
          <NextStepCard item={focus} showSubject hide={["date"]} onGo={(tab) => props.onOpen(focus.result.id, tab)} />
        </section>
      ) : (
        <section className="hm-empty">
          <span aria-hidden>📤</span>
          <h1>{lang === "ar" ? `يلا يا ${display.split(/\s+/)[0]}، نبدأ بموادك` : "Let's start with your material"}</h1>
          <p>{lang === "ar" ? "ارفع مادة، محاضرة أو امتحان — وتوقّع يعملك كل حاجة منها." : "Upload a subject, lecture or exam — Tawaqqa builds everything from it."}</p>
          <button className="btn primary" onClick={props.onUpload}>{lang === "ar" ? "📤 ارفع موادك" : "📤 Upload"}</button>
        </section>
      )}

      {/* 2b · «سؤال اليوم» + «🔥 سلسلة المذاكرة» — a reason to come back every day. */}
      {focus && <DailyBoost key={focus.result.id} item={focus} onOpen={() => props.onOpen(focus.result.id, "map")} />}

      {/* 3 · «عايز تعمل إيه النهارده؟» — every action is one tap. */}
      {focus && <section className="hm-actions" aria-labelledby="hm-actions-title">
        <h2 id="hm-actions-title">{lang === "ar" ? "عايز تعمل إيه النهارده؟" : "What do you want to do today?"}</h2>
        <button type="button" className="hm-upload" onClick={props.onUpload}>
          <span aria-hidden>📤</span>
          <span><b>{lang === "ar" ? "ارفع حاجة جديدة" : "Upload something new"}</b><small>{lang === "ar" ? "مادة جديدة، محاضرة، امتحان، أو صور — لمادة أو أكتر" : "A new subject, lecture, exam or photos"}</small></span>
          <span aria-hidden>＋</span>
        </button>
        {(
          <div className="hm-grid">
            {actions.map((a) => (
              <button key={a.id} type="button" onClick={a.go}>
                <span aria-hidden>{a.icon}</span><b>{a.t}</b><small>{a.d}</small>
              </button>
            ))}
          </div>
        )}
      </section>}

      {props.isAdmin && props.onAdmin && (
        <button className="card nafas-card admin-entry" onClick={props.onAdmin}>
          <span aria-hidden>🛡️</span>
          <span><b>{lang === "ar" ? "لوحة الإدارة" : "Admin panel"}</b><span className="muted small" style={{ display: "block" }}>{lang === "ar" ? "ظاهرة ليك إنت بس." : "Visible only to you."}</span></span>
        </button>
      )}
      {paywall}

      {/* 4 · Complete workflows for this subject. */}
      {focus && <HomeFlows key={focus.result.id} items={[focus]} firstId={focus.result.id} onOpen={(id, tab) => props.onOpen(id, tab)} />}

      {/* 5 · Telegram, then everything else folded away. */}
      <TelegramConnect admin={props.isAdmin} />

      <details className="hm-more">
        <summary>🧰 {lang === "ar" ? "أدوات أكتر" : "More tools"} <small>{lang === "ar" ? "الجدول، المكتبة، استوديو المحاضرة، خطة النهارده…" : "Schedule, library, lecture studio, today's plan…"}</small></summary>
        <div className="stack-lg">
          <SessionBudget items={items} tasks={today} open={(id, taskId) => props.onOpen(id, "plan", taskId)} />
          <UpNext lectures={props.lectures} exams={props.exams} onOpen={props.onSchedule} />
          {groups.length > 0 && (
            <section className="stack">
              <div className="section-head">
                <h2>{t.todays_plan}</h2>
                <button className="link-btn" onClick={props.onSeeAll}>{t.see_all}</button>
              </div>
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
          )}
          <StudyJourney items={items} onOpen={props.onOpen} onBook={props.onBook} onQuiz={props.onQuiz} />
          {advice && (
            <button className="card tip" onClick={() => props.onOpen(advice.analysisId, "map")}>
              <Mascot />
              <span>
                <b>{t.ai_tip}</b>
                <span className="muted small" style={{ display: "block" }}>{advice.topic ? t.tip_text(advice.subject, advice.topic, Math.round(advice.probability * 100)) : t.tip_generic}</span>
              </span>
            </button>
          )}
          <div className="hm-tools">
            <button className="card nafas-card" onClick={props.onLectures}><span aria-hidden>🎙️</span><span><b>{lang === "ar" ? "استوديو المحاضرة" : "Lecture studio"}</b><span className="muted small" style={{ display: "block" }}>{lang === "ar" ? "ملخص، خريطة ذهنية، اختبار وبودكاست من أي محاضرة." : "Summary, mind map, quiz and podcast from any lecture."}</span></span></button>
            <button className="card nafas-card" onClick={props.onBank}><span aria-hidden>📚</span><span><b>{lang === "ar" ? "مكتبة المادة" : "Course library"}</b><span className="muted small" style={{ display: "block" }}>{lang === "ar" ? "محاضرات وامتحانات قديمة لكل جامعة وكلية." : "Lectures and past papers by university."}</span></span></button>
            <button className="card nafas-card" onClick={props.onNafas}><span aria-hidden>🫁</span><span><b>{lang === "ar" ? "متوتر؟" : "Stressed?"}</b><span className="muted small" style={{ display: "block" }}>{lang === "ar" ? "دقيقتين نَفَس، وبعدين حاجتين بس للنهارده." : "Two minutes of breathing."}</span></span></button>
            {props.onTour && <button className="card nafas-card" onClick={props.onTour}><span aria-hidden>🎬</span><span><b>{lang === "ar" ? "جولة سريعة في توقّع" : "Quick tour"}</b><span className="muted small" style={{ display: "block" }}>{lang === "ar" ? "توقّع بيعمل إيه، وإزاي تربط تيليجرام." : "What Tawaqqa does and how to link Telegram."}</span></span></button>}
          </div>
          {items.length > 0 && (
            <section className="stack">
              <div className="section-head"><h2>{t.my_subjects}</h2><span className="muted small">{t.subjects_count(items.length)}</span></div>
              {items.map((a) => (
                <button key={a.result.id} className="card subject-card" onClick={() => props.onOpen(a.result.id)}>
                  <div className="stack" style={{ gap: 2 }}>
                    <h3>{a.result.meta.subject}</h3>
                    <span className="muted small">{a.result.meta.track}{a.examDate ? ` · ${t.days_left(daysUntil(a.examDate))}` : ""}</span>
                  </div>
                  <div className="row" style={{ gap: 8 }}>
                    <div className="mini-bars" aria-hidden>{a.result.topics.slice(0, 8).map((tp) => <span key={tp.id} style={{ height: `${tp.probability * 100}%`, background: tierColor(tp.probability) }} />)}</div>
                    <span style={{ width: 18, height: 18, display: "inline-flex", color: "var(--muted)" }}><IconChevron rtl={lang === "ar"} /></span>
                  </div>
                </button>
              ))}
            </section>
          )}
        </div>
      </details>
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
