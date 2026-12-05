import { LectureReview } from "../ui/LectureReview";
import { useState } from "react";
import type { LectureResult, SavedAnalysis } from "../lib/types";
import { modeOf } from "../lib/api";
import { LectureRecorder, LectureView } from "./LectureTool";
import { useT } from "../ui/context";
import { attachLecture, topicsFor } from "../lib/doctorSaid";
import { DoctorSaidStrip, LectureSavedNote } from "../ui/DoctorSaid";
import "./lecture-studio.css";

/** What one lecture turns into — shown before upload so the student knows exactly what they'll get. */
const OUTPUTS: [string, string, string][] = [
  ["⚡", "المحاضرة في 3 سطور", "The lecture in 3 lines"],
  ["🗂️", "ملاحظات منظمة بشرح مبسّط", "Organised, simplified notes"],
  ["⭐", "كل «مهم» قالها الدكتور — على الخريطة وفي تيليجرام", "Every «important» — on your map & Telegram"],
  ["🧠", "خريطة ذهنية", "Mind map"],
  ["📝", "اختبار على اللي اتشرح", "A quiz on what was taught"],
  ["🃏", "بطاقات مراجعة", "Flashcards"],
  ["🎧", "بودكاست بالمصري", "Egyptian-Arabic podcast"],
  ["📅", "خطة مذاكرتك تتظبط على كلامه", "Your study plan adapts to it"],
];

/**
 * «🎙️ استوديو المحاضرة» — three obvious steps: pick the subject → bring the lecture (record / voice /
 * PDF·photos) → get the study kit. The library underneath keeps every lecture with its subject.
 */
