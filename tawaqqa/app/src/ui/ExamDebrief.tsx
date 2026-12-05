import { useState } from "react";
import type { SavedAnalysis } from "../lib/types";
import { FREE_TOPICS } from "../lib/paywall";
import { useT } from "./context";
import "./debrief.css";

const norm = (v: string) => v.toLowerCase().replace(/[ً-ٰٟـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").trim();

/**
 * «خرجت من الامتحان؟» — the student writes the questions they remember; Tawaqqa matches each to a
 * topic and says honestly whether it was in the prediction. Builds trust, and the next subject's
 * prediction learns which topics this examiner really asks.
 */
export function ExamDebrief({ item, paid, onChange }: { item: SavedAnalysis; paid: boolean; onChange: (updated: SavedAnalysis) => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const tr = (a: string, e: string) => (ar ? a : e);
  const [question, setQuestion] = useState("");
  const [match, setMatch] = useState<string | null>(null);
  const topics = paid ? item.result.topics : item.result.topics.slice(0, FREE_TOPICS);
  const records = item.extras?.recalledQuestions ?? [];
  const inMap = records.filter((r) => r.topicId && topics.find((t) => t.id === r.topicId && t.probability >= 0.5)).length;

  function guess() {
    const text = norm(question);
    // The topic whose name shares the most words with the question.
    const scored = topics.map((t) => ({ t, n: norm(t.name).split(/\s+/).filter((w) => w.length > 2 && text.includes(w)).length })).sort((a, b) => b.n - a.n);
    setMatch(scored[0]?.n ? scored[0].t.id : "");
  }
  function save() {
    if (!question.trim() || match === null) return;
    onChange({ ...item, extras: { ...item.extras, recalledQuestions: [...records, { id: crypto.randomUUID(), question: question.trim(), topicId: match || null }] } });
    setQuestion("");
    setMatch(null);
  }
  const verdict = (id: string | null) => {
    const t = topics.find((x) => x.id === id);
    if (!t) return { cls: "out", text: tr("⚪ مش في خريطة المادة", "⚪ Not on the course map") };
    const p = Math.round(t.probability * 100);
    return t.probability >= 0.5
      ? { cls: "hit", text: tr(`🎯 كان في توقّعك — «${t.name}» (${p}%)`, `🎯 Predicted — “${t.name}” (${p}%)`) }
      : { cls: "low", text: tr(`🟡 «${t.name}» — كان احتماله ${p}% بس`, `🟡 “${t.name}” — only ${p}%`) };
  };

  return (
    <details className="db card">
      <summary>
        <span aria-hidden>🧠</span>
        <span><b>{tr("خرجت من الامتحان؟ سجّل الأسئلة اللي افتكرتها", "Just sat the exam? Log the questions you remember")}</b><small>{records.length ? tr(`${records.length} سؤال · ${inMap} منهم كانوا في توقّعك`, `${records.length} logged · ${inMap} were predicted`) : tr("وشوف كام سؤال كان في توقّعك", "and see how many were predicted")}</small></span>
      </summary>
      <div className="db-body">
        <textarea className="input" dir="auto" rows={3} value={question} maxLength={3000} placeholder={tr("اكتب السؤال زي ما فاكره، مثلًا: «احسب شدة التيار في دائرة…»", "Write it as you remember it…")} onChange={(e) => { setQuestion(e.target.value); setMatch(null); }} />
        {match === null ? (
          <button className="btn primary" disabled={!question.trim()} onClick={guess}>🔎 {tr("طابقه مع خريطة المادة", "Match to the course map")}</button>
        ) : (
          <div className="db-confirm">
            <label className="field">{tr("الموضوع الأقرب (غيّره لو مش مظبوط):", "Closest topic (change it if wrong):")}
              <select className="input" value={match} onChange={(e) => setMatch(e.target.value)}>
                <option value="">{tr("مالوش موضوع في الخريطة", "No matching topic")}</option>
                {topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
            <span className={`db-v ${verdict(match || null).cls}`}>{verdict(match || null).text}</span>
            <button className="btn primary" onClick={save}>✓ {tr("سجّله", "Save it")}</button>
          </div>
        )}
        {records.length > 0 && (
          <ol className="db-list" aria-live="polite">
            {records.map((r) => {
              const v = verdict(r.topicId);
              return (
                <li key={r.id}>
                  <p dir="auto">{r.question}</p>
                  <span className={`db-v ${v.cls}`}>{v.text}</span>
                  <button className="db-x" aria-label={tr("احذف", "Remove")} onClick={() => onChange({ ...item, extras: { ...item.extras, recalledQuestions: records.filter((x) => x.id !== r.id) } })}>×</button>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </details>
  );
}
