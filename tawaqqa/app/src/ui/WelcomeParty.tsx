import { useEffect, useReducer, useRef, useState } from "react";
import { contextIsReady, needsCourse, studyFlow, type StudyContext, type StudyGoal, type StudyFlow } from "../lib/studyFlow";
import type { StudyDraft } from "../screens/TutorStart";
import { useT } from "./context";

type Copy = readonly [ar: string, en: string];
const goals: { id: StudyGoal; title: Copy; outcome: Copy; prerequisite: Copy; launch: Copy }[] = [
  { id: "materials", title: ["أحلّل مادتي", "Analyse a course"], outcome: ["خريطة موضوعات وأدلة من ملفاتك", "A topic map grounded in your files"], prerequisite: ["جهّز محاضرة، ملزمة، أو امتحان سابق تقدر ترفعه.", "Have a lecture, handout, or past exam ready to upload."], launch: ["افتح رفع المواد", "Open course upload"] },
  { id: "book", title: ["أذاكر من كتاب PDF", "Study a PDF textbook"], outcome: ["خريطة فصول وتحليل قابل للاستكمال", "A resumable analysis and chapter map"], prerequisite: ["حدّد ملف PDF من جهازك. حد الكتاب الواحد ٥٠ ميجابايت.", "Locate the PDF on your device. The whole-book limit is 50 MB."], launch: ["افتح رفع الكتاب", "Open book upload"] },
  { id: "understand", title: ["أفهم درس", "Understand a lesson"], outcome: ["شرح ثم اختبار على نفس الموضوع", "An explanation and a quiz on the same topic"], prerequisite: ["حدّد المادة والفكرة اللي محتاجة شرح.", "Name the subject and the idea you want explained."], launch: ["افتح المساعد", "Open the tutor"] },
  { id: "lecture", title: ["أحوّل محاضرة لمذاكرة", "Study from a lecture"], outcome: ["ملخص ومراجعة من التسجيل أو الصور", "Study notes from a recording or images"], prerequisite: ["جهّز ملف المحاضرة أو تسجيل مأذون باستخدامه.", "Have your lecture file or an authorised recording available."], launch: ["افتح استوديو المحاضرة", "Open the lecture studio"] },
  { id: "exam", title: ["أختبر نفسي", "Test my understanding"], outcome: ["امتحان وتصحيح من المادة المحلّلة", "An exam and feedback from your analysed course"], prerequisite: ["اختار مادة من التحليلات المحفوظة.", "Choose one of your saved analyses."], launch: ["افتح الامتحان", "Open the exam"] },
  { id: "cards", title: ["أراجع بالبطاقات", "Review with flashcards"], outcome: ["بطاقات مرتبطة بموضوعاتك", "Flashcards linked to your topics"], prerequisite: ["اختار مادة من التحليلات المحفوظة.", "Choose one of your saved analyses."], launch: ["افتح البطاقات", "Open flashcards"] },
  { id: "plan", title: ["أرتّب وقتي", "Organise my study time"], outcome: ["جدول لمواعيد الامتحانات والمحاضرات", "A schedule for exams and lectures"], prerequisite: ["جهّز موعد أقرب امتحان أو محاضرة عشان تضيفه للجدول.", "Have your next exam or lecture date ready to add."], launch: ["افتح الجدول", "Open the schedule"] },
  { id: "whatsapp", title: ["أذاكر من واتساب", "Study on WhatsApp"], outcome: ["المساعد من رقمك بعد الربط", "Use the tutor from your linked number"], prerequisite: ["خلي الموبايل اللي عليه حساب واتساب معاك. من صفحة الربط هتطلع كود وتبعته من نفس الرقم.", "Have your WhatsApp phone available. Get a linking code and send it from that number."], launch: ["افتح صفحة الربط", "Open WhatsApp linking"] },
];

