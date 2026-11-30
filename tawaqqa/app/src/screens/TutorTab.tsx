import { useEffect, useRef, useState } from "react";
import { askTutor, modeOf, report, ApiError, type ChatTurn } from "../lib/api";
import type { SavedAnalysis } from "../lib/types";
import { Mascot } from "../ui/art";
import { Paywall } from "../ui/Paywall";
import { useT } from "../ui/context";

/** «اسأل توقّع» — a private tutor that answers from the student's own material. */
export function TutorTab({ item, onUpgrade }: { item: SavedAnalysis; onUpgrade?: () => void }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const key = `tutor:${item.result.id}`;
  const [turns, setTurns] = useState<ChatTurn[]>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(key) || "[]");
    } catch {
      return [];
    }
  });
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(turns.slice(-30)));
    } catch {
      /* private mode */
    }
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns, key]);

  const top = item.result.topics[0]?.name ?? "";
  const chips = [
    tr(`اشرحلي «${top}» من الأول`, `Explain "${top}" from scratch`),
    tr("اشرحها أبسط", "Explain it simpler"),
    tr("هات مثال محلول", "Give me a worked example"),
    tr("اختبرني بسؤال زي الامتحان", "Quiz me like the exam"),
    tr("لخّصلي المادة في 5 نقط", "Summarise the subject in 5 points"),
  ];

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    setErr(null);
    setBusy(true);
    setTurns((t) => [...t, { role: "user", content: question }]);
    setQ("");
    try {
      const r = await askTutor(item.result, turns, question, modeOf(item.result, lang));
      setTurns((t) => [...t, { role: "assistant", content: r.answer }]);
      const tutorLeft = r.quota?.tutor?.remaining;
      if (typeof tutorLeft === "number") setLeft(tutorLeft);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "";
      setTurns((t) => t.slice(0, -1));
      setQ(question);
      setErr(
        code === "quota_exceeded" ? "__paywall"
        : code === "exam_blackout" ? tr("المدرّس واقف مؤقتًا وقت الامتحانات الرسمية. بالتوفيق يا بطل 💜", "The tutor is paused during official exam hours. Good luck!")
        : tr("حصلت مشكلة، جرّب تاني.", "Something went wrong, try again."),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack tutor">
      <div className="card tip" style={{ cursor: "default" }}>
        <Mascot />
        <span className="stack" style={{ gap: 4 }}>
          <b>{tr("اسأل توقّع — مدرّسك الخاص الساعة 2 بالليل", "Ask Tawaqqa — your 2 a.m. tutor")}</b>
          <span className="muted small">{tr("بيرد من ملخص مادتك أنت وبأسلوب الممتحن. لو حاجة مش في ملزمتك هيقولك.", "Answers from your own material in your examiner's style — and tells you when something isn't in it.")}</span>
        </span>
      </div>

      <div className="chat" aria-live="polite">
        {turns.length === 0 && <p className="muted small" style={{ textAlign: "center" }}>{tr("ابدأ بسؤال، أو اختار من الاقتراحات تحت 👇", "Ask anything, or pick a suggestion below 👇")}</p>}
        {turns.map((m, i) => (
          <div key={i} className={`bubble ${m.role}`}>
            <div className="bubble-text">{m.content}</div>
            {m.role === "assistant" && <WrongButton analysisId={item.result.id} content={`Q: ${turns[i - 1]?.content ?? ""}\nA: ${m.content}`} />}
          </div>
        ))}
        {busy && <div className="bubble assistant typing"><span /><span /><span /></div>}
        <div ref={end} />
      </div>

      <div className="chips">
        {chips.map((c) => (
          <button key={c} className="pill" style={{ border: 0, cursor: "pointer" }} disabled={busy} onClick={() => send(c)}>{c}</button>
        ))}
      </div>
      {err === "__paywall" ? (
        <Paywall
          headline={tr("سؤالك محفوظ، كمّل من مكان ما وقفت", "Your question is saved — continue where you left off")}
          value={tr("خلصت أسئلة التجربة المجانية (وبتاخد سؤال واحد كل يوم ببلاش). المشتركين بياخدوا 40 سؤال في اليوم من ملزمتهم.", "You've used the free tutor questions (1 free question a day). Subscribers get 40 a day.")}
          cta={tr("كمّل المذاكرة", "Keep studying")}
          onUpgrade={onUpgrade}
          subject={item.result.meta.subject}
        />
      ) : err ? (
        <div className="error">{err}</div>
      ) : null}
      {left === 1 && <div className="banner small">{tr("فاضل سؤال واحد ببلاش النهارده.", "One free question left today.")}</div>}
      <form className="composer" onSubmit={(e) => { e.preventDefault(); send(q); }}>
        <textarea className="input" rows={2} maxLength={2000} value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("اكتب سؤالك بالعامية عادي…", "Type your question…")} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(q); } }} />
        <button className="btn primary" disabled={!q.trim() || busy}>{tr("اسأل", "Ask")}</button>
      </form>
      {left !== null && left !== 1 && <span className="muted tiny">{tr(`فاضل ${left} سؤال`, `${left} questions left`)}</span>}
    </div>
  );
}

function WrongButton({ analysisId, content }: { analysisId: string; content: string }) {
  const { lang } = useT();
  const [sent, setSent] = useState(false);
  return (
    <button
      className="link-btn muted-link tiny"
      disabled={sent}
      onClick={async () => {
        const reason = window.prompt(lang === "ar" ? "إيه الغلط في الإجابة؟" : "What's wrong with this answer?");
        if (reason === null) return;
        setSent(await report(analysisId, "tutor_answer", reason, content));
      }}
    >
      {sent ? (lang === "ar" ? "وصلنا ✓" : "Reported ✓") : lang === "ar" ? "⚠️ الإجابة دي غلط" : "⚠️ This answer is wrong"}
    </button>
  );
}
