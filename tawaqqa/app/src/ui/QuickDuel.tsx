import { useEffect, useRef, useState } from "react";
import { aiBusyText, answerLearnQuiz, ApiError, learn, type LearnQuiz, type LearnQuizResult } from "../lib/api";
import { duelPoints, learnPlace, subjectKeyOf } from "../lib/learnPlace";
import type { StudyPlace } from "../lib/studentProfile";
import { trackVisit } from "../lib/track";
import "./quick-duel.css";

const SECONDS = 10;
const BEST_KEY = "tawaqqa.duelBest.v1";
const SHARIA = /فقه|تفسير|حديث|توحيد|سيرة|قرآن|تجويد|عقيدة/;

function bestOf(subject: string): number {
  try { return Number((JSON.parse(localStorage.getItem(BEST_KEY) || "{}") as Record<string, number>)[subject]) || 0; } catch { return 0; }
}
function saveBest(subject: string, points: number) {
  try {
    const all = JSON.parse(localStorage.getItem(BEST_KEY) || "{}") as Record<string, number>;
    all[subject] = Math.max(points, Number(all[subject]) || 0);
    localStorage.setItem(BEST_KEY, JSON.stringify(all));
  } catch { /* private mode */ }
}

type Phase = "pick" | "loading" | "play" | "done";

/**
 * «⚡ تحدّي ٦٠ ثانية»: before a single upload, the student plays a fast quiz on a subject from their own
 * stage — 10 seconds a question, points for speed, a record to beat — and sees their weak spots at once.
 * The ending turns the win into the next step: upload this subject so the questions come from YOUR exam.
 * Questions are general practice (clearly labelled), from the same «/api/learn» quiz the Learn screen uses.
 */
