import { useEffect, useRef, useState } from "react";
import { ApiError, tryLesson } from "../lib/api";
import { trackVisit, visitor } from "../lib/track";
import type { StudyDraft } from "../screens/TutorStart";
import "./quick-try.css";

/**
 * «✨ جرّب من غير تسجيل»: the first thing a visitor from a Reel can do — pick a stage, type a lesson,
 * and get a real explanation. Sign-up comes after, to keep it and get questions on it.
 * Only real AI output is shown; nothing here is a sample.
 */
type System = "thanaweya" | "bac" | "azhar" | "university";
const SYSTEMS: { id: System; ar: string }[] = [
  { id: "thanaweya", ar: "ثانوي عام" },
  { id: "university", ar: "جامعة" },
  { id: "azhar", ar: "أزهري" },
  { id: "bac", ar: "بكالوريا" },
];
const SUBJECTS: Record<System, string[]> = {
  thanaweya: ["فيزياء", "كيمياء", "أحياء", "رياضيات"],
  bac: ["فيزياء", "كيمياء", "أحياء", "رياضيات"],
  azhar: ["كيمياء", "فيزياء", "أحياء", "نحو"],
  university: ["محاسبة", "اقتصاد", "تشريح", "برمجة", "قانون", "إحصاء"],
};
const EXAMPLE: Record<System, [string, string]> = {
  thanaweya: ["فيزياء", "قانون أوم"],
  bac: ["كيمياء", "الاتزان الكيميائي"],
  azhar: ["نحو", "المفعول المطلق"],
  university: ["مبادئ المحاسبة", "قيد اليومية"],
};
const ERR: Record<string, string> = {
  try_used: "جرّبت مرتين النهارده ✋ سجّل في ثانية وكمّل ببلاش — كل الشروح هتتحفظلك.",
  try_closed: "التجربة من غير تسجيل خلصت النهارده. سجّل في ثانية وكمّل ببلاش.",
  sharia_needs_book: "المواد الشرعية في الأزهر بنشرحها من الكتاب المقرر بس، عشان الدقة. سجّل وارفع صفحة من الكتاب.",
  exam_blackout: "الشرح واقف دلوقتي عشان امتحانات الثانوية الرسمية شغالة. ارجع بعد ميعاد الامتحان.",
  network: "النت فصل. اتأكد إنك متصل وجرّب تاني.",
};

