import type { SavedAnalysis } from "../lib/types";
import { nextStep, type StepTab } from "../lib/nextStep";
import { useEffect } from "react";
import { useT } from "./context";
import { trackStep } from "../lib/track";

/** «خطوتك الجاية» — the one thing to do now for this subject (no chip row of other tools: one thing, one button). */
export function NextStepCard({ item, onGo, showSubject, hide }: { item: SavedAnalysis; onGo: (tab: StepTab) => void; showSubject?: boolean; hide?: string[] }) {
  const { lang } = useT();
  const s = nextStep(item, lang);
  const hidden = !!hide?.includes(s.id);
  useEffect(() => { if (!hidden) trackStep("nextstep", "open"); }, [hidden]);
  if (hidden) return null;
  return (
    <section className="next-step" aria-label={lang === "ar" ? "خطوتك الجاية" : "Your next step"}>
      <span className="ns-emoji" aria-hidden>{s.emoji}</span>
      <div style={{ minWidth: 0 }}>
        <span className="ns-kicker">{lang === "ar" ? "خطوتك الجاية" : "Your next step"}{showSubject ? ` · ${item.result.meta.subject}` : ""}</span>
        <b>{s.title}</b>
        <span className="ns-why">{s.why}</span>
        {(s.minutes || s.doneWhen) && (
          <span className="ns-meta">
            {s.minutes ? <span>⏱️ {lang === "ar" ? `حوالي ${s.minutes} دقيقة` : `~${s.minutes} min`}</span> : null}
            {s.doneWhen ? <span>✅ {lang === "ar" ? "تخلص لما " : "Done when "}{s.doneWhen}</span> : null}
            {s.then ? <span>➡️ {lang === "ar" ? "بعدها: " : "Then: "}{s.then}</span> : null}
          </span>
        )}
      </div>
      <button className="btn" onClick={() => { trackStep("nextstep", "start"); onGo(s.tab); }}>{s.cta}</button>
    </section>
  );
}
