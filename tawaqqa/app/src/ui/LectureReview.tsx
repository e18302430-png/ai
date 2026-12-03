import { useState } from "react";
import type { Extras, LectureExcerpt, SavedAnalysis } from "../lib/types";
import { useT } from "./context";

type Lectures = NonNullable<Extras["lectures"]>;
const timestamp = (seconds: number) => Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0");
const normalize = (value: string) => value.normalize("NFKC").toLowerCase().replace(/[َ-ْـ]/gu, "").replace(/[أإآ]/gu, "ا").trim();
function Evidence({ source }: { source: LectureExcerpt }) {
  const { lang } = useT();
  const labels = lang === "ar" ? { lecturer: "حدّدت إنه المحاضر", student: "حدّدت إنه طالب", unknown: "المتحدث غير محدد" }
    : { lecturer: "You identified the lecturer", student: "You identified a student", unknown: "Unidentified speaker" };
  return <blockquote><p dir="auto">{source.text}</p><small>{source.title} · <bdi>{timestamp(source.at)}</bdi> · {labels[source.speaker]}</small></blockquote>;
}

function PickExcerpt({ lectures, topic, choose }: { lectures: Lectures; topic: string; choose: (v: LectureExcerpt) => void }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => lang === "ar" ? ar : en;
  const [id, setId] = useState("");
  const [index, setIndex] = useState("");
  const [speaker, setSpeaker] = useState<LectureExcerpt["speaker"]>("unknown");
  const [all, setAll] = useState(false);
  const lecture = lectures.find(l => l.id === id);
  const passages = (lecture?.transcript?.segments ?? []).map((segment, i) => ({ segment, i }))
    .filter(({ segment }) => all || normalize(segment.text).includes(normalize(topic)));
  const selected = passages.find(p => String(p.i) === index)?.segment;
  return <div className="stack">
    <label>{tr("التسجيل", "Recording")}<select className="input" value={id} onChange={e => { setId(e.target.value); setIndex(""); setSpeaker("unknown"); setAll(false); }}>
      <option value="">{tr("اختار تسجيل", "Choose recording")}</option>{lectures.map(l => <option key={l.id} value={l.id}>{l.notes.title} · {new Date(l.created_at).toLocaleDateString(lang)}</option>)}
    </select></label>
    {lecture && <>
      <label><input type="checkbox" checked={all} onChange={e => { setAll(e.target.checked); setIndex(""); }} /> {tr("اعرض كل المقاطع لو الصياغة مختلفة", "Show all passages to find alternate wording")}</label>
      <label>{tr("المقتطف من النص المفرّغ", "Transcript excerpt")}<select className="input" value={index} onChange={e => { setIndex(e.target.value); setSpeaker("unknown"); }}>
        <option value="">{tr("اختار مقتطف", "Choose excerpt")}</option>{passages.map(({ segment, i }) => <option key={i} value={i}>{timestamp(segment.start)} · {segment.text.slice(0,100)}</option>)}
      </select></label>
      {selected && <><p dir="auto">{selected.text}</p><label>{tr("بعد مراجعة التسجيل، مين المتحدث؟", "After checking the recording, who is speaking?")}
        <select className="input" value={speaker} onChange={e => setSpeaker(e.target.value as typeof speaker)}>
          <option value="unknown">{tr("غير محدد", "Unidentified")}</option><option value="lecturer">{tr("المحاضر", "Lecturer")}</option><option value="student">{tr("طالب", "Student")}</option>
        </select></label>
        <button className="btn" onClick={() => choose({ lectureId: id, title: lecture.notes.title, at: selected.start, text: selected.text, speaker })}>{tr("استخدم المقتطف", "Use excerpt")}</button></>}
    </>}
  </div>;
}

