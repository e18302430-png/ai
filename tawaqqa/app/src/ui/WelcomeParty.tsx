import { interpretStudyGoal } from "../lib/studyIntent";
import { useEffect, useReducer, useRef, useState } from "react";
import { contextIsReady, needsCourse, studyFlow, type StudyContext, type StudyGoal, type StudyFlow } from "../lib/studyFlow";
import type { StudyDraft } from "../screens/TutorStart";
import { useT } from "./context";

import { studyServices, studyGoals } from "../lib/studyServices";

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
  const [request, setRequest] = useState("");
  const [interpreted, setInterpreted] = useState(false);
  const suggestion = interpretStudyGoal(request, courses);
  const [context, setContext] = useState<StudyContext>(initialGoal === "understand" && seed ? seed : {});
  const chosen = state.step === "goal" ? undefined : { ...studyServices[state.goal], id: state.goal };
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
          <>
          <form className="guided-fields stack" onSubmit={(event) => {
            event.preventDefault(); setInterpreted(true);
            const goal = suggestion.goal;
            if (!goal || (goal === "whatsapp" && !whatsappAvailable)) return;
            setContext({ subject: suggestion.course?.title, courseId: suggestion.course?.id,
              lesson: goal === "understand" ? suggestion.lesson : undefined });
            dispatch({ type: "select", goal });
          }}>
            <label className="field">{tr("اكتب اللي محتاجه بطريقتك", "Describe what you need")}
              <input className="input" dir="auto" maxLength={500} value={request} placeholder={tr("عندي ميدترم بكرة ومش فاهم الباب التاني", "I have a midterm tomorrow and want to understand chapter two")}
                onChange={(event) => { setRequest(event.target.value); setInterpreted(false); }} />
            </label>
            <button type="submit" className="btn" disabled={!request.trim()}>{tr("اقترح مسار", "Suggest a workflow")}</button>
            {interpreted && <p role="status">{tr("اختار أقرب هدف من الاختيارات دي عشان نكمّل.", "Choose the closest goal below to continue.")}</p>}
          </form>
          <div className="first-study-options">
            {studyGoals.filter((id) => id !== "whatsapp" || whatsappAvailable).map((id) => (
              <button type="button" key={id} onClick={() => {
                setInterpreted(false);
                setContext(id === "understand" && seed ? seed : {});
                dispatch({ type: "select", goal: id });
              }}>
                <strong>{studyServices[id].title[i]}</strong><span>{studyServices[id].outcome[i]}</span>
              </button>
            ))}
          </div></>
        ) : chosen && state.step === "context" ? (
          <div className="stack guided-fields">
            <h2>{chosen.title[i]}</h2>
            <p>{chosen.prerequisite[i]}</p>
            {interpreted && <div className="stack">
              <small>{tr("طلبك", "Your request")}</small><blockquote dir="auto">{request}</blockquote>
              {suggestion.deadline && <span>{tr("الموعد المذكور", "Time mentioned")} · {suggestion.deadline}</span>}
            </div>}
            {needsCourse(chosen.id) ? courses.length ? (
              <label className="stack">{tr("المادة", "Course")}
                <select className="input" value={context.courseId ?? ""} onChange={(event) => setContext({ courseId: event.target.value })}>
                  <option value="">{tr("اختار مادة", "Select a course")}</option>
                  {courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
                </select>
              </label>
            ) : (
              <div className="stack"><p>{tr("حلّل مادة الأول عشان تقدر تستخدمها هنا.", "Analyse a course first to use it here.")}</p>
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
            {chosen.id === "understand" && state.context.subject && <p dir="auto">{state.context.subject} · {state.context.lesson}</p>}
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
