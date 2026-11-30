import { useRef, useState } from "react";
import { compressImage, gradeAnswer, ApiError } from "../lib/api";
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
  const cam = useRef<HTMLInputElement>(null);
  const pick = useRef<HTMLInputElement>(null);

  const add = async (list: FileList | null) => {
    if (!list) return;
    const ready = await Promise.all(Array.from(list).slice(0, 4 - files.length).map((f) => compressImage(f, 2000, 0.85)));
    setFiles((x) => [...x, ...ready].slice(0, 4));
  };

  async function run() {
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
          <textarea className="input" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder={tr("اكتب السؤال زي ما هو في الامتحان", "Type the exam question")} maxLength={2000} />
          <label className="calc-row"><span>{tr("درجة السؤال", "Marks")}</span><input className="input" type="number" min={1} max={100} value={marks} onChange={(e) => setMarks(Number(e.target.value) || 1)} /></label>
        </>
      )}
      {!res && (
        <>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn" style={{ flex: 1 }} onClick={() => cam.current?.click()}>📸 {tr("صوّر إجابتك", "Photograph your answer")}</button>
            <button className="btn" style={{ flex: 1 }} onClick={() => pick.current?.click()}>{tr("من الصور", "From gallery")}</button>
          </div>
          <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
          <input ref={pick} type="file" accept="image/*" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
          {files.length > 0 && <span className="small">{tr(`${files.length} صورة`, `${files.length} photo(s)`)}</span>}
          <button className="btn primary" disabled={!files.length || busy || question.trim().length < 3} onClick={run}>{busy ? tr("بنصحح…", "Grading…") : tr("صحّحلي", "Grade my answer")}</button>
        </>
      )}
      {err && <div className="error small">{err}</div>}
      {res && (
        <div className="grade-result stack">
          <div className="row between wrap">
            <span className="score" dir="ltr">{res.score} / {res.max}</span>
            <b>{verdict}</b>
          </div>
          {res.strengths.length > 0 && <div className="small"><b>✅ {tr("جبت فيها درجات:", "Earned marks for:")}</b> {res.strengths.join(" · ")}</div>}
          {res.missing.length > 0 && <div className="small"><b>➕ {tr("ناقص:", "Missing:")}</b> {res.missing.join(" · ")}</div>}
          {res.mistakes.length > 0 && <div className="small"><b>⚠️ {tr("أخطاء:", "Mistakes:")}</b> {res.mistakes.join(" · ")}</div>}
          <div className="answer small"><b>{tr("الإجابة النموذجية بأسلوب الامتحان:", "Full-mark answer:")}</b><br />{res.improved_answer}</div>
          <div className="banner small">💡 {res.exam_tip}</div>
          <details className="small muted"><summary>{tr("إحنا قرينا خطك كده", "What we read")}</summary><p style={{ whiteSpace: "pre-wrap" }}>{res.transcription}</p></details>
          <button className="link-btn" onClick={() => setRes(null)}>{tr("صحّح محاولة تانية", "Grade another attempt")}</button>
        </div>
      )}
    </div>
  );
}
