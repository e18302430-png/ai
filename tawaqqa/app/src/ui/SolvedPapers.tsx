import { arCount } from "../lib/arCount";
import { useState } from "react";
import type { AnalysisResult } from "../lib/types";
import { backtest } from "../lib/marks";
import { qTypeLabel } from "../lib/i18n";
import { useT } from "./context";
import "./solved-papers.css";

type Marks = Record<string, "ok" | "no">;

/**
 * «امتحاناتك محلولة» — every past paper the student uploaded, question by question, with an expert
 * model answer behind «اعرض الحل». The student tries first, reveals, then marks themself right or wrong.
 */
export function SolvedPapers({ result, onAsk, onSolve }: { result: AnalysisResult; onAsk?: (topicId: string) => void; onSolve?: () => Promise<{ solved: number; left?: number }> }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const tr = (a: string, e: string) => (ar ? a : e);
  const papers = (result.examPapers ?? []).filter((p) => p.questions.length);
  const store = `tawaqqa.solved.v1:${result.id}`;
  const [paper, setPaper] = useState(0);
  const [open, setOpen] = useState<Set<number>>(new Set());
  const [marks, setMarks] = useState<Marks>(() => { try { return JSON.parse(localStorage.getItem(store) ?? "{}"); } catch { return {}; } });
  const topicName = new Map(result.topics.map((t) => [t.id, t.name]));
  const [solving, setSolving] = useState<"idle" | "busy" | "error">("idle");
  const unsolved = papers.reduce((n, x) => n + x.questions.filter((q) => !q.answer?.trim()).length, 0);
  const solveNow = async () => {
    if (!onSolve || solving === "busy") return;
    setSolving("busy");
    try { await onSolve(); setSolving("idle"); } catch { setSolving("error"); }
  };

  if (!papers.length) return (
    <section className="sp-empty card">
      <span aria-hidden>🧾</span>
      <b>{tr("مفيش امتحانات قديمة في المادة دي لسه", "No past papers in this subject yet")}</b>
      <p>{tr("ارفع امتحان أو أكتر (PDF أو صور) — توقّع هيتعرّف عليه لوحده، ويحلّه سؤال سؤال، ويخلّي التوقّع أدق بكتير.", "Upload one or more past papers — Tawaqqa recognises them, solves every question and sharpens the prediction.")}</p>
    </section>
  );

  const p = papers[Math.min(paper, papers.length - 1)];
  const key = (i: number) => `${paper}:${i}`;
  const mark = (i: number, v: "ok" | "no") => {
    const next = { ...marks, [key(i)]: v };
    setMarks(next);
    try { localStorage.setItem(store, JSON.stringify(next)); } catch { /* private mode */ }
  };
  const tried = p.questions.filter((_, i) => marks[key(i)]).length;
  const right = p.questions.filter((_, i) => marks[key(i)] === "ok").length;
  const allOpen = open.size === p.questions.length;
  const total = p.questions.reduce((s, q) => s + (q.marks ?? 0), 0);
  const proof = backtest(result)?.papers.find((x) => x.label === p.label);

  return (
    <section className="sp" aria-label={tr("امتحاناتك محلولة", "Your solved papers")}>
      <header className="sp-head">
        <div>
          <span className="sp-kicker">🧾 {tr("امتحاناتك محلولة", "Your papers, solved")}</span>
          <h3>{tr(`${papers.length === 1 ? "امتحان واحد" : papers.length === 2 ? "امتحانين" : `${papers.length} امتحانات`} — كل سؤال وحلّه المقترح`, `${papers.length} paper(s) — every question with a suggested answer`)}</h3>
          <p>{tr("حل السؤال الأول في دماغك أو على ورقة، وبعدين اعرض الحل وقيّم نفسك.", "Try each question first, then reveal the answer and mark yourself.")}</p>
        </div>
        {tried > 0 && (
          <div className="sp-score" aria-label={tr("نتيجتك", "Your score")}>
            <b dir="ltr">{right}/{tried}</b>
            <small>{tr("صح من اللي جرّبته", "right so far")}</small>
          </div>
        )}
      </header>

      {papers.length > 1 && (
        <div className="sp-papers" role="tablist">
          {papers.map((x, i) => (
            <button key={i} role="tab" type="button" aria-selected={i === paper} onClick={() => { setPaper(i); setOpen(new Set()); }}>
              {x.label || tr(`امتحان ${i + 1}`, `Paper ${i + 1}`)} <small>· {x.questions.length}</small>
            </button>
          ))}
        </div>
      )}

      {unsolved > 0 && onSolve && (
        <div className="sp-fix" role="status">
          <span>🧠 {tr(`${unsolved === 1 ? "سؤال واحد لسه من غير حل" : `${unsolved} سؤال لسه من غير حل`} — نحلّهولك دلوقتي من غير ما تحلل المادة تاني ومن غير ما يتخصم من رصيدك.`, `${unsolved} question(s) have no answer yet — solve them now, free, without re-analysing.`)}</span>
          <button type="button" className="btn primary" disabled={solving === "busy"} onClick={solveNow}>{solving === "busy" ? tr("⏳ بنحل… (دقيقة تقريبًا)", "⏳ Solving… (about a minute)") : tr("حلّهم دلوقتي", "Solve them now")}</button>
          {solving === "error" && <small>{tr("حصلت مشكلة أو الضغط عالي — جرّب تاني بعد شوية.", "Something went wrong or we're busy — try again shortly.")}</small>}
        </div>
      )}

      <div className="sp-bar">
        <span>{tr(arCount(p.questions.length, "question"), `${p.questions.length} questions`)}{total ? tr(` · ${total} درجة`, ` · ${total} marks`) : ""}{proof ? tr(` · 🎯 توقّعنا كان هيغطي ${proof.pct}% منه من غير ما يشوفه`, ` · 🎯 we'd have predicted ${proof.pct}% of it blind`) : ""}</span>
        <button type="button" className="link-btn" onClick={() => setOpen(allOpen ? new Set() : new Set(p.questions.map((_, i) => i)))}>{allOpen ? tr("اخفي كل الحلول", "Hide all") : tr("اعرض كل الحلول", "Show all answers")}</button>
      </div>

      <ol className="sp-list">
        {p.questions.map((q, i) => {
          const shown = open.has(i);
          const m = marks[key(i)];
          return (
            <li key={i} className="sp-q" data-mark={m ?? ""} style={{ ["--i" as string]: Math.min(i, 12) }}>
              <div className="sp-q-top">
                <span className="sp-n">{i + 1}</span>
                <span className="pill">{qTypeLabel[lang][q.type] ?? q.type}</span>
                {q.marks !== null && <span className="pill">{tr(`${q.marks} درجة`, `${q.marks} marks`)}</span>}
                {q.topic_ids[0] && topicName.get(q.topic_ids[0]) && <span className="sp-topic">📌 {topicName.get(q.topic_ids[0])}</span>}
              </div>
              <p className="sp-text" dir="auto">{q.text || q.summary}</p>
              {q.answer ? (
                <>
                  <button type="button" className={`btn sp-reveal ${shown ? "on" : ""}`} aria-expanded={shown} onClick={() => setOpen((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; })}>
                    {shown ? tr("🙈 اخفي الحل", "🙈 Hide answer") : tr("👀 اعرض الحل", "👀 Show answer")}
                  </button>
                  {shown && (
                    <div className="sp-answer">
                      {q.answer_source === "paper"
                        ? <b>✅ {tr("الحل من ورقة الامتحان نفسها", "Answer printed on the paper")}</b>
                        : q.answer_sure === false
                          ? <b className="sp-unsure">⚠️ {tr("حل مقترح — غير مؤكد: المراجِع صحّحه أو السؤال مش واضح أو فيه أكتر من رأي. راجعه مع مدرسك.", "Suggested answer — not certain: the checker corrected it, or the question is unclear. Check it with your teacher.")}</b>
                          : <b>✅ {tr("حلّه خبير وراجعه خبير تاني مستقل واتفقوا عليه (مش نموذج إجابة رسمي)", "Solved by one expert, independently checked by a second — they agree (not an official key)")}</b>}
                      <p dir="auto">{q.answer}</p>
                      <div className="sp-self">
                        <span>{tr("إنت حليته صح؟", "Did you get it?")}</span>
                        <button type="button" aria-pressed={m === "ok"} onClick={() => mark(i, "ok")}>👍 {tr("صح", "Yes")}</button>
                        <button type="button" aria-pressed={m === "no"} onClick={() => mark(i, "no")}>👎 {tr("غلط", "No")}</button>
                        {m === "no" && onAsk && q.topic_ids[0] && <button type="button" className="sp-ask" onClick={() => onAsk(q.topic_ids[0])}>💡 {tr("اشرحلي الدرس ده", "Explain this lesson")}</button>}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                onSolve ? (
                  <button type="button" className="btn sp-reveal" disabled={solving === "busy"} onClick={solveNow}>{solving === "busy" ? tr("⏳ بنحل السؤال…", "⏳ Solving…") : tr("🧠 حلّ السؤال ده دلوقتي", "🧠 Solve this now")}</button>
                ) : <small className="sp-old">{tr("الحل لسه مش جاهز للسؤال ده.", "No answer for this question yet.")}</small>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
