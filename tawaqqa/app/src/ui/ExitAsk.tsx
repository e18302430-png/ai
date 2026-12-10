import { useState } from "react";
import { exitSkipped, trackExit } from "../lib/track";
import { useT } from "./context";

/**
 * «🚪 قبل ما تمشي»: one honest question when a student leaves the subscribe page without paying.
 * One tap, optional note, asked once per device. The answers show up in Admin → «📈 الزيارات».
 */
const REASONS: { code: string; ar: string; en: string }[] = [
  { code: "price", ar: "💸 غالي عليّا دلوقتي", en: "💸 Too expensive for me right now" },
  { code: "unsure", ar: "🤔 مش متأكد إنه هيفيدني", en: "🤔 Not sure it will help me" },
  { code: "quality", ar: "😕 النتيجة ماكانتش اللي متوقعه", en: "😕 The result wasn't what I expected" },
  { code: "payment", ar: "💳 الدفع صعب / مش عارف أدفع", en: "💳 Paying is hard for me" },
  { code: "later", ar: "⏳ هرجع قرب الامتحان", en: "⏳ I'll come back near the exam" },
  { code: "parent", ar: "👨‍👩‍👦 لازم أسأل أهلي الأول", en: "👨‍👩‍👦 I need to ask my parents" },
  { code: "other", ar: "✍️ حاجة تانية", en: "✍️ Something else" },
];

export function ExitAsk({ onClose }: { onClose: () => void }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const [pick, setPick] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [thanks, setThanks] = useState(false);
  const send = (code: string, text = "") => { trackExit(code, text); setThanks(true); setTimeout(onClose, 1400); };
  return (
    <div className="exit-ask-backdrop" role="dialog" aria-modal="true" aria-label={tr("قبل ما تمشي", "Before you go")}>
      <div className="exit-ask card stack">
        {thanks ? (
          <p className="exit-thanks">{tr("شكرًا ❤️ رأيك هيوصل لإبراهيم بنفسه، وهنحسّن عليه.", "Thank you ❤️ We read every answer.")}</p>
        ) : (
          <>
            <b className="exit-q">{tr("سؤال واحد قبل ما تمشي 🙏 إيه اللي مخليك ماتشتركش دلوقتي؟", "One question before you go 🙏 What's stopping you from subscribing now?")}</b>
            <div className="exit-opts">
              {REASONS.map((r) => (
                <button key={r.code} type="button" className="exit-opt" aria-pressed={pick === r.code}
                  onClick={() => (r.code === "other" || r.code === "quality" ? setPick(r.code) : send(r.code))}>
                  {r[lang]}
                </button>
              ))}
            </div>
            {pick && (
              <>
                <textarea className="input" rows={2} maxLength={280} autoFocus value={note} onChange={(e) => setNote(e.target.value)}
                  placeholder={pick === "quality" ? tr("إيه اللي ماكانش مظبوط؟ (اختياري)", "What wasn't right? (optional)") : tr("اكتبها في سطر (اختياري)", "In one line (optional)")} />
                <button type="button" className="btn primary block" onClick={() => send(pick, note)}>{tr("ابعت", "Send")}</button>
              </>
            )}
            <button type="button" className="link-btn" onClick={() => { exitSkipped(); onClose(); }}>{tr("مش دلوقتي", "Not now")}</button>
          </>
        )}
      </div>
    </div>
  );
}
