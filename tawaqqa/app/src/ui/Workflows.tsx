import { useState } from "react";
import { WORKFLOWS, advance, flowSteps, loadFlow, saveFlow, startFlow, suggestFlow, type FlowState, type FlowTab } from "../lib/workflows";
import { daysUntil } from "../lib/plan";
import type { SavedAnalysis } from "../lib/types";
import { useT } from "./context";
import "./workflows.css";

/**
 * «مسارات كاملة» inside a subject. No workflow running → a row of workflows to pick from
 * (the one that fits the exam date first). Running → a stepper that says what to do on this tool,
 * and «خلصت» moves the student to the next tool.
 */
export function Workflows({ item, tab, onTab, compact }: { item: SavedAnalysis; tab: string; onTab: (t: FlowTab) => void; /** Picker folded into one line (subject page). */ compact?: boolean }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const tr = (a: string, e: string) => (ar ? a : e);
  const id = item.result.id;
  const [flow, setFlow] = useState<FlowState | null>(() => loadFlow(id));
  const [finished, setFinished] = useState<string | null>(null);
  const days = item.examDate ? daysUntil(item.examDate) : null;
  const best = suggestFlow(days);
  const hasPapers = (item.result.examPapers?.length ?? 0) > 0;

  // Keep the term order but bring the ⭐ card into view (works in RTL and LTR alike).
  const centre = (el: HTMLButtonElement | null) => {
    const p = el?.parentElement;
    if (!el || !p) return;
    const a = el.getBoundingClientRect(), b = p.getBoundingClientRect();
    p.scrollBy({ left: a.left + a.width / 2 - (b.left + b.width / 2) });
  };
  const set = (s: FlowState | null) => { setFlow(s); saveFlow(id, s); };
  const go = (t: FlowTab) => { onTab(t); window.scrollTo({ top: 0, behavior: "smooth" }); };

  if (flow) {
    const w = WORKFLOWS.find((x) => x.id === flow.id)!;
    const steps = flowSteps(w.id, hasPapers);
    const step = steps[Math.min(flow.step, steps.length - 1)];
    const here = tab === step.tab;
    return (
      <section className="wf-run" aria-label={tr("المسار اللي شغّال", "Running workflow")}>
        <header>
          <span className="wf-run-icon" aria-hidden>{w.icon}</span>
          <div><small>{tr("مسارك دلوقتي", "Your workflow")}</small><b>{(ar ? w.ar : w.en)[0]}</b></div>
          <button type="button" className="link-btn" onClick={() => set(null)}>{tr("إنهاء", "End")}</button>
        </header>
        <ol className="wf-steps">
          {steps.map((s, n) => (
            <li key={n} data-state={flow.done.includes(n) ? "done" : n === flow.step ? "current" : "next"}>
              <button type="button" onClick={() => { set({ ...flow, step: n }); go(s.tab); }} aria-current={n === flow.step ? "step" : undefined}>
                <span aria-hidden>{flow.done.includes(n) ? "✓" : s.icon}</span><em>{(ar ? s.ar : s.en)[0]}</em>
              </button>
            </li>
          ))}
        </ol>
        <div className="wf-now">
          <b>{tr(`الخطوة ${flow.step + 1} من ${steps.length}: `, `Step ${flow.step + 1} of ${steps.length}: `)}{(ar ? step.ar : step.en)[0]}</b>
          <p>{(ar ? step.ar : step.en)[1]}</p>
          <div className="wf-now-actions">
            {!here && <button type="button" className="btn" onClick={() => go(step.tab)}>{tr("افتح الخطوة", "Open this step")}</button>}
            <button type="button" className="btn primary" onClick={() => {
              const n = advance(flow, steps.length);
              if (n.finished) { set(null); setFinished(w.id); return; }
              set(n);
              go(steps[n.step].tab);
            }}>{flow.step >= steps.length - 1 ? tr("🏁 خلصت المسار", "🏁 Finish") : tr("✓ خلصت — اللي بعده", "✓ Done — next")}</button>
          </div>
        </div>
      </section>
    );
  }

  const list = (
    <div className="wf-list">
      {WORKFLOWS.map((w, i) => (
        <button type="button" key={w.id} className={w.id === best ? "wf-card best" : "wf-card"} ref={w.id === best ? centre : undefined} style={{ ["--i" as string]: i }} onClick={() => { const s = startFlow(w.id); set(s); go(flowSteps(w.id, hasPapers)[0].tab); }}>
          <span className="wf-when"><em>{i + 1}</em>{ar ? w.when[0] : w.when[1]}</span>
          {w.id === best && <span className="wf-best">{tr("⭐ الأنسب ليك دلوقتي", "⭐ Best for you now")}</span>}
          <span className="wf-icon" aria-hidden>{w.icon}</span>
          <b>{(ar ? w.ar : w.en)[0]}</b>
          <small>{(ar ? w.ar : w.en)[1]}</small>
          <span className="wf-meta">{flowSteps(w.id, hasPapers).map((s) => s.icon).join(" ")} · ⏱️ {w.minutes} {tr("د", "min")}</span>
        </button>
      ))}
    </div>
  );
  if (compact && !finished) return (
    <details className="wf wf-compact">
      <summary>🚀 {tr("مش عارف تبدأ منين؟ اختار مسار كامل وتوقّع يمشّيك خطوة بخطوة", "Not sure where to start? Pick a guided workflow")}</summary>
      {list}
    </details>
  );

  return (
    <section className="wf" aria-label={tr("مسارات كاملة", "Complete workflows")}>
      {finished && (
        <div className="wf-done" role="status">
          🎉 {tr(`عاش! خلصت «${(ar ? WORKFLOWS.find((x) => x.id === finished)!.ar : WORKFLOWS.find((x) => x.id === finished)!.en)[0]}». جرّب مسار تاني:`, "Well done! Try another workflow:")}
        </div>
      )}
      <div className="wf-head">
        <b>🚀 {tr("مسارات كاملة", "Complete workflows")}</b>
        <small>{tr("مرتّبة حسب الترم: من أول درس لليلة الامتحان. اختار اللي يناسب وقتك، وتوقّع يمشّيك خطوة بخطوة.", "In term order, from the first lesson to exam night. Pick one and we walk you through it.")}</small>
      </div>
      {list}
    </section>
  );
}
