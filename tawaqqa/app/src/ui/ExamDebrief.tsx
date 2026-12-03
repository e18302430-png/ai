import { useState } from "react";
import type { SavedAnalysis } from "../lib/types";
import { FREE_TOPICS } from "../lib/paywall";
import { useT } from "./context";

export function ExamDebrief({ item, paid, onChange }: {
  item: SavedAnalysis; paid: boolean; onChange: (updated: SavedAnalysis) => void;
}) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => lang === "ar" ? ar : en;
  const [question, setQuestion] = useState("");
  const [match, setMatch] = useState<string | null>(null);
  const topics = paid ? item.result.topics : item.result.topics.slice(0, FREE_TOPICS);
  const records = item.extras?.recalledQuestions ?? [];
  function save() {
    if (!question.trim() || match === null) return;
    const entry = { id: crypto.randomUUID(), question: question.trim(), topicId: match || null };
    onChange({ ...item, extras: { ...item.extras, recalledQuestions: [...records, entry] } });
    setQuestion("");
    setMatch(null);
  }
  function normalize(value: string) {
    return value.toLowerCase().replace(/[\u064b-\u065f\u0670ـ]/g, "").replace(/[أإآ]/g, "ا").trim();
  }
  return <details className="card stack">
    <summary>{tr("بعد الامتحان · راجع الأسئلة اللي فاكرها", "After the exam · review the questions you remember")}</summary>
    <label className="field">{tr("اكتب سؤال واحد من ذاكرتك", "Write one question from memory")}
      <textarea className="input" value={question} maxLength={3000} onChange={e => {
        setQuestion(e.target.value);
        setMatch(null);
      }} />
    </label>
    {match === null ? <button className="btn" disabled={!question.trim()} onClick={() => {
      const text = normalize(question);
      const candidates = topics.filter(topic => normalize(topic.name) && text.includes(normalize(topic.name)));
      setMatch(candidates.length === 1 ? candidates[0].id : "");
    }}>{tr("طابقه مع خريطة المادة", "Match to the course map")}</button> : <>
      <label className="field">{tr("أكّد الموضوع الأقرب للسؤال", "Confirm the closest topic")}
        <select className="input" value={match} onChange={e => setMatch(e.target.value)}>
          <option value="">{tr("مالوش موضوع مطابق في الخريطة المعروضة", "No match on the visible map")}</option>
          {topics.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </label>
      <button className="btn primary" onClick={save}>{tr("احفظ في تقرير الامتحان", "Save to the exam report")}</button>
    </>}
    {records.length > 0 && <section aria-live="polite"><h3>{tr("تقرير الأسئلة اللي افتكرتها", "Your recalled-question report")}</h3>
      <ol>{records.map(record => {
        const topic = topics.find(t => t.id === record.topicId);
        return <li key={record.id}><b dir="auto">{record.question}</b>
          <p>{topic ? topic.name : tr("خارج الخريطة المعروضة", "Outside the visible map")}</p>
          {topic && <p>{topic.times_asked > 0
            ? tr(`اتسأل قبل كده في العينات · عدد مرات ظهوره ${topic.times_asked}`, `Covered in the samples · ${topic.times_asked} occurrences`)
            : topic.exams_seen > 0 ? tr("الموضوع ما ظهرش في العينات السابقة", "Absent from previous samples")
            : tr("مفيش عينة امتحان سابقة للمقارنة", "No previous exam sample for comparison")}</p>}
          <button className="btn" onClick={() => onChange({ ...item, extras: { ...item.extras, recalledQuestions: records.filter(r => r.id !== record.id) } })}>{tr("احذف السؤال من التقرير", "Remove question from report")}</button>
        </li>;
      })}</ol>
    </section>}
  </details>;
}
