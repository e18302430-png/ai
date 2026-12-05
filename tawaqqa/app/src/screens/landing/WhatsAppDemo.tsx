import { useEffect, useRef, useState } from "react";
import { prefersReduced, useInView } from "./fx";

/**
 * A live WhatsApp conversation that types itself out once on screen. Every exchange mirrors a
 * command the real bot handles today (server/src/agent/waHandler.ts + studyCommands.ts):
 * linking code, a grounded question, «معايا N دقيقة», «كويز» and «حل …».
 */
type Msg = { from: "me" | "bot"; text: string; meta?: string; options?: string[] };

export function WhatsAppDemo({ ar }: { ar: boolean }) {
  const tr = (a: string, e: string) => (ar ? a : e);
  const script: Msg[] = [
    { from: "me", text: "TQ-482913" },
    { from: "bot", text: tr("تم ربط رقمك بحسابك في توقّع ✅\nاسألني أي سؤال في مادتك وأنا أرد من ملزمتك.", "Your number is linked ✅\nAsk me anything — I answer from your own handout.") },
    { from: "me", text: tr("معايا 20 دقيقة", "I have 20 minutes") },
    { from: "bot", text: tr("في 20 دقيقة راجع «قوانين الحركة» في الفيزياء. نسبة إجاباتك الصح 54٪ عبر 3 اختبارات. ابدأ بشرح الفكرة في جملة، وبعدها جرّب سؤال.", "In 20 minutes review \"Laws of motion\". You're at 54% over 3 quizzes. Explain it in one line, then try a question.") },
    { from: "me", text: tr("كويز", "quiz") },
    { from: "bot", text: tr("فيزياء · قوانين الحركة\nسؤال 3 من 5: لو الكتلة اتضاعفت والقوة ثابتة، العجلة:", "Physics · Laws of motion\nQ3 of 5: double the mass, same force — acceleration:"), options: [tr("1. تتضاعف", "1. doubles"), tr("2. تقل للنص", "2. halves"), tr("3. تفضل زي ما هي", "3. stays the same")] },
    { from: "me", text: tr("حل 7f3a91c2-3 2", "solve 7f3a91c2-3 2") },
    { from: "bot", text: tr("✅ اتحفظ. نتيجتك لحد دلوقتي 3 من 3 — كمّل!", "✅ Saved. 3 of 3 so far — keep going!") },
  ];
  const [ref, seen] = useInView<HTMLDivElement>(0.35);
  const [shown, setShown] = useState(prefersReduced() ? script.length : 0);
  const [typing, setTyping] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const [run, setRun] = useState(0);

  useEffect(() => {
    if (!seen || prefersReduced()) return;
    const timers: number[] = [];
    let t = 400;
    script.forEach((m, i) => {
      if (m.from === "bot") {
        timers.push(window.setTimeout(() => setTyping(true), t));
        t += 1100 + Math.min(1400, m.text.length * 12);
      } else t += 900;
      timers.push(window.setTimeout(() => { setTyping(false); setShown(i + 1); }, t));
    });
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seen, run]);

  useEffect(() => {
    const el = body.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: prefersReduced() ? "auto" : "smooth" });
  }, [shown, typing]);

  return (
    <div className="wa" ref={ref}>
      <div className="wa-head">
        <span className="wa-avatar" aria-hidden>ت</span>
        <div><b>{tr("مساعد توقّع", "Tawaqqa assistant")}</b><small>{typing ? tr("بيكتب…", "typing…") : tr("متصل", "online")}</small></div>
      </div>
      <div className="wa-body" ref={body} aria-live="polite">
        <span className="wa-day">{tr("النهارده", "Today")}</span>
        {script.slice(0, shown).map((m, i) => (
          <div key={i} className={`wa-msg ${m.from}`}>
            <p>{m.text}</p>
            {m.options && <div className="wa-opts">{m.options.map((o) => <span key={o}>{o}</span>)}</div>}
            <small dir="ltr">{`9:${String(12 + i).padStart(2, "0")}`}{m.from === "me" && <em> ✓✓</em>}</small>
          </div>
        ))}
        {typing && <div className="wa-msg bot wa-typing" aria-label={tr("بيكتب", "typing")}><i /><i /><i /></div>}
      </div>
      <div className="wa-input">
        <span>{tr("اكتب رسالة", "Message")}</span>
        <button type="button" onClick={() => { setShown(0); setTyping(false); setRun((r) => r + 1); }} aria-label={tr("شغّل المحادثة تاني", "Replay the conversation")}>↺</button>
      </div>
    </div>
  );
}
