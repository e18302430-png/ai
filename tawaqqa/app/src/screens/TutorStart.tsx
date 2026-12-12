import { useId, useState } from "react";
import { useT } from "../ui/context";
import { IconLogo } from "../ui/icons";

/** `text`: the explanation already shown before sign-up (kept so it opens at once, without a second AI call). */
export type StudyDraft = { subject: string; lesson: string; text?: string };
const draftKey = "tawaqqa.studyDraft";

// localStorage (not just this tab): a lesson tried before sign-up must survive the email-code round trip
// and the jump out of Instagram/TikTok. Expires after 6 hours.
const DRAFT_TTL = 6 * 3_600_000;

/** True when this page was opened from Instagram/TikTok carrying a tried lesson: the sign-in opens by itself. */
export let arrivedWithStudy = false;
// Came out of Instagram/TikTok with a lesson in the link («?study=subject|lesson»): keep it for after sign-in.
try {
  const q = new URLSearchParams(location.search);
  const raw = q.get("study");
  if (raw && raw.includes("|")) {
    const [subject, lesson] = raw.split("|");
    if (subject && lesson) { localStorage.setItem(draftKey, JSON.stringify({ subject, lesson, at: Date.now() })); arrivedWithStudy = true; }
    q.delete("study");
    history.replaceState(history.state, "", location.pathname + (q.toString() ? `?${q}` : "") + location.hash);
  }
} catch { /* private mode */ }

export function saveStudyDraft(draft: StudyDraft) {
  try {
    localStorage.setItem(draftKey, JSON.stringify({ ...draft, at: Date.now() }));
  } catch {
    // The in-memory draft still works while the app stays open.
  }
}

/** The pending draft without consuming it (to carry it in a link). */
export function peekStudyDraft(): StudyDraft | null {
  return read(false);
}

export function takeStudyDraft(): StudyDraft | null {
  return read(true);
}

function read(consume: boolean): StudyDraft | null {
  try {
    const raw = localStorage.getItem(draftKey) ?? sessionStorage.getItem(draftKey);
    if (!raw) return null;
    if (consume) { localStorage.removeItem(draftKey); sessionStorage.removeItem(draftKey); }
    const draft = JSON.parse(raw);
    if (typeof draft?.subject !== "string" || typeof draft?.lesson !== "string") return null;
    if (typeof draft.at === "number" && Date.now() - draft.at > DRAFT_TTL) return null;
    const subject = draft.subject.trim().slice(0, 160);
    const lesson = draft.lesson.trim().slice(0, 200);
    const text = typeof draft.text === "string" && draft.text.length <= 12_000 ? draft.text : undefined;
    return subject && lesson ? { subject, lesson, ...(text ? { text } : {}) } : null;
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
