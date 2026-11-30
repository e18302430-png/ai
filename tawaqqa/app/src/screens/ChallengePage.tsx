import { useEffect, useRef, useState } from "react";
import { getChallenge, submitChallenge, type AttemptResult, type PublicChallenge } from "../lib/api";
import { waShare } from "../lib/config";
import { Mascot } from "../ui/art";
import { IconLogo } from "../ui/icons";
import { useT } from "../ui/context";

/** Public page at /c/:id — no account needed. The viral loop of «تحدّي الدفعة». */
export function ChallengePage({ id }: { id: string }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [c, setC] = useState<PublicChallenge | null>(null);
  const [missing, setMissing] = useState(false);
  const [name, setName] = useState("");
  const [started, setStarted] = useState(false);
  const [answers, setAnswers] = useState<number[]>([]);
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [busy, setBusy] = useState(false);
  const t0 = useRef(0);

  useEffect(() => {
    getChallenge(id).then(setC).catch(() => setMissing(true));
  }, [id]);

  const letters = lang === "ar" ? ["أ", "ب", "ج", "د", "هـ", "و"] : ["A", "B", "C", "D", "E", "F"];
  const shareText = (score?: number, total?: number) =>
    score !== undefined
      ? tr(`جبت ${score}/${total} في تحدي ${c?.subject} على توقّع 🔥 تقدر تغلبني؟ ${location.href}`, `I scored ${score}/${total} on the ${c?.subject} challenge on Tawaqqa 🔥 Can you beat me? ${location.href}`)
      : tr(`تحدي ${c?.subject} على توقّع — 10 أسئلة بأسلوب الدكتور. ورّيني هتجيب كام 👀 ${location.href}`, `${c?.subject} challenge on Tawaqqa — can you beat the class? ${location.href}`);

  return (
    <main className="screen stack-lg" style={{ paddingBottom: 48 }}>
      <header className="row between">
        <a className="brand" href="/" style={{ textDecoration: "none", color: "inherit" }}>
          <span className="logo"><IconLogo /></span>
          <b style={{ fontFamily: "var(--f-display)", fontSize: 20 }}>{tr("توقّع", "Tawaqqa")}</b>
        </a>
        <span className="pill brand">🏆 {tr("تحدّي الدفعة", "Class challenge")}</span>
      </header>

      {missing && (
        <div className="card empty">
          <Mascot mood="think" />
          <p>{tr("التحدي ده مش موجود أو خلص.", "This challenge doesn't exist or has expired.")}</p>
          <a className="btn primary" href="/">{tr("جرّب توقّع", "Try Tawaqqa")}</a>
        </div>
      )}

      {c && !started && !result && (
        <section className="hero" style={{ minHeight: 0 }}>
          <h2 style={{ maxWidth: "100%" }}>{c.subject}</h2>
          <p style={{ maxWidth: "100%" }}>{tr(`${c.questions.length} أسئلة بأسلوب الممتحن · ${c.attempts} حلّوا لحد دلوقتي`, `${c.questions.length} questions in the examiner's style · ${c.attempts} attempts so far`)}</p>
          <div style={{ height: 12 }} />
          <div className="stack" style={{ maxWidth: 360 }}>
            <input className="input" style={{ color: "var(--ink)" }} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder={tr("اسمك (هيظهر في الترتيب)", "Your name (shown on the board)")} />
            <button className="btn light" disabled={!name.trim()} onClick={() => { setStarted(true); setAnswers(new Array(c.questions.length).fill(-1)); t0.current = Date.now(); }}>
              {tr("ابدأ التحدي", "Start")}
            </button>
          </div>
        </section>
      )}

      {c && started && !result && (
        <>
          {c.questions.map((q, i) => (
            <article key={i} className="card q">
              <span className="num">{tr("س", "Q")}{i + 1}</span>
              <p style={{ whiteSpace: "pre-wrap" }}>{q.prompt}</p>
              {q.options.map((o, j) => (
                <button key={j} className="opt" aria-pressed={answers[i] === j} onClick={() => setAnswers((a) => a.map((x, k) => (k === i ? j : x)))}>
                  <b>{letters[j]}</b>
                  <span>{o}</span>
                </button>
              ))}
            </article>
          ))}
          <button
            className="btn primary block"
            disabled={busy || answers.some((a) => a < 0)}
            onClick={async () => {
              setBusy(true);
              try {
                setResult(await submitChallenge(id, name.trim(), answers, (Date.now() - t0.current) / 1000));
                window.scrollTo({ top: 0, behavior: "smooth" });
              } finally {
                setBusy(false);
              }
            }}
          >
            {answers.some((a) => a < 0) ? tr("جاوب على كل الأسئلة", "Answer every question") : tr("سلّم", "Submit")}
          </button>
        </>
      )}

      {c && result && (
        <>
          <section className="card stack" style={{ textAlign: "center" }}>
            <span className="score" dir="ltr" style={{ fontSize: 40 }}>{result.score}/{result.total}</span>
            <b>{tr(`ترتيبك ${result.rank} من ${result.of}`, `You ranked ${result.rank} of ${result.of}`)}</b>
            <a className="btn wa-btn" target="_blank" rel="noreferrer" href={waShare(shareText(result.score, result.total))}>{tr("تحدّى صحابك على واتساب", "Challenge friends on WhatsApp")}</a>
          </section>
          <section className="card stack">
            <h3>{tr("الترتيب", "Leaderboard")}</h3>
            <ol className="board">
              {result.board.map((b, i) => (
                <li key={i}><span>{i + 1}. {b.name}</span><b>{b.score}/{b.total}</b></li>
              ))}
            </ol>
          </section>
          {c.questions.map((q, i) => {
            const r = result.results[i];
            return (
              <article key={i} className="card q">
                <span className="num">{tr("س", "Q")}{i + 1}</span>
                <p>{q.prompt}</p>
                {q.options.map((o, j) => (
                  <div key={j} className={j === r.correct ? "opt correct" : j === r.chosen ? "opt wrong" : "opt"}>
                    <b>{letters[j]}</b>
                    <span>{o}</span>
                  </div>
                ))}
                {r.explanation && <div className="answer small">{r.explanation}</div>}
              </article>
            );
          })}
          <section className="card stack" style={{ textAlign: "center" }}>
            <b>{tr("عايز توقعات امتحانك إنت؟", "Want predictions for your own exam?")}</b>
            <span className="muted small">{tr("ارفع محاضراتك وامتحانات السنين اللي فاتت، وتوقّع يقولك إيه الأقرب ييجي.", "Upload your lectures and past exams and see what's most likely to come up.")}</span>
            <a className="btn primary" href="/">{tr("ابدأ مجانًا", "Start free")}</a>
          </section>
        </>
      )}
    </main>
  );
}