export function QuickDuel({ place, onClose, onUpload }: { place: StudyPlace | null | undefined; onClose: () => void; onUpload: (subject: string) => void }) {
  const ctx = learnPlace(place);
  const choices = ctx.subjects.filter((s) => !(ctx.sys === "azhar" && SHARIA.test(s.ar))).slice(0, 8);
  const [phase, setPhase] = useState<Phase>("pick");
  const [subject, setSubject] = useState(choices[0]?.ar ?? "");
  const [custom, setCustom] = useState("");
  const [quiz, setQuiz] = useState<LearnQuiz | null>(null);
  const [i, setI] = useState(0);
  const [left, setLeft] = useState(SECONDS);
  const [answers, setAnswers] = useState<{ choice: number; secondsLeft: number }[]>([]);
  const [result, setResult] = useState<LearnQuizResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [best, setBest] = useState(0);
  const started = useRef(0);
  const subj = (custom.trim() || subject).trim();

  useEffect(() => { trackVisit("duel_open"); }, []);
  useEffect(() => {
    if (phase !== "play") return;
    started.current = Date.now();
    setLeft(SECONDS);
    const t = setInterval(() => setLeft(Math.max(0, SECONDS - (Date.now() - started.current) / 1000)), 100);
    return () => clearInterval(t);
  }, [phase, i]);

  async function start() {
    if (!subj) return setErr("اختار مادة الأول.");
    if (ctx.sys === "azhar" && SHARIA.test(subj)) return setErr("المواد الشرعية بنشتغل فيها من كتابك المقرر بس. ارفعه ونعملك التحدي منه.");
    setErr(null); setPhase("loading"); setQuiz(null); setResult(null); setAnswers([]); setI(0);
    setBest(bestOf(subj));
    trackVisit("duel_start");
    try {
      const r = await learn({ action: "quiz", system: ctx.sys, track: ctx.track, curriculumKey: ctx.curriculumKey, subjectKey: subjectKeyOf(ctx.subjects, subj), subject: subj, lesson: "", lang: "ar" });
      if (!r.quiz?.questions.length) throw new ApiError("bad_output");
      setQuiz(r.quiz); setPhase("play");
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "";
      setErr(code === "quota_exceeded" ? "خلص رصيد النهارده. جرّب بكرة، أو ارفع مادتك ونكمّل منها." : code === "exam_blackout" ? "الأدوات واقفة وقت الامتحانات الرسمية. بالتوفيق 💙" : aiBusyText(code, true) ?? "حصلت مشكلة. دوس «يلا» تاني.");
      setPhase("pick");
    }
  }

  async function choose(choice: number) {
    if (!quiz || saving) return;
    const secondsLeft = Math.max(0, SECONDS - (Date.now() - started.current) / 1000);
    setSaving(true); setErr(null);
    try {
      const saved = await answerLearnQuiz(quiz.id, i, choice);
      const next = [...answers, { choice, secondsLeft }];
      setAnswers(next);
      if (saved.result) {
        setResult(saved.result);
        const pts = duelPoints(saved.result.results.map((r, k) => ({ correct: r.correct, secondsLeft: next[k]?.secondsLeft ?? 0 })));
        saveBest(subj, pts);
        setPhase("done");
        trackVisit(`duel_done_${saved.result.score}of${saved.result.total}`);
      } else setI(i + 1);
    } catch (e) {
      setErr(aiBusyText(e instanceof ApiError ? e.code : "", true) ?? "النت ضعيف شوية. دوس تاني.");
    } finally { setSaving(false); }
  }

  const points = result ? duelPoints(result.results.map((r, k) => ({ correct: r.correct, secondsLeft: answers[k]?.secondsLeft ?? 0 }))) : 0;
  const q = quiz?.questions[i];
  const wrong = result ? result.results.map((r, k) => ({ ...r, stem: quiz?.questions[k]?.stem ?? "", options: quiz?.questions[k]?.options ?? [] })).filter((r) => !r.correct) : [];

  return (
    <div className="qd-back" role="dialog" aria-modal="true" aria-labelledby="qd-title" onClick={(e) => { if (e.target === e.currentTarget && phase !== "play") onClose(); }}>
      <div className="qd-sheet">
        <button type="button" className="qd-x" aria-label="إغلاق" onClick={onClose}>×</button>

        {phase === "pick" && (
          <>
            <span className="qd-tag">⚡ من غير ما ترفع حاجة</span>
            <h2 id="qd-title">تحدّي ٦٠ ثانية في مادتك</h2>
            <p className="qd-lead">٦ أسئلة، ١٠ ثواني لكل سؤال. الإجابة الصح بـ ١٠٠ نقطة، والسرعة عليها بونص. وفي الآخر هتعرف نقط ضعفك بالظبط.</p>
            <div className="qd-subjects">
              {choices.map((s) => (
                <button key={s.ar} type="button" className={!custom.trim() && subject === s.ar ? "on" : ""} onClick={() => { setSubject(s.ar); setCustom(""); }}>{s.ar}</button>
              ))}
            </div>
            <input className="qd-custom" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="أو اكتب اسم المادة" maxLength={60} />
            {err && <p className="error" role="alert">{err}</p>}
            <button type="button" className="btn primary qd-go" disabled={!subj} onClick={() => void start()}>يلا نبدأ ⚡</button>
            <small className="qd-note">أسئلة تدريب عامة على المادة، مش من امتحانك. عشان تبقى من امتحانك انت: ارفع مادتك.</small>
          </>
        )}

        {phase === "loading" && (
          <div className="qd-loading" role="status">
            <div className="qd-spin" aria-hidden />
            <h2 id="qd-title">بنجهّز أسئلة {subj}…</h2>
            <p className="qd-lead">جهّز نفسك. أول ما تظهر، العداد هيبدأ.</p>
          </div>
        )}

        {phase === "play" && q && (
          <>
            <div className="qd-top">
              <b id="qd-title">سؤال {i + 1} من {quiz!.questions.length}</b>
              <span className={`qd-sec ${left < 3.5 ? "hot" : ""}`}>{left > 0 ? `${Math.ceil(left)} ث` : "⏰ بسرعة!"}</span>
            </div>
            <div className="qd-timer" aria-hidden><i style={{ transform: `scaleX(${left / SECONDS})` }} className={left < 3.5 ? "hot" : ""} /></div>
            <p className="qd-q">{q.stem}</p>
            <div className="qd-opts">
              {q.options.map((o, k) => (
                <button key={k} type="button" disabled={saving} onClick={() => void choose(k)}><em>{"أبجد"[k] ?? k + 1}</em>{o}</button>
              ))}
            </div>
            {err && <p className="error" role="alert">{err}</p>}
          </>
        )}

        {phase === "done" && result && (
          <>
            <div className="qd-score">
              <span className="qd-big">{points}</span>
              <small>نقطة</small>
            </div>
            <h2 id="qd-title" className="qd-center">
              {result.score === result.total ? "🔥 ولا غلطة! انت جاهز في الأسئلة دي" : result.score / result.total >= 0.5 ? `👏 ${result.score} من ${result.total} صح` : `${result.score} من ${result.total} صح. ولسه فيه وقت تلحق`}
            </h2>
            <p className="qd-center qd-lead">
              {points > best && best > 0 ? `🏆 رقم قياسي جديد! كسرت ${best}` : best > 0 ? `رقمك القياسي ${best}. تقدر تكسره؟` : "ده أول رقم ليك. الجولة الجاية حاول تكسره."}
            </p>
            {wrong.length > 0 && (
              <>
                <h3>نقط محتاجة مراجعة ({wrong.length})</h3>
                <ul className="qd-wrong">
                  {wrong.map((w, k) => (
                    <li key={k}>
                      {w.concept && <b>{w.concept}</b>}
                      <p>{w.stem}</p>
                      <p className="qd-right">✓ {w.options[w.correct_option] ?? ""}</p>
                      {w.explanation && <small>{w.explanation}</small>}
                    </li>
                  ))}
                </ul>
              </>
            )}
            <div className="qd-cta">
              <button type="button" className="btn primary" onClick={() => { trackVisit("duel_upload"); onUpload(subj); }}>📤 ارفع محاضرة {subj}، والأسئلة الجاية تبقى من امتحانك انت</button>
              <button type="button" className="btn" onClick={() => { trackVisit("duel_again"); void start(); }}>🔁 جولة تانية واكسر رقمك</button>
            </div>
            <small className="qd-note">{quiz?.coverage_note || "أسئلة تدريب عامة، مش امتحان رسمي."}</small>
          </>
        )}
      </div>
    </div>
  );
}
