import { useEffect, useRef, useState } from "react";
import { GeneratedNote } from "./GeneratedNote";
import type { LearnQuiz } from "../lib/api";
import { useT } from "./context";

export type Confidence = "certain" | "unsure";

export function QuizFocus({ quiz, picked, saving, error, onSave, onLeave }: {
  quiz: LearnQuiz;
  picked: Record<number, number>;
  saving: boolean;
  error: string | null;
  onSave: (index: number, answer: number, confidence?: Confidence) => Promise<void>;
  onLeave: () => void;
}) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => lang === "ar" ? ar : en;
  const index = quiz.questions.findIndex((_, position) => picked[position] === undefined);
  const question = quiz.questions[index];
  const [draft, setDraft] = useState<{ index: number; answer: number; confidence?: Confidence }>();
  const [elapsed, setElapsed] = useState(0);
  const start = useRef(Date.now());
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - start.current) / 60000)), 10000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => { title.current?.focus(); }, [index]);
  const selected = draft?.index === index ? draft : undefined;
  return (
    <main className="screen stack-lg quiz-focus">
      <header className="row-between wrap">
        <b>{tr("اختبار الفهم", "Knowledge check")}</b>
        <button className="btn" disabled={saving} onClick={onLeave}>{tr("اخرج وكمّل بعدين", "Leave and resume later")}</button>
      </header>
      <GeneratedNote />
      <label className="stack">{tr(`المحفوظ ${Object.keys(picked).length} من ${quiz.questions.length} · وقت الجلسة ${elapsed} د`, `${Object.keys(picked).length}/${quiz.questions.length} saved · ${elapsed} min this session`)}
        <progress value={Object.keys(picked).length} max={quiz.questions.length} />
      </label>
      {question && <section className="card stack">
        <h2 ref={title} tabIndex={-1} dir="auto">{index + 1}. {question.stem}</h2>
        <div className="stack" role="group" aria-label={tr("اختار إجابتك", "Choose your answer")}>
          {question.options.map((option, answer) => <button key={answer} className={selected?.answer === answer ? "opt selected" : "opt"}
            aria-pressed={selected?.answer === answer} disabled={saving} onClick={() => setDraft({ index, answer })}><span dir="auto">{option}</span></button>)}
        </div>
        {selected && <div className="stack">
          <label className="field">{tr("إنت واثق قد إيه؟ (اختياري)", "How confident are you? (optional)")}
            <select className="input" disabled={saving} value={selected.confidence ?? ""} onChange={(event) => setDraft({ ...selected, confidence: event.target.value as Confidence || undefined })}>
              <option value="">{tr("تخطّى", "Skip")}</option><option value="certain">{tr("واثق", "Confident")}</option><option value="unsure">{tr("متردد", "Unsure")}</option>
            </select>
          </label>
          <button className="btn primary" disabled={saving} onClick={() => void onSave(index, selected.answer, selected.confidence)}>
            {saving ? tr("بنحفظ إجابتك…", "Saving…") : tr("ثبّت إجابتي", "Confirm my answer")}
          </button>
        </div>}
      </section>}
      {error && <p className="error" role="alert">{error}</p>}
    </main>
  );
}
