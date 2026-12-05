import { useEffect, useRef, useState } from "react";
import { prefersReduced, useInView } from "./fx";

/**
 * A live Telegram chat with the Tawaqqa bot that plays once on screen. Every step mirrors what the real
 * bot does today (server/src/agent/telegram.ts + coach.ts): one-tap linking, the main menu, readiness
 * with the student's goal, a native quiz with instant marking, and a flashcard with self-rating.
 */
type Msg =
  | { from: "me"; text: string }
  | { from: "bot"; text: string; buttons?: string[] }
  | { from: "quiz"; question: string; options: string[]; correct: number; picked: number; explanation: string };

export function TelegramDemo({ ar }: { ar: boolean }) {
  const tr = (a: string, e: string) => (ar ? a : e);
  const script: Msg[] = [
    { from: "me", text: "/start" },
    { from: "bot", text: tr("✅ اتربط تيليجرام بحسابك في توقّع!\nاسألني في أي درس، أو استخدم القايمة تحت 👇", "✅ Telegram is linked to your Tawaqqa account!\nAsk about any lesson, or use the menu below 👇") },
    { from: "me", text: tr("🎯 جاهزيتي", "🎯 My readiness") },
    { from: "bot", text: tr("📍 «فيزياء» — إنت فين دلوقتي\nجاهزيتك المتوقعة: 62%\n🎯 هدفك 85% — فاضل 23%\n📅 فاضل 9 أيام على الامتحان\n👈 ابدأ بـ «قانون أوم» (35 د، +8%)", "📍 Physics — where you are\nEstimated readiness: 62%\n🎯 Goal 85% — 23% to go\n📅 9 days to the exam\n👈 Start with “Ohm's law” (35 min, +8%)"), buttons: [tr("🛣️ طريقي لـ 85%", "🛣️ Route to 85%"), tr("📝 سؤال امتحان", "📝 Exam question")] },
    { from: "quiz", question: tr("لو المقاومة اتضاعفت والجهد ثابت، التيار:", "Double the resistance, same voltage — the current:"), options: [tr("يتضاعف", "doubles"), tr("يقل للنص", "halves"), tr("يفضل زي ما هو", "stays the same")], correct: 1, picked: 1, explanation: tr("I = V ÷ R — المقاومة ضعف يبقى التيار نص.", "I = V ÷ R — double R means half the current.") },
    { from: "me", text: tr("🃏 بطاقة مراجعة", "🃏 Flashcard") },
    { from: "bot", text: tr("🃏 بطاقة 4 من 18\n\nإيه وحدة قياس المقاومة؟", "🃏 Card 4 of 18\n\nWhat is the unit of resistance?"), buttons: [tr("👀 اعرض الإجابة", "👀 Show answer")] },
    { from: "bot", text: tr("✅ الأوم (Ω)\nقيّم نفسك والجاهزية تتحدّث:", "✅ The ohm (Ω)\nRate yourself and readiness updates:"), buttons: [tr("✅ عرفتها", "✅ Knew it"), tr("🤔 نص نص", "🤔 Kind of"), tr("❌ ما عرفتهاش", "❌ Didn't")] },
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
      if (m.from !== "me") {
        timers.push(window.setTimeout(() => setTyping(true), t));
        t += 900 + Math.min(1300, ("text" in m ? m.text : m.question).length * 10);
      } else t += 800;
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
    <div className="tgd" ref={ref}>
      <div className="tgd-head">
        <span className="tgd-avatar" aria-hidden>ت</span>
        <div><b>{tr("مساعد توقّع", "Tawaqqa assistant")}</b><small>{typing ? tr("بيكتب…", "typing…") : tr("بوت", "bot")}</small></div>
      </div>
      <div className="tgd-body" ref={body} aria-live="polite">
        {script.slice(0, shown).map((m, i) =>
          m.from === "quiz" ? (
            <div key={i} className="tgd-msg bot tgd-quiz">
              <span className="tgd-quiz-kind">{tr("اختبار", "Quiz")}</span>
              <b>{m.question}</b>
              {m.options.map((o, k) => (
                <span key={o} className={`tgd-opt ${k === m.correct ? "right" : ""} ${k === m.picked ? "picked" : ""}`}>
                  <i aria-hidden>{k === m.correct ? "✓" : ""}</i>{o}<em>{k === m.correct ? "100%" : "0%"}</em>
                </span>
              ))}
              <small className="tgd-expl">💡 {m.explanation}</small>
            </div>
          ) : (
            <div key={i} className={`tgd-msg ${m.from}`}>
              <p>{m.text}</p>
              {m.from === "bot" && m.buttons && <div className="tgd-btns">{m.buttons.map((b) => <span key={b}>{b}</span>)}</div>}
            </div>
          ),
        )}
        {typing && <div className="tgd-msg bot tgd-typing" aria-label={tr("بيكتب", "typing")}><i /><i /><i /></div>}
      </div>
      <div className="tgd-menu" aria-hidden>
        {[tr("🎯 جاهزيتي", "🎯 Readiness"), tr("🛣️ طريقي لهدفي", "🛣️ My route"), tr("📝 اختبرني", "📝 Quiz me"), tr("🃏 بطاقة", "🃏 Card")].map((b) => <span key={b}>{b}</span>)}
      </div>
      <div className="tgd-input">
        <span>{tr("اسأل في أي درس…", "Ask about any lesson…")}</span>
        <button type="button" onClick={() => { setShown(0); setTyping(false); setRun((r) => r + 1); }} aria-label={tr("شغّل المحادثة تاني", "Replay the conversation")}>↺</button>
      </div>
    </div>
  );
}