export function WelcomeParty({ name, onChoice, whatsappAvailable, courses, seed, initialGoal }: {
  name: string;
  onChoice: (goal: StudyGoal, context: StudyContext) => void;
  whatsappAvailable: boolean;
  courses: { id: string; title: string }[];
  seed?: StudyDraft;
  initialGoal?: StudyGoal;
}) {
  const { lang } = useT();
  const i = lang === "ar" ? 0 : 1;
  const tr = (ar: string, en: string) => i === 0 ? ar : en;
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [state, dispatch] = useReducer(studyFlow, initialGoal, (goal): StudyFlow => goal ? studyFlow({ step: "goal" }, { type: "select", goal }) : { step: "goal" });
  const [context, setContext] = useState<StudyContext>(initialGoal === "understand" && seed ? seed : {});
  const chosen = state.step === "goal" ? undefined : goals.find((entry) => entry.id === state.goal);
  const courseIds = courses.map((course) => course.id);
  const step = state.step === "goal" ? 0 : state.step === "context" ? 1 : 2;

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  useEffect(() => { heading.current?.focus(); }, [step]);

  return (
    <dialog ref={dialog} className="first-study guided-study" aria-labelledby="first-study-title" onCancel={(event) => event.preventDefault()}>
      <div className="guided-study-rail">
        <ol aria-label={tr("مراحل البداية", "Getting started steps")}>
          {[tr("حدّد الهدف", "Choose a goal"), tr("جهّز المطلوب", "Prepare"), tr("راجع وابدأ", "Review and launch")].map((label, n) =>
            <li key={label} aria-current={step === n ? "step" : undefined} data-stage={n < step ? "done" : n === step ? "current" : "waiting"}><span aria-hidden>{n < step ? "✓" : n + 1}</span>{label}</li>)}
        </ol>
      </div>
      <div className="first-study-inner guided-study-panel" key={state.step}>
        <h1 id="first-study-title" ref={heading} tabIndex={-1}>{state.step === "goal"
          ? name.trim() ? tr(`إيه هدفك يا ${name.trim().split(/\s+/)[0]}؟`, `What’s your goal, ${name.trim().split(/\s+/)[0]}?`) : tr("عايز تعمل إيه النهارده؟", "What do you want to do today?")
          : state.step === "context" ? tr("جهّز خطوتك الجاية", "Prepare your next step") : tr("راجع البداية", "Review your start")}</h1>
        {state.step === "goal" ? (
          <div className="first-study-options">
            {goals.filter((entry) => entry.id !== "whatsapp" || whatsappAvailable).map((entry) => (
              <button type="button" key={entry.id} onClick={() => {
                setContext(entry.id === "understand" && seed ? seed : {});
                dispatch({ type: "select", goal: entry.id });
              }}>
                <strong>{entry.title[i]}</strong><span>{entry.outcome[i]}</span>
              </button>
            ))}
          </div>
        ) : chosen && state.step === "context" ? (
          <div className="stack guided-fields">
            <h2>{chosen.title[i]}</h2>
            <p>{chosen.prerequisite[i]}</p>
            {needsCourse(chosen.id) ? courses.length ? (
              <label className="stack">{tr("المادة", "Course")}
                <select className="input" value={context.courseId ?? ""} onChange={(event) => setContext({ courseId: event.target.value })}>
                  <option value="">{tr("اختار مادة", "Select a course")}</option>
                  {courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
                </select>
              </label>
            ) : (
              <div className="stack"><p>{tr("مسار الامتحان والبطاقات يبدأ بعد تحليل مادة.", "Exams and flashcards require a course analysis.")}</p>
                <button type="button" className="btn" onClick={() => dispatch({ type: "back" })}>{tr("ارجع واختار «أحلّل مادتي»", "Go back and choose Analyse a course")}</button>
              </div>
            ) : chosen.id === "understand" ? (
              <>
                <label className="stack">{tr("المادة", "Subject")}<input className="input" dir="auto" maxLength={160} value={context.subject ?? ""} onChange={(event) => setContext({ ...context, subject: event.target.value })} /></label>
                <label className="stack">{tr("الدرس أو المفهوم", "Lesson or concept")}<input className="input" dir="auto" maxLength={200} value={context.lesson ?? ""} onChange={(event) => setContext({ ...context, lesson: event.target.value })} /></label>
              </>
            ) : (
              <label className="guided-ready"><input type="checkbox" checked={context.ready === true} onChange={(event) => setContext({ ready: event.target.checked })} />{tr("جاهز أفتح الأداة", "I’m ready to open the tool")}</label>
            )}
            <div className="guided-actions">
              <button type="button" className="btn" onClick={() => dispatch({ type: "back" })}>{tr("رجوع", "Back")}</button>
              <button type="button" className="btn primary" disabled={!contextIsReady(state.goal, context, courseIds)} onClick={() => dispatch({ type: "confirm", context, courseIds })}>{tr("راجع الخطوة", "Review")}</button>
            </div>
          </div>
        ) : chosen && state.step === "review" ? (
          <div className="stack guided-fields">
            <h2>{chosen.title[i]}</h2>
            {state.context.subject && <p dir="auto">{state.context.subject} · {state.context.lesson}</p>}
            {state.context.courseId && <p dir="auto">{courses.find((course) => course.id === state.context.courseId)?.title}</p>}
            <p>{chosen.outcome[i]}</p>
            <div className="guided-actions">
              <button type="button" className="btn" onClick={() => dispatch({ type: "back" })}>{tr("عدّل", "Edit")}</button>
              <button type="button" className="btn primary" disabled={!contextIsReady(state.goal, state.context, courseIds)} onClick={() => onChoice(state.goal, state.context)}>{chosen.launch[i]}</button>
            </div>
          </div>
        ) : null}
      </div>
    </dialog>
  );
}