export function LectureReview({ item, onChange }: { item: SavedAnalysis; onChange: (v: SavedAnalysis) => void }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => lang === "ar" ? ar : en;
  const lectures = (item.extras?.lectures ?? []).filter(l => l.transcript?.segments.length);
  const meetings = item.extras?.meetingQuestions ?? [], comparisons = item.extras?.lectureComparisons ?? [];
  const [mode, setMode] = useState<"question" | "compare">("question");
  const [topic, setTopic] = useState("");
  const [first, setFirst] = useState<LectureExcerpt>();
  const [second, setSecond] = useState<LectureExcerpt>();
  const [note, setNote] = useState("");
  const [when, setWhen] = useState("");
  function reset() { setFirst(undefined); setSecond(undefined); setNote(""); setWhen(""); }
  function update(extras: Partial<Extras>) { onChange({ ...item, extras: { ...item.extras, ...extras } }); }
  if (!lectures.length && !meetings.length && !comparisons.length) return null;
  return <details className="card stack"><summary>{tr("راجع كلام المحاضرة وحضّر للقاء الجاي", "Review lecture evidence and prepare for class")}</summary>
    {lectures.length > 0 && <>
      <label>{tr("عايز تعمل إيه؟", "What would you like to do?")}<select className="input" value={mode} onChange={e => { setMode(e.target.value as typeof mode); reset(); }}>
        <option value="question">{tr("حضّر سؤال للمحاضرة الجاية", "Prepare a question for the next class")}</option>
        {lectures.length >= 2 && <option value="compare">{tr("قارن شرح من تسجيلين", "Compare explanations from two recordings")}</option>}
      </select></label>
      <label>{tr("الفكرة اللي عايز تراجعها", "Concept to review")}<input className="input" value={topic} maxLength={160} onChange={e => { setTopic(e.target.value); reset(); }} /></label>
      {topic.trim() && !first && <PickExcerpt lectures={lectures} topic={topic} choose={s => {
        setFirst(s);
        if (mode === "question") setNote(tr(`ممكن توضّح «${topic.trim()}» بمثال يشرح عبارة «${s.text.slice(0,120)}»؟`, `Could you explain “${topic.trim()}” using an example of “${s.text.slice(0,120)}”?`));
      }} />}
      {first && <><Evidence source={first} /><button className="link-btn" onClick={reset}>{tr("غيّر المقتطف", "Change excerpt")}</button></>}
      {mode === "compare" && first && !second && <PickExcerpt lectures={lectures.filter(l => l.id !== first.lectureId)} topic={topic} choose={setSecond} />}
      {mode === "compare" && second && <><Evidence source={second} /><button className="link-btn" onClick={() => { setSecond(undefined); setNote(""); }}>{tr("غيّر المقتطف التاني", "Change second excerpt")}</button></>}
      {first && (mode === "question" || second) && <>
        <label>{mode === "question" ? tr("راجع سؤالك وعدّل صياغته", "Review and edit your question") : tr("فين الاتفاق أو الاختلاف في التعريف أو المثال؟", "Where do the definitions or examples agree or differ?")}
          <textarea className="input" value={note} maxLength={2000} onChange={e => setNote(e.target.value)} /></label>
        {mode === "question" && <label>{tr("ميعاد المحاضرة الجاية بتوقيت جهازك", "Next class in your local time")}<input className="input" type="datetime-local" value={when} onChange={e => setWhen(e.target.value)} /></label>}
        <button className="btn primary" disabled={!note.trim() || (mode === "question" && !(Date.parse(when) > Date.now()))} onClick={() => {
          const id = crypto.randomUUID();
          if (mode === "compare" && second) update({ lectureComparisons: [{ id, topic: topic.trim(), first, second, conclusion: note.trim() }, ...comparisons] });
          else if (mode === "question" && Date.parse(when) > Date.now()) update({ meetingQuestions: [...meetings, { id, when: new Date(when).toISOString(), question: note.trim(), source: first }].sort((a,b) => a.when.localeCompare(b.when)) });
          reset(); setTopic("");
        }}>{mode === "question" ? tr("احفظ السؤال في الموعد ده", "Save question for this class") : tr("احفظ المقارنة ومصدريها", "Save comparison with both sources")}</button>
      </>}
    </>}
    {meetings.map(q => <details key={q.id}><summary>{new Date(q.when).toLocaleString(lang)} · {q.question}</summary><Evidence source={q.source} />
      <button className="btn" onClick={() => update({ meetingQuestions: meetings.filter(m => m.id !== q.id) })}>{tr("احذف السؤال", "Remove question")}</button></details>)}
    {comparisons.map(c => <details key={c.id}><summary>{c.topic}</summary><p dir="auto">{c.conclusion}</p><Evidence source={c.first} /><Evidence source={c.second} />
      <button className="btn" onClick={() => update({ lectureComparisons: comparisons.filter(v => v.id !== c.id) })}>{tr("احذف المقارنة", "Remove comparison")}</button></details>)}
  </details>;
}
