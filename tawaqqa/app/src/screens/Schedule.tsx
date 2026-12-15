import { useEffect, useState } from "react";
import {
  addExam, addLecture, countdown, deleteExam, deleteLecture, getEmailPrefs, listExams, listLectures, nextLecture, setEmailPrefs,
  type EmailPrefs, type Exam, type Lecture,
} from "../lib/schedule";
import type { SavedAnalysis } from "../lib/types";
import { cloud } from "../lib/supabase";
import { useT } from "../ui/context";

const DAYS_AR = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const DAYS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** «جدولي»: weekly lectures + exam timetable, with in-app countdowns and email reminders. */
export function Schedule({ items }: { items: SavedAnalysis[] }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const subjects = [...new Set(items.map(item => item.result.meta.subject))];
  const meetings = items.flatMap(item => (item.extras?.meetingQuestions ?? []).map(q => ({ ...q, subject: item.result.meta.subject })))
    .sort((a, b) => a.when.localeCompare(b.when));
  const days = lang === "ar" ? DAYS_AR : DAYS_EN;
  const [lectures, setLectures] = useState<Lecture[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [prefs, setPrefs] = useState<EmailPrefs | null>(null);
  const [tab, setTab] = useState<"exams" | "lectures">("exams");
  const [err, setErr] = useState<string | null>(null);

  const load = async () => {
    setLectures(await listLectures());
    setExams(await listExams());
  };
  useEffect(() => {
    load();
    getEmailPrefs().then(setPrefs);
  }, []);

  // lecture form
  const [ls, setLs] = useState("");
  const [lw, setLw] = useState(new Date().getDay());
  const [lt, setLt] = useState("09:00");
  const [lp, setLp] = useState("");
  const [lr, setLr] = useState(60);
  // exam form
  const [es, setEs] = useState("");
  const [ed, setEd] = useState("");
  const [et, setEt] = useState("09:00");
  const [ep, setEp] = useState("");

  const now = new Date();
  const upcomingExams = exams.filter((e) => new Date(e.exam_at) > now);
  const pastExams = exams.filter((e) => new Date(e.exam_at) <= now);

  const run = async (fn: () => Promise<void>) => {
    setErr(null);
    try {
      await fn();
      await load();
    } catch {
      setErr(tr("ما اتحفظش، جرّب تاني.", "Not saved, try again."));
    }
  };

  return (
    <main className="screen stack-lg">
      <h2 style={{ fontSize: 24 }}>{tr("جدولي", "My schedule")}</h2>
      <p className="muted small">
        {cloud
          ? tr("ضيف محاضراتك وامتحاناتك، وتوقّع هيفكّرك على الإيميل قبل كل محاضرة، وبعدّاد قبل كل امتحان (أسبوع، 3 أيام، يوم، و3 ساعات)، وبخطة كل يوم الصبح.", "Add lectures and exams — Tawaqqa emails you before each lecture, counts down to each exam, and sends a morning plan.")
          : tr("ضيف محاضراتك وامتحاناتك وهتظهر في الرئيسية بعدّاد. التذكير بالإيميل بيشتغل بعد ربط المنصة بحسابك.", "Add lectures and exams; reminders by email work once your account is connected.")}
      </p>

      <div className="seg block" role="tablist" style={{ maxWidth: 420 }}>
        <button role="tab" aria-selected={tab === "exams"} onClick={() => setTab("exams")}>{tr("الامتحانات", "Exams")} ({upcomingExams.length})</button>
        <button role="tab" aria-selected={tab === "lectures"} onClick={() => setTab("lectures")}>{tr("المحاضرات", "Lectures")} ({lectures.length})</button>
      </div>
      {tab === "lectures" && meetings.length > 0 && <section className="card stack">
        <h3>{tr("أسئلتي لمواعيد المحاضرات", "Questions for class")}</h3>
        {meetings.map(q => <details key={q.id}><summary>{new Date(q.when).toLocaleString(lang)} · {q.subject}</summary>
          <p dir="auto">{q.question}</p><blockquote dir="auto">{q.source.text}</blockquote>
          <p className="small">{q.source.title} · <bdi>{Math.floor(q.source.at / 60)}:{String(Math.floor(q.source.at % 60)).padStart(2, "0")}</bdi></p>
        </details>)}
      </section>}
      {err && <div className="error" role="alert">{err}</div>}
      <datalist id="subjects">{subjects.map((s) => <option key={s} value={s} />)}</datalist>

      {tab === "exams" && (
        <>
          <section className="card stack">
            <h3>{tr("ضيف امتحان", "Add an exam")}</h3>
            <input className="input" list="subjects" aria-label={tr("المادة", "Subject")} placeholder={tr("المادة", "Subject")} value={es} onChange={(e) => setEs(e.target.value)} maxLength={120} />
            <div className="row wrap" style={{ gap: 8 }}>
              <input className="input" style={{ flex: "1 1 150px" }} type="date" aria-label={tr("ميعاد الامتحان", "Exam date")} value={ed} onChange={(e) => setEd(e.target.value)} />
              <input className="input" style={{ flex: "1 1 110px" }} type="time" aria-label={tr("ساعة الامتحان", "Exam time")} value={et} onChange={(e) => setEt(e.target.value)} />
            </div>
            <input className="input" placeholder={tr("المكان / اللجنة (اختياري)", "Place (optional)")} value={ep} onChange={(e) => setEp(e.target.value)} maxLength={120} />
            <button
              className="btn primary"
              disabled={!es.trim() || !ed}
              onClick={() => run(async () => {
                await addExam({ subject: es.trim(), exam_at: new Date(`${ed}T${et}:00`).toISOString(), place: ep.trim() || null });
                setEs(""); setEd(""); setEp("");
              })}
            >
              {tr("ضيف للجدول", "Add")}
            </button>
          </section>
          {upcomingExams.map((e) => {
            const at = new Date(e.exam_at);
            const days = (at.getTime() - now.getTime()) / 86_400_000;
            return (
              <article key={e.id} className={`card sched-item ${days <= 3 ? "urgent" : ""}`}>
                <div className="sched-date">
                  <b>{at.toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB", { day: "numeric" })}</b>
                  <span>{at.toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB", { month: "short" })}</span>
                </div>
                <div className="stack" style={{ gap: 2 }}>
                  <b>{e.subject}</b>
                  <span className="muted small">{at.toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB", { weekday: "long" })} · {at.toLocaleTimeString(lang === "ar" ? "ar-EG" : "en-GB", { hour: "numeric", minute: "2-digit" })}{e.place ? ` · ${e.place}` : ""}</span>
                  <span className="pill brand" style={{ justifySelf: "start" }}>⏳ {countdown(at, lang)}</span>
                </div>
                <button className="link-btn muted-link" onClick={() => run(() => deleteExam(e.id))}>{tr("حذف", "Delete")}</button>
              </article>
            );
          })}
          {pastExams.length > 0 && <p className="muted tiny">{tr(`${pastExams.length} امتحان عدّى`, `${pastExams.length} past exam(s)`)}</p>}
        </>
      )}

      {tab === "lectures" && (
        <>
          <section className="card stack">
            <h3>{tr("ضيف محاضرة أسبوعية", "Add a weekly lecture")}</h3>
            <input className="input" list="subjects" aria-label={tr("المادة", "Subject")} placeholder={tr("المادة", "Subject")} value={ls} onChange={(e) => setLs(e.target.value)} maxLength={120} />
            <div className="row wrap" style={{ gap: 8 }}>
              <select className="input" style={{ flex: "1 1 140px" }} aria-label={tr("يوم المحاضرة", "Lecture day")} value={lw} onChange={(e) => setLw(Number(e.target.value))}>
                {days.map((d, i) => <option key={i} value={i}>{d}</option>)}
              </select>
              <input className="input" style={{ flex: "1 1 110px" }} type="time" aria-label={tr("ساعة المحاضرة", "Lecture time")} value={lt} onChange={(e) => setLt(e.target.value)} />
            </div>
            <div className="row wrap" style={{ gap: 8 }}>
              <input className="input" style={{ flex: "2 1 160px" }} placeholder={tr("المكان (مدرج / سكشن)", "Place")} value={lp} onChange={(e) => setLp(e.target.value)} maxLength={120} />
              <select className="input" style={{ flex: "1 1 140px" }} value={lr} onChange={(e) => setLr(Number(e.target.value))}>
                {[15, 30, 60, 120].map((m) => <option key={m} value={m}>{tr(`فكّرني قبلها بـ ${m} دقيقة`, `Remind ${m} min before`)}</option>)}
              </select>
            </div>
            <button className="btn primary" disabled={!ls.trim()} onClick={() => run(async () => { await addLecture({ subject: ls.trim(), weekday: lw, start_time: lt, place: lp.trim() || null, remind_min: lr }); setLs(""); setLp(""); })}>
              {tr("ضيف للجدول", "Add")}
            </button>
          </section>
          <div className="week">
            {days.map((d, i) => {
              const list = lectures.filter((l) => l.weekday === i);
              if (!list.length) return null;
              return (
                <section key={i} className="card stack" style={{ gap: 8 }}>
                  <b>{d}</b>
                  {list.map((l) => (
                    <div key={l.id} className="row between wrap lecture-row">
                      <span><b>{l.start_time}</b> · {l.subject}{l.place ? <span className="muted small"> — {l.place}</span> : null}</span>
                      <span className="row" style={{ gap: 8 }}>
                        <span className="muted tiny">{countdown(nextLecture(l), lang)}</span>
                        <button className="link-btn muted-link" onClick={() => run(() => deleteLecture(l.id))}>{tr("حذف", "Delete")}</button>
                      </span>
                    </div>
                  ))}
                </section>
              );
            })}
          </div>
        </>
      )}

      {prefs && (
        <section className="card stack">
          <h3>📧 {tr("التذكيرات على الإيميل", "Email reminders")}</h3>
          {([
            ["email_lectures", tr("قبل كل محاضرة", "Before each lecture")],
            ["email_exams", tr("عدّاد الامتحانات (أسبوع، 3 أيام، يوم، 3 ساعات)", "Exam countdown (7d, 3d, 1d, 3h)")],
            ["email_daily", tr("خطة النهارده كل يوم 7 الصبح", "Daily plan at 7am")],
            ["email_weekly", tr("تقرير أسبوعي يوم الجمعة", "Weekly report on Friday")],
          ] as [keyof EmailPrefs, string][]).map(([k, label]) => (
            <label key={k} className="check" style={{ color: "var(--ink)" }}>
              <input type="checkbox" checked={prefs[k]} onChange={(e) => { const next = { ...prefs, [k]: e.target.checked }; setPrefs(next); setEmailPrefs({ [k]: e.target.checked }); }} />
              <span>{label}</span>
            </label>
          ))}
        </section>
      )}
    </main>
  );
}
