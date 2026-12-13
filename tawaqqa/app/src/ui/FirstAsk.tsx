import { useEffect, useState } from "react";
import { FIRST_ASK_QUESTION, FIRST_CHOICES, type FirstAction, type FirstChoice } from "../lib/firstAsk";
import { trackVisit } from "../lib/track";
import "./first-ask.css";

/**
 * The new student's first screen (no material yet): ONE question, 8 answers, then ONE direct action.
 * Nothing here calls an AI model; «hours» shows the rule-based countdown plan in place.
 */
export function FirstAsk({ name, hours, onAction }: { name: string; hours: React.ReactNode; onAction: (a: Exclude<FirstAction, "hours">) => void }) {
  const [picked, setPicked] = useState<FirstChoice | null>(null);
  useEffect(() => { trackVisit("first_ask_shown"); }, []);

  const pick = (c: FirstChoice) => {
    trackVisit(`first_ask_${c.id}`);
    setPicked(c);
  };

  if (picked) {
    return (
      <section className="fa fa-picked" aria-live="polite">
        <button className="fa-back" onClick={() => setPicked(null)}>→ رجوع</button>
        <span className="fa-chip">{picked.icon} {picked.label}</span>
        {picked.action === "hours" ? (
          hours
        ) : (
          <>
            <h2>{picked.cta}</h2>
            <button className="btn primary fa-go" onClick={() => { trackVisit(`first_ask_go_${picked.id}`); onAction(picked.action as Exclude<FirstAction, "hours">); }}>
              {GO[picked.action]}
            </button>
          </>
        )}
      </section>
    );
  }

  return (
    <section className="fa">
      <p className="fa-hi">أهلًا يا {name} 👋</p>
      <h1>{FIRST_ASK_QUESTION}</h1>
      <div className="fa-grid">
        {FIRST_CHOICES.map((c) => (
          <button key={c.id} className="fa-opt" onClick={() => pick(c)}>
            <span aria-hidden>{c.icon}</span>
            <b>{c.label}</b>
          </button>
        ))}
      </div>
    </section>
  );
}

const GO: Record<FirstAction, string> = {
  upload: "📸 صوّر أو ارفع دلوقتي",
  hours: "",
  focus: "🎧 ابدأ الـ ٢٥ دقيقة",
  calc: "🧮 افتح الحاسبة",
  bank: "📂 افتح ملفات مادتك",
};
