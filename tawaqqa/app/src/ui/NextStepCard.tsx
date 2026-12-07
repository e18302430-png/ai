import type { SavedAnalysis } from "../lib/types";
import { nextStep, type StepTab } from "../lib/nextStep";
import { useT } from "./context";

/** «خطوتك الجاية» — the one thing to do now for this subject (no chip row of other tools: one thing, one button). */
export function NextStepCard({ item, onGo, showSubject, hide }: { item: SavedAnalysis; onGo: (tab: StepTab) => void; showSubject?: boolean; hide?: string[] }) {
  const { lang } = useT();
  const s = nextStep(item, lang);
  if (hide?.includes(s.id)) return null;
  return (
    <section className="next-step" aria-label={lang === "ar" ? "خطوتك الجاية" : "Your next step"}>
      <span className="ns-emoji" aria-hidden>{s.emoji}</span>
      <div style={{ minWidth: 0 }}>
        <span className="ns-kicker">{lang === "ar" ? "خطوتك الجاية" : "Your next step"}{showSubject ? ` · ${item.result.meta.subject}` : ""}</span>
        <b>{s.title}</b>
        <span className="ns-why">{s.why}</span>
      </div>
      <button className="btn" onClick={() => onGo(s.tab)}>{s.cta}</button>
    </section>
  );
}