export function QuickTry({ initial, onSave }: { initial: "school" | "azhar" | "uni"; onSave: (draft: StudyDraft) => void }) {
  const [system, setSystem] = useState<System>(initial === "uni" ? "university" : initial === "azhar" ? "azhar" : "thanaweya");
  const [subject, setSubject] = useState("");
  const [lesson, setLesson] = useState("");
  const [busy, setBusy] = useState(false);
  const [sec, setSec] = useState(0);
  const [text, setText] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const answerRef = useRef<HTMLDivElement>(null);
  const shown = useRef(false);
  const boxRef = useRef<HTMLFormElement>(null);

  // «شافوه»: counted once, when the box is actually on screen.
  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting && !shown.current) { shown.current = true; trackVisit("try_shown"); io.disconnect(); } }, { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!busy) return;
    setSec(0);
    const i = setInterval(() => setSec((s) => s + 1), 1000);
    return () => clearInterval(i);
  }, [busy]);
  useEffect(() => () => abort.current?.abort(), []);

  const [exS, exL] = EXAMPLE[system];
  const ready = subject.trim().length >= 2 && lesson.trim().length >= 2;

  async function ask() {
    if (!ready || busy) return;
    setBusy(true); setErr(null); setText(null);
    trackVisit("try_ask");
    abort.current = new AbortController();
    try {
      const t = await tryLesson({ system, subject: subject.trim(), lesson: lesson.trim() }, visitor(), abort.current.signal);
      setText(t);
      trackVisit("try_answer");
      setTimeout(() => answerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      const code = e instanceof ApiError ? e.code : "network";
      setErr(ERR[code] ?? "الذكاء الاصطناعي مشغول دلوقتي. جرّب تاني كمان دقيقة.");
      if (code === "try_used" || code === "try_closed") trackVisit("try_capped");
    } finally {
      setBusy(false);
    }
  }
  const save = () => { trackVisit("try_save"); onSave({ subject: subject.trim(), lesson: lesson.trim(), ...(text ? { text } : {}) }); };
  const capped = !!err && (err === ERR.try_used || err === ERR.try_closed || err === ERR.sharia_needs_book);

  return (
    <div className="qt">
      <form ref={boxRef} className="qt-box" onSubmit={(e) => { e.preventDefault(); void ask(); }}>
        <span className="qt-kicker">✨ جرّبه دلوقتي — من غير تسجيل</span>
        <h2 className="qt-h">اكتب أي درس أو محاضرة مش فاهمها.. وتوقّع يشرحهالك بالمصري.</h2>
        <span className="qt-q">إنت ثانوي ولا جامعة؟</span>
        <div className="qt-sys" role="radiogroup" aria-label="إنت ثانوي ولا جامعة؟">
          {SYSTEMS.map((s) => (
            <button key={s.id} type="button" role="radio" aria-checked={system === s.id} onClick={() => { setSystem(s.id); setSubject(""); }}>{s.ar}</button>
          ))}
        </div>
        <label className="qt-f">
          <span>{system === "university" ? "المادة (أي كلية)" : "المادة"}</span>
          <input className="input" dir="auto" maxLength={120} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={`مثلًا: ${exS}`} />
        </label>
        {SUBJECTS[system].length > 0 && (
          <div className="qt-chips">
            {SUBJECTS[system].map((n) => <button key={n} type="button" aria-pressed={subject === n} onClick={() => setSubject(n)}>{n}</button>)}
          </div>
        )}
        <label className="qt-f">
          <span>{system === "university" ? "المحاضرة أو الجزء اللي مش فاهمه" : "الدرس أو الحاجة اللي مش فاهمها"}</span>
          <input className="input" dir="auto" maxLength={160} value={lesson} onChange={(e) => setLesson(e.target.value)} placeholder={`مثلًا: ${exL}`} />
        </label>
        <button className="btn primary block qt-go" disabled={!ready || busy}>
          {busy ? `بيكتبلك الشرح… ${sec} ث` : "✨ اشرحهولي"}
        </button>
        {busy && <p className="qt-wait" aria-live="polite">توقّع بيكتبلك الشرح دلوقتي. خليك هنا 👀</p>}
        {busy && <div className="qt-skel" aria-hidden><i /><i /><i /><i /></div>}
        {err && <p className="qt-err" role="alert">{err}</p>}
        {capped && <button type="button" className="btn primary block" onClick={save}>سجّل في ثانية وكمّل ←</button>}
      </form>

      {text && (
        <div className="qt-answer" ref={answerRef}>
          <header><b>📘 {lesson.trim()}</b><small>{subject.trim()} · {SYSTEMS.find((s) => s.id === system)!.ar}</small></header>
          <div className="qt-text" dir="auto">{rich(text)}</div>
          <div className="qt-save">
            <b>عجبك؟ ده أول درس بس.</b>
            <ul>
              <li>💾 الشرح ده يتحفظلك ويفتحلك جوه</li>
              <li>📝 ٦ أسئلة عليه وتعرف إنت فاهم ولا لأ</li>
              <li>🗺️ ولو رفعت امتحاناتك القديمة: نرتّبلك المنهج من الأهم</li>
            </ul>
            <button className="btn primary block qt-cta" onClick={save}>سجّل ببلاش وكمّل من هنا ←</button>
            <small>بالإيميل · من غير فيزا · ثانية واحدة</small>
          </div>
        </div>
      )}
    </div>
  );
}

/** The AI writes **bold** and ends with «ابعت الحرف» (a chat habit): show bold, and point the answer to sign-up. */
function rich(t: string) {
  const clean = t.replace(/ابعت(لي)? (الحرف|الإجابة|اجابتك|إجابتك)\.?/g, "فكّر في الإجابة.. وسجّل عشان تجاوب جوه وتاخد أسئلة زيه 👇");
  return clean.split(/(\*\*[^*\n]+\*\*)/g).map((part, i) => (/^\*\*[^*]+\*\*$/.test(part) ? <b key={i}>{part.slice(2, -2)}</b> : part.replace(/\*\*/g, "")));
}
