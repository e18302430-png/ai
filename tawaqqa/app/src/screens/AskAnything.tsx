import { Typed } from "../ui/Typed";
import { VisualText } from "../ui/VisualText";
import { useEffect, useRef, useState } from "react";
import { aiBusyText, askAnything, ApiError, type ChatTurn } from "../lib/api";
import { Paywall } from "../ui/Paywall";
import { useT } from "../ui/context";

const KEY = "tawaqqa.ask.v1";
const load = (): ChatTurn[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? "[]").slice(-20); } catch { return []; } };
const save = (t: ChatTurn[]) => { try { localStorage.setItem(KEY, JSON.stringify(t.slice(-20))); } catch { /* private mode */ } };

/** Ready-made starts: tap one, finish the sentence, send. */
export const ASK_STARTS: { ar: string; en: string; icon: string }[] = [
  { icon: "📝", ar: "اكتبلي مقال عن ", en: "Write an essay about " },
  { icon: "🇬🇧", ar: "اكتبلي برجراف إنجليزي عن ", en: "Write an English paragraph about " },
  { icon: "🧮", ar: "حلّلي المسألة دي خطوة بخطوة: ", en: "Solve this step by step: " },
  { icon: "🌐", ar: "ترجملي ده: ", en: "Translate this: " },
  { icon: "📄", ar: "لخّصلي النص ده: ", en: "Summarise this text: " },
  { icon: "✉️", ar: "اكتبلي إيميل رسمي لـ ", en: "Write a formal email to " },
];

/**
 * «✍️ اسأل أي حاجة» — the open box: no tabs, no modes. Any academic task for any faculty or Thanaweya:
 * an essay, a paragraph, a solved problem, a translation, a report. One input, full answers, copy button.
 */
export function AskAnything({ seed, onUpgrade, onBack }: { seed?: string; onUpgrade: () => void; onBack: () => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const tr = (a: string, e: string) => (ar ? a : e);
  const [turns, setTurns] = useState<ChatTurn[]>(load);
  const [fresh, setFresh] = useState(-1); // index of the answer that just arrived → typed out live
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [waited, setWaited] = useState(0);
  const [copied, setCopied] = useState<number | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { save(turns); end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [turns, busy]);
  useEffect(() => {
    if (!busy) { setWaited(0); return; }
    const started = Date.now();
    const t = setInterval(() => setWaited(Math.round((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(t);
  }, [busy]);

  async function send(text: string) {
    const question = text.trim();
    if (question.length < 2 || busy) return;
    setErr(null);
    setBusy(true);
    const before = turns;
    setTurns([...before, { role: "user", content: question }]);
    setQ("");
    try {
      const r = await askAnything(question, before, ar ? "ar" : "en");
      setFresh(before.length + 1);
      setTurns((t) => [...t, { role: "assistant", content: r.text }]);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "";
      setTurns(before);
      setQ(question);
      setErr(code === "quota_exceeded" ? "__paywall"
        : code === "exam_blackout" ? tr("واقفين مؤقتًا وقت الامتحانات الرسمية. بالتوفيق 💙", "Paused during official exams.")
        : aiBusyText(code, ar) ?? tr("حصلت مشكلة، جرّب تاني.", "Something went wrong, try again."));
    } finally {
      setBusy(false);
    }
  }

  const started = useRef(false);
  useEffect(() => {
    if (started.current || !seed?.trim()) return;
    started.current = true;
    // Only a ready-made start («اكتبلي مقال عن») with nothing after it: let the student finish the sentence first.
    const bare = ASK_STARTS.some((x) => [x.ar, x.en].some((v) => v.trim().replace(/:$/, "") === seed.trim().replace(/:$/, "")));
    if (bare) start(seed);
    else void send(seed);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const copy = async (i: number, text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(i); setTimeout(() => setCopied(null), 1800); } catch { /* not allowed */ }
  };
  const start = (s: string) => { setQ(s); requestAnimationFrame(() => { const el = box.current; if (el) { el.focus(); el.setSelectionRange(s.length, s.length); } }); };

  return (
    <main className="screen stack ask">
      <header className="ask-head">
        <button className="link-btn" onClick={onBack}>{tr("→ الرئيسية", "← Home")}</button>
        <h2>✍️ {tr("اسأل أي حاجة", "Ask anything")}</h2>
        <p className="muted small">{tr("مقال، برجراف، مسألة، ترجمة، تقرير، إيميل… لأي مادة، ثانوي أو جامعة. اكتب طلبك زي ما بتكلم صاحبك.", "Essay, paragraph, problem, translation, report, email… any subject. Ask the way you'd ask a friend.")}</p>
      </header>

      {turns.length === 0 && !busy && (
        <div className="ask-starts">
          {ASK_STARTS.map((x) => (
            <button key={x.ar} type="button" onClick={() => start(ar ? x.ar : x.en)}><span aria-hidden>{x.icon}</span>{(ar ? x.ar : x.en).replace(/[ :]+$/, "")}…</button>
          ))}
        </div>
      )}

      <div className="chat">
        {turns.map((m, i) => (
          <div key={i} className={`bubble ${m.role}`}>
            <div className="bubble-text" dir="auto">{m.role === "assistant" ? <Typed text={m.content} live={i === fresh} render={(t) => <VisualText text={t} still={i !== fresh} />} /> : m.content}</div>
            {m.role === "assistant" && (
              <button type="button" className="link-btn small ask-copy" onClick={() => copy(i, m.content)}>{copied === i ? tr("✅ اتنسخ", "✅ Copied") : tr("📋 انسخ", "📋 Copy")}</button>
            )}
          </div>
        ))}
        {busy && <div className="bubble assistant typing"><span /><span /><span />{waited >= 8 && <small className="typing-note">{waited < 25 ? tr(`بيكتبلك… ${waited} ث`, `Writing… ${waited}s`) : tr(`الضغط عالي شوية، ثواني ونخلص… ${waited} ث`, `Busy, almost there… ${waited}s`)}</small>}</div>}
        <div ref={end} />
      </div>

      {err === "__paywall" ? (
        <Paywall headline={tr("خلصت أسئلة النهارده", "You're out of questions for today")} value={tr("المشتركين بياخدوا 15 سؤال في اليوم — مقالات، برجرافات، ومسائل.", "Subscribers get 15 a day.")} cta={tr("اشترك وكمّل", "Subscribe")} onUpgrade={onUpgrade} />
      ) : err ? (
        <div className="error tutor-err"><span>{err}</span>{q.trim() && <button type="button" className="btn small" onClick={() => send(q)}>🔁 {tr("جرّب تاني", "Try again")}</button>}</div>
      ) : null}

      <form className="ask-form" onSubmit={(e) => { e.preventDefault(); void send(q); }}>
        <textarea ref={box} className="input" rows={3} maxLength={4000} value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("مثلًا: اكتبلي مقال عن أهمية الوقت، 200 كلمة", "e.g. Write a 200-word essay on the importance of time")} dir="auto" />
        <button className="btn primary" disabled={q.trim().length < 2 || busy}>{tr("ابعت", "Send")}</button>
      </form>
      {turns.length > 0 && <button type="button" className="link-btn muted-link small" onClick={() => { setTurns([]); setErr(null); }}>🗑️ {tr("ابدأ من جديد", "Start over")}</button>}
    </main>
  );
}
