import { useState } from "react";
import type { SavedAnalysis } from "../lib/types";
import type { Tab } from "../screens/Result";
import { loadFlow } from "../lib/workflows";
import { Workflows } from "./Workflows";
import { useT } from "./context";

/**
 * Home: «مسارات كاملة» right where the student lands — pick a subject, pick (or continue) a workflow,
 * and each step opens that subject on the right tool. Plus a shortcut to the solved past papers.
 */
export function HomeFlows({ items, firstId, onOpen }: { items: SavedAnalysis[]; firstId?: string; onOpen: (id: string, tab: Tab) => void }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  // Start on a subject with a workflow already running, else the next exam's subject.
  const [id, setId] = useState(() => items.find((x) => loadFlow(x.result.id))?.result.id ?? firstId ?? items[0]?.result.id);
  const item = items.find((x) => x.result.id === id) ?? items[0];
  if (!item) return null;
  const papers = items.filter((x) => x.result.examPapers?.some((p) => p.questions.some((q) => q.answer)));
  const solved = papers.reduce((s, x) => s + (x.result.examPapers?.length ?? 0), 0);

  return (
    <section className="home-flows stack" aria-label={tr("مساراتك", "Your workflows")}>
      {items.length > 1 && (
        <div className="hf-subjects" role="tablist" aria-label={tr("المادة", "Subject")}>
          {items.map((x) => (
            <button key={x.result.id} type="button" role="tab" aria-selected={x.result.id === item.result.id} onClick={() => setId(x.result.id)}>
              {loadFlow(x.result.id) ? "▶️ " : ""}{x.result.meta.subject}
            </button>
          ))}
        </div>
      )}
      <Workflows key={item.result.id} item={item} tab="" onTab={(tab) => onOpen(item.result.id, tab)} />
      {solved > 0 && (
        <button type="button" className="hf-papers" onClick={() => onOpen((papers.find((x) => x.result.id === item.result.id) ?? papers[0]).result.id, "papers")}>
          <span aria-hidden>🧾</span>
          <span><b>{tr("امتحاناتك محلولة", "Your solved papers")}</b><small>{tr(`${solved === 1 ? "امتحان واحد" : solved === 2 ? "امتحانين" : `${solved} امتحانات`} — كل سؤال بحلّه النموذجي`, `${solved} paper(s) — every question solved`)}</small></span>
          <span aria-hidden>←</span>
        </button>
      )}
    </section>
  );
}
