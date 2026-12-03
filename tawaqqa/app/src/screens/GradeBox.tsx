import { useRef, useState } from "react";
import { prepareDocument, gradeAnswer, ApiError } from "../lib/api";
import type { GradeResult, Mode } from "../lib/types";
import { useT } from "../ui/context";

/**
 * «صحّحلي» — write your answer on paper (like the real exam), photograph it, and get graded
 * like an Egyptian examiner: marks, what's missing, mistakes and the full-mark answer.
 */
export function GradeBox(props: { question: string; modelAnswer?: string; marks?: number; editable?: boolean; mode?: Mode; onUpgrade?: () => void; onGraded?: (q: string, r: GradeResult) => void }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const [question, setQuestion] = useState(props.question);
  const [marks, setMarks] = useState(props.marks ?? 5);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<GradeResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const [practice, setPractice] = useState<number | null>(null);
  const [preparing, setPreparing] = useState(false);
  const cam = useRef<HTMLInputElement>(null);
  const pick = useRef<HTMLInputElement>(null);

  const add = async (list: FileList | null) => {
    if (!list?.length || preparing || busy) return;
    setPreparing(true); setReviewed(false); setErr(null);
    try {
      const incoming = Array.from(list).slice(0, 4 - files.length);
      const ready = await Promise.all(incoming.map((file) => prepareDocument(file, 2000, 0.85)));
      setFiles((existing) => [...existing, ...ready].slice(0, 4));
    } catch {
      setErr(tr("الصورة دي ما اتقرتش. جرّب نسخة JPEG واضحة.", "This image could not be read. Try a clear JPEG."));
    } finally { setPreparing(false); }
  };

  async function run() {
    if (!reviewed || busy || preparing || !files.length || question.trim().length < 3) return;
    setPractice(null);
    setBusy(true);
    setErr(null);
    try {
      const r = await gradeAnswer(files, question, props.modelAnswer ?? "", marks, props.mode ?? lang);
      setRes(r);
      setFiles([]);
      props.onGraded?.(question, r);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "";
      setErr(code === "quota_exceeded" ? tr("خلصت مرات التصحيح المجانية. المشتركين بيصححوا 150 إجابة في الترم.", "Free gradings used up. Subscribers get 150 per term.") : code === "exam_blackout" ? tr("التصحيح واقف وقت الامتحانات الرسمية.", "Paused during official exams.") : tr("مقدرناش نقرأ الإجابة — صوّر في نور كويس وخط واضح.", "Couldn't read the answer — try a clearer photo."));
    } finally {
      setBusy(false);
    }
  }

  const verdict = res ? { excellent: tr("ممتاز 🌟", "Excellent 🌟"), good: tr("كويس جدًا 👍", "Good 👍"), partial: tr("نص الطريق 💪", "Partial 💪"), weak: tr("محتاج شغل 🙂", "Needs work 🙂") }[res.verdict] : "";

  return (
    <div className="grade-box stack">
      {props.editable && (
        <>
          <textarea className="input" value={question} onChange={(e) => { setReviewed(false); setQuestion(e.target.value); }} placeholder={tr("اكتب السؤال زي ما هو في الامتحان", "Type the exam question")} maxLength={2000} />
          <label className="calc-row"><span>{tr("درجة السؤال", "Marks")}</span><input className="input" type="number" min={1} max={100} value={marks} onChange={(e) => { setReviewed(false); setMarks(Math.max(1, Math.min(100, Number(e.target.value) || 1))); }} /></label>
        </>
      )}
      {!res && (
        <>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn" style={{ flex: 1 }} disabled={busy || preparing} onClick={() => cam.current?.click()}>📸 {tr("صوّر إجابتك", "Photograph your answer")}</button>
            <button className="btn" style={{ flex: 1 }} disabled={busy || preparing} onClick={() => pick.current?.click()}>{tr("من الصور", "From gallery")}</button>
          </div>
          <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
          <input ref={pick} type="file" accept="image/*" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
          {files.length > 0 && <span className="small">{tr(`${files.length} صورة`, `${files.length} photo(s)`)}</span>}
          {files.length > 0 && <div className="card stack">
            <b>{question} · {marks} {tr("درجات", "marks")}</b>
            {files.map((file, i) => <div key={i} className="row-between"><span dir="auto">{file.name}</span>
              <button className="btn" disabled={busy || preparing} onClick={() => { setFiles((existing) => existing.filter((_, index) => index !== i)); setReviewed(false); }}>{tr("شيل", "Remove")}</button></div>)}
            <label><input type="checkbox" checked={reviewed} disabled={busy || preparing} onChange={(e) => setReviewed(e.target.checked)} /> {tr("راجعت السؤال وملفات الإجابة", "I checked the question and answer files")}</label>
          </div>}
          <button className="btn primary" disabled={!reviewed || preparing || !files.length || busy || question.trim().length < 3} onClick={run}>{busy ? tr("بنصحح…", "Grading…") : tr("صحّحلي", "Grade my answer")}</button>
        </>
      )}
      {err && <div className="error small">{err}</div>}
      {res && (
        <div className="grade-result stack">
          <div className="row between wrap">
            <span className="score" dir="ltr">{res.score} / {res.max}</span>
            <b>{verdict}</b>
          </div>
          {!!res.criteria?.length && <section><h3>{tr("توزيع الدرجة", "Mark breakdown")}</h3><ul>
            {res.criteria.map((part, i) => <li key={i}><b>{part.criterion} · {part.earned}/{part.possible}</b><p>{part.evidence}</p></li>)}
          </ul></section>}
          {res.first_error && <p><b>{tr("أول خطوة محتاجة مراجعة", "First step to revisit")}</b> · {res.first_error}</p>}
          {res.unit_check && <p><b>{tr("مراجعة الوحدات", "Unit check")}</b> · {res.unit_check}</p>}
          {res.follow_up && <section className="card stack"><h3>{tr("جرّب الفكرة تاني", "Try the skill again")}</h3><p>{res.follow_up.question}</p>
            {res.follow_up.options.map((option, i) => <button className="btn" key={i} disabled={practice !== null} onClick={() => setPractice(i)}>{option}</button>)}
            {practice !== null && <p role="status">{practice === res.follow_up.correct ? tr("صح", "Correct") : tr("راجع الحل", "Review the solution")} · {res.follow_up.explanation}</p>}
          </section>}
          {res.strengths.length > 0 && <div className="small"><b>✅ {tr("جبت فيها درجات:", "Earned marks for:")}</b> {res.strengths.join(" · ")}</div>}
          {res.missing.length > 0 && <div className="small"><b>➕ {tr("ناقص:", "Missing:")}</b> {res.missing.join(" · ")}</div>}
          {res.mistakes.length > 0 && <div className="small"><b>⚠️ {tr("أخطاء:", "Mistakes:")}</b> {res.mistakes.join(" · ")}</div>}
          <div className="answer small"><b>{tr("الإجابة النموذجية بأسلوب الامتحان:", "Full-mark answer:")}</b><br />{res.improved_answer}</div>
          <div className="banner small">💡 {res.exam_tip}</div>
          <details className="small muted"><summary>{tr("إحنا قرينا خطك كده", "What we read")}</summary><p style={{ whiteSpace: "pre-wrap" }}>{res.transcription}</p></details>
          <button className="link-btn" onClick={() => { setRes(null); setReviewed(false); }}>{tr("صحّح محاولة تانية", "Grade another attempt")}</button>
        </div>
      )}
    </div>
  );
}
