import { useState } from "react";
import type { BrainQ } from "../lib/api";
import "./brain-quiz.css";

/**
 * «🎯 اختبر نفسك» under a lesson from the brain: the topic's checked questions, one at a time, instant
 * feedback and the reason, a running score. Everything is in the app: zero AI, no quota.
 */
export function BrainQuiz({ questions, lang }: { questions: BrainQ[]; lang: string }) {
  const ar = lang !== "en";
  const tr = (a: string, e: string) => (ar ? a : e);
  const qs = questions.filter((q) => q.options?.length >= 2 && q.correct_option >= 0 && q.correct_option < q.options.length);
  const [i, setI] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [open, setOpen] = useState(false);
  if (!qs.length) return null;
  if (!open) return <button type="button" className="bq-start" onClick={() => setOpen(true)}>🎯 {tr(`اختبر نفسك (${qs.length} أسئلة) · من غير ما يتخصم`, `Test yourself (${qs.length}) · free`)}</button>;
  const done = i >= qs.length;
  if (done) {
    return (
      <div className="bq bq-end" dir={ar ? "rtl" : "ltr"}>
        <b>{score === qs.length ? "🏆" : score >= qs.length / 2 ? "💪" : "📌"} {tr(`${score} من ${qs.length}`, `${score} / ${qs.length}`)}</b>
        <span>{score === qs.length ? tr("كله صح! الموضوع ده في جيبك.", "All correct!") : tr("اللي غلطت فيه ارجعله على السبورة فوق، وجرّب تاني.", "Review the board above and try again.")}</span>
        <button type="button" onClick={() => { setI(0); setPick(null); setScore(0); }}>↺ {tr("من الأول", "Again")}</button>
      </div>
    );
  }
  const q = qs[i];
  const answered = pick !== null;
  return (
    <div className="bq" dir={ar ? "rtl" : "ltr"}>
      <div className="bq-head"><span>🎯 {tr(`سؤال ${i + 1} من ${qs.length}`, `Q${i + 1} of ${qs.length}`)}</span><span>✓ {score}</span></div>
      <p className="bq-stem" dir="auto">{q.stem}</p>
      <div className="bq-opts">
        {q.options.map((o, k) => {
          const cls = !answered ? "" : k === q.correct_option ? " ok" : k === pick ? " no" : " dim";
          return (
            <button type="button" key={k} className={`bq-opt${cls}`} disabled={answered} dir="auto"
              onClick={() => { setPick(k); if (k === q.correct_option) setScore((x) => x + 1); }}>
              {o}
            </button>
          );
        })}
      </div>
      {answered && (
        <div className={`bq-why ${pick === q.correct_option ? "ok" : "no"}`} dir="auto">
          {pick === q.correct_option ? "✅ " : "❌ "}{q.why}
          <button type="button" onClick={() => { setI((x) => x + 1); setPick(null); }}>{i + 1 < qs.length ? tr("اللي بعده ←", "Next →") : tr("النتيجة", "Result")}</button>
        </div>
      )}
    </div>
  );
}