export function LectureTool(props: { items: SavedAnalysis[]; onChange?: (a: SavedAnalysis) => void; onBack: () => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const tr = (a: string, e: string) => (ar ? a : e);
  const [itemId, setItemId] = useState(props.items[0]?.result.id ?? "");
  const [subject, setSubject] = useState("");
  const [saved_, setSaved] = useState<{ subject: string; found: number } | null>(null);
  // Lectures made without a saved subject survive navigation (kept on this device; wiped on sign-out).
  const [fresh, setFreshState] = useState<LectureResult[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("tq-fresh-lectures") || "[]");
    } catch {
      return [];
    }
  });
  const setFresh = (f: (x: LectureResult[]) => LectureResult[]) =>
    setFreshState((cur) => {
      const next = f(cur).slice(0, 10);
      try {
        localStorage.setItem("tq-fresh-lectures", JSON.stringify(next));
      } catch {
        /* full or private mode */
      }
      return next;
    });
  const item = props.items.find((x) => x.result.id === itemId);
  const saved = item?.extras?.lectures ?? [];
  const library = [...fresh, ...saved];
  const subjectName = item?.result.meta.subject ?? subject.trim();
  const total = props.items.reduce((n, x) => n + (x.extras?.lectures?.length ?? 0), 0) + fresh.length;

  function done(r: LectureResult) {
    if (item && props.onChange) {
      const out = attachLecture(item, r);
      props.onChange(out.item);
      setSaved({ subject: item.result.meta.subject, found: out.found });
    } else {
      setFresh((f) => [r, ...f]);
      setSaved({ subject: subject.trim() || tr("الجهاز ده", "this device"), found: r.notes.emphasis?.length ?? 0 });
    }
    requestAnimationFrame(() => document.getElementById("ls-library")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  return (
    <main className="screen ls">
      <button className="link-btn ls-back" onClick={props.onBack}>{tr("→ الرئيسية", "← Home")}</button>

      <header className="ls-hero">
        <span className="ls-kicker">🎙️ {tr("استوديو المحاضرة", "Lecture studio")}</span>
        <h1>{tr("المحاضرة اللي سمعتها مرة… هتفهمها وتفتكرها للامتحان", "Heard it once? Now you'll understand it — and remember it for the exam")}</h1>
        <p>{tr("سجّلها وإنت قاعد، أو ابعت الفويس، أو صوّر الشيت — وفي دقايق تطلعلك مذاكرة كاملة جاهزة.", "Record it live, send the voice note, or snap the handout — a full study kit in minutes.")}</p>
        <div className="ls-wave" aria-hidden>{Array.from({ length: 28 }, (_, i) => <i key={i} style={{ ["--i" as string]: i }} />)}</div>
        <div className="ls-stats">
          <span>📚 {total} {tr("محاضرة في مكتبتك", "lectures saved")}</span>
          <span>⏱ {tr("لحد ساعة ونص للتسجيل", "Up to 90 min")}</span>
          <span>🔒 {tr("بنمسح الصوت بعد التفريغ", "Audio deleted after")}</span>
        </div>
      </header>

      <section className="ls-step">
        <div className="ls-step-h"><b>1</b><div><h2>{tr("المحاضرة دي لأي مادة؟", "Which subject is it for?")}</h2><small>{tr("عشان نحفظها مع المادة وتدخل في توقعاتها.", "So it's kept with the subject and its predictions.")}</small></div></div>
        <div className="ls-chips" role="radiogroup">
          {props.items.map((x) => (
            <button key={x.result.id} role="radio" aria-checked={itemId === x.result.id} className={itemId === x.result.id ? "on" : ""} onClick={() => setItemId(x.result.id)} dir="auto">
              {x.result.meta.subject}
              {(x.extras?.lectures?.length ?? 0) > 0 && <em>{x.extras!.lectures!.length}</em>}
            </button>
          ))}
          <button role="radio" aria-checked={!item} className={!item ? "on" : ""} onClick={() => setItemId("")}>➕ {tr("مادة تانية", "Another subject")}</button>
        </div>
        {!item && <input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={tr("اكتب اسم المادة (مثلًا: فسيولوجي)", "Subject name (e.g. Physiology)")} maxLength={160} autoFocus={props.items.length > 0} />}
      </section>

      <section className="ls-step ls-drop">
        <div className="ls-step-h"><b>2</b><div><h2>{tr("هات المحاضرة — بأي شكل", "Bring the lecture — any format")}</h2><small>{subjectName ? tr(`هتتحفظ مع «${subjectName}»`, `Saved with «${subjectName}»`) : tr("اختار المادة الأول أو اكتب اسمها", "Pick or type the subject first")}</small></div></div>
        <LectureRecorder
          subject={subjectName}
          level={item?.result.meta.level ?? "university"}
          track={item?.result.meta.track ?? ""}
          mode={modeOf(item?.result, lang)}
          topics={topicsFor(item)}
          onDone={done}
        />
      </section>

      <section className="ls-step">
        <div className="ls-step-h"><b>3</b><div><h2>{tr("هتطلع بإيه؟", "What you'll get")}</h2><small>{tr("من محاضرة واحدة بس:", "From a single lecture:")}</small></div></div>
        <ul className="ls-out">
          {OUTPUTS.map(([icon, a, e], i) => <li key={i} style={{ ["--i" as string]: i }}><span aria-hidden>{icon}</span>{tr(a, e)}</li>)}
        </ul>
      </section>

      {saved_ && <LectureSavedNote subject={saved_.subject} found={saved_.found} onClose={() => setSaved(null)} />}
      {item && <DoctorSaidStrip item={item} empty />}

      {item && props.onChange && <LectureReview key={item.result.id} item={item} onChange={props.onChange} />}

      <section id="ls-library" className="ls-lib">
        <h2>📚 {tr("مكتبة محاضراتك", "Your lecture library")}{subjectName ? <small> · {subjectName}</small> : null} <em>{library.length}</em></h2>
        {library.length ? (
          library.map((r, i) => <LectureView key={i} r={r} />)
        ) : (
          <div className="ls-empty">
            <span aria-hidden>🎧</span>
            <b>{tr("لسه مفيش محاضرات هنا", "No lectures here yet")}</b>
            <small>{tr("أول محاضرة ترفعها هتظهر هنا بملخصها واختبارها — ومحفوظة مع المادة على طول.", "Your first lecture will appear here with its summary and quiz — kept with the subject.")}</small>
          </div>
        )}
      </section>
    </main>
  );
}
