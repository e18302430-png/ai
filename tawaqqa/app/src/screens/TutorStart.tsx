import { useId, useState } from "react";
import { useT } from "../ui/context";
import { IconLogo } from "../ui/icons";

export type StudyDraft = { subject: string; lesson: string };
const draftKey = "tawaqqa.studyDraft";

export function saveStudyDraft(draft: StudyDraft) {
  try {
    sessionStorage.setItem(draftKey, JSON.stringify(draft));
  } catch {
    // The in-memory draft still works while the app stays open.
  }
}

export function takeStudyDraft(): StudyDraft | null {
  try {
    const raw = sessionStorage.getItem(draftKey);
    if (!raw) return null;
    sessionStorage.removeItem(draftKey);
    const draft = JSON.parse(raw);
    if (typeof draft?.subject !== "string" || typeof draft?.lesson !== "string") return null;
    const subject = draft.subject.trim().slice(0, 160);
    const lesson = draft.lesson.trim().slice(0, 200);
    return subject && lesson ? { subject, lesson } : null;
  } catch {
    return null;
  }
}

export function TutorStart({ onStart, signIn, suggestions = [] }: { onStart: (draft: StudyDraft) => void; signIn?: boolean; suggestions?: string[] }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const id = useId();
  const [subject, setSubject] = useState("");
  const [lesson, setLesson] = useState("");

  return (
    <form className="card stack tutor-start" aria-labelledby={id + "-title"} onSubmit={(event) => {
      event.preventDefault();
      if (subject.trim() && lesson.trim()) onStart({ subject: subject.trim(), lesson: lesson.trim() });
    }}>
      <header className="row">
        <span className="logo" aria-hidden><IconLogo /></span>
        <h2 id={id + "-title"}>{ar ? "مساعد توقّع الذكي" : "Tawaqqa AI Tutor"}</h2>
      </header>
      <label className="stack" htmlFor={id + "-subject"}>
        {ar ? "المادة" : "Subject"}
        <input className="input" id={id + "-subject"} required maxLength={160} dir="auto" value={subject} onChange={(event) => setSubject(event.target.value)} placeholder={ar ? "اكتب أي مادة من تخصصك" : "Type a subject from your field"} />
      </label>
      {suggestions.length > 0 && <div className="chips" role="group" aria-label={ar ? "مواد مقترحة" : "Suggested subjects"}>
        {suggestions.map((name) => (
          <button type="button" key={name} className="pill subj-pick" aria-pressed={subject === name} onClick={() => setSubject(name)}>{name}</button>
        ))}
      </div>}
      <label className="stack" htmlFor={id + "-lesson"}>
        {ar ? "إيه الدرس اللي عايز تفهمه؟" : "What lesson do you want to understand?"}
        <input className="input" id={id + "-lesson"} required maxLength={200} dir="auto" value={lesson} onChange={(event) => setLesson(event.target.value)} placeholder={ar ? "اسم الدرس أو المفهوم" : "Lesson or concept"} />
      </label>
      <button className="btn primary" disabled={!subject.trim() || !lesson.trim()}>
        {ar ? signIn ? "سجّل وابدأ الدرس" : "ابدأ الدرس" : signIn ? "Sign in to start" : "Start lesson"}
      </button>
    </form>
  );
}
