import { useState } from "react";
import type { AnalysisResult } from "../lib/types";
import { qTypeLabel } from "../lib/i18n";
import { FREE_TOPICS } from "../lib/paywall";
import { useT } from "./context";
import "./evidence.css";

/**
 * «ليه رتبنا المواضيع كده؟» — the proof behind the map, readable at a glance: for each top topic,
 * one dot per uploaded paper (lit = it was asked there) and whether its rank survives removing any
 * single paper. Each paper's questions open on demand; syllabus topics never asked are flagged.
 */
export function ExamEvidence({ result, paid, review }: { result: AnalysisResult; paid: boolean; review: (id: string) => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const tr = (a: string, e: string) => (ar ? a : e);
  const papers = result.examPapers ?? [];
  const [paper, setPaper] = useState<number | null>(null);
  const visible = paid ? result.topics : result.topics.slice(0, FREE_TOPICS);
  const uncovered = visible.filter((t) => t.exams_seen > 0 && t.times_asked === 0);
  if (!papers.length && !uncovered.length) return null;

  const top = visible.slice(0, 6);
  const inPaper = (topicId: string, p: number) => papers[p].questions.some((q) => q.topic_ids.includes(topicId));
  // Stable = still in the top 3 whichever single paper is removed.
  const stable = (topicId: string, rank: number) => rank > 3 || papers.every((p) => (p.withoutPaper.find((x) => x.id === topicId)?.rank ?? rank) <= 3);
  const open = paper !== null ? papers[paper] : null;

  return (
    <details className="ev card">
      <summary>
        <span aria-hidden>🔍</span>
        <span><b>{tr("ليه رتبنا المواضيع كده؟", "Why this ranking?")}</b><small>{papers.length ? tr(`الدليل من ${papers.length} امتحان قديم — شوفه بنفسك`, `Evidence from ${papers.length} past papers — check it yourself`) : tr("مواضيع في المنهج ماجاتش في ورقك", "Syllabus topics missing from your papers")}</small></span>
      </summary>
      <div className="ev-body">
        {papers.length > 0 && (
          <>
            <ol className="ev-topics">
              {top.map((t, i) => {
                const hits = papers.filter((_, p) => inPaper(t.id, p)).length;
                return (
                  <li key={t.id}>
                    <button type="button" onClick={() => review(t.id)}>
                      <span className="ev-rank">{i + 1}</span>
                      <span className="ev-name">{t.name}</span>
                      <span className="ev-dots" aria-label={tr(`اتسأل في ${hits} من ${papers.length}`, `Asked in ${hits} of ${papers.length}`)}>
                        {papers.map((_, p) => <i key={p} className={inPaper(t.id, p) ? "on" : ""} />)}
                      </span>
                      <small>{tr(`${hits} من ${papers.length}`, `${hits}/${papers.length}`)}{i < 3 && (stable(t.id, i + 1) ? tr(" · 🧱 ترتيب ثابت", " · 🧱 stable") : tr(" · ↕️ بيتغير لو شلنا ورقة", " · ↕️ depends on one paper"))}</small>
                    </button>
                  </li>
                );
              })}
            </ol>
            <p className="ev-note">{tr("كل نقطة = امتحان رفعته. النقطة المنورة يعني الموضوع اتسأل فيه. «ترتيب ثابت» يعني حتى لو شلنا أي امتحان، الموضوع لسه من أول 3.", "Each dot is one paper you uploaded; lit means the topic was asked. “Stable” means it stays top-3 whichever paper is removed.")}</p>
            <div className="ev-papers" role="tablist" aria-label={tr("الامتحانات", "Papers")}>
              {papers.map((p, n) => (
                <button key={n} type="button" role="tab" aria-selected={paper === n} onClick={() => setPaper(paper === n ? null : n)}>
                  🧾 {p.label || tr(`امتحان ${n + 1}`, `Paper ${n + 1}`)} <small>({p.questions.length})</small>
                </button>
              ))}
            </div>
            {open && (
              <ol className="ev-qs">
                {open.questions.map((q, n) => (
                  <li key={n}>
                    <p dir="auto">{q.summary}</p>
                    <small>{qTypeLabel[lang][q.type]} · {q.marks !== null ? tr(`${q.marks} درجة`, `${q.marks} marks`) : tr("الدرجة مش مكتوبة", "marks not shown")}{q.topic_ids.length ? " · " + q.topic_ids.map((id) => visible.find((t) => t.id === id)?.name).filter(Boolean).join("، ") : ""}</small>
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
        {uncovered.length > 0 && (
          <div className="ev-gap">
            <b>⚠️ {tr("في المنهج بس ماجاتش في ورقك", "On the syllabus, never in your papers")}</b>
            <small>{tr("ممكن تيجي مفاجأة — بص عليهم بسرعة:", "Could be a surprise — give them a quick look:")}</small>
            <div>{uncovered.map((t) => <button key={t.id} type="button" onClick={() => review(t.id)}>{t.name}</button>)}</div>
          </div>
        )}
      </div>
    </details>
  );
}
