import { useState } from "react";
import { makeQBank, modeOf, ApiError } from "../lib/api";
import type { QItem, QSet, SavedAnalysis } from "../lib/types";
import { Paywall } from "../ui/Paywall";
import { tierColor, useT } from "../ui/context";

/**
 * «بنك الأسئلة» — unlimited-feeling practice in the style of the student's own faculty:
 * clinical cases for medicine & nursing, problems for engineering, case law for law,
 * calculations for commerce, ministry MCQs for Thanaweya. Built from their material only.
 */
export function QBankTab({ item, onChange, onUpgrade }: { item: SavedAnalysis; onChange: (a: SavedAnalysis) => void; onUpgrade?: () => void }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const sets = item.extras?.qbank ?? [];
  const [active, setActive] = useState<string | null>(sets[0]?.id ?? null);
  const [count, setCount] = useState(15);
  const [weakOnly, setWeakOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = sets.find((s) => s.id === active) ?? null;
  const topics = new Map(item.result.topics.map((t) => [t.id, t]));

  const save = (next: QSet[]) => onChange({ ...item, extras: { ...(item.extras ?? {}), qbank: next } });

  async function generate() {
    setBusy(true);
    setErr(null);
    try {
      const weak = item.result.topics.filter((t) => (item.mastery[t.id] ?? 0) < 2).map((t) => t.id);
      const questions = await makeQBank(item.result, count, modeOf(item.result, lang), weakOnly && weak.length ? weak : undefined);
      const s: QSet = { id: crypto.randomUUID(), created_at: new Date().toISOString(), questions, answers: {} };
      save([s, ...sets].slice(0, 20));
      setActive(s.id);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "";
      setErr(code === "quota_exceeded" ? "__paywall" : code === "rate_limited" ? tr("استنى شوية وجرّب تاني.", "Please wait a bit.") : tr("مقدرناش نعمل الأسئلة دلوقتي، جرّب تاني.", "Couldn't generate questions."));
    } finally {
      setBusy(false);
    }
  }

  const answer = (qi: number, v: number | "shown") => {
    if (!set || set.answers[qi] !== undefined) return;
    save(sets.map((s) => (s.id === set.id ? { ...s, answers: { ...s.answers, [qi]: v } } : s)));
  };

  const objective = (q: QItem) => q.correct_option !== null && q.options.length >= 2;
  const answeredObj = set ? set.questions.map((q, i) => ({ q, a: set.answers[i] })).filter((x) => objective(x.q) && typeof x.a === "number") : [];
  const correct = answeredObj.filter((x) => x.a === x.q.correct_option).length;
  const letters = lang === "ar" ? ["أ", "ب", "ج", "د", "هـ", "و"] : ["A", "B", "C", "D", "E", "F"];
  const typeLabel: Record<QItem["type"], string> = { mcq: tr("اختيار", "MCQ"), true_false: tr("صح/غلط", "T/F"), case: tr("حالة", "Case"), problem: tr("مسألة", "Problem"), short_answer: tr("إجابة قصيرة", "Short") };
  const diffLabel = { easy: tr("سهل", "Easy"), medium: tr("متوسط", "Medium"), hard: tr("صعب", "Hard") };

  return (
    <div className="stack">
      <section className="card stack">
        <div>
          <h3>🧠 {tr("بنك الأسئلة", "Question bank")}</h3>
          <span className="muted small">{tr(`أسئلة جديدة بأسلوب امتحانات ${item.result.meta.track} — من مادتك أنت بس: حالات للطب والتمريض، مسائل للهندسة، قضايا للحقوق، حسابات للتجارة، ومواصفات الوزارة للثانوية.`, `Fresh questions in the exam style of ${item.result.meta.track}, from your own material only.`)}</span>
        </div>
        <div className="row wrap" style={{ gap: 8 }}>
          <div className="seg" role="group">
            {[10, 15, 25].map((n) => <button key={n} aria-pressed={count === n} onClick={() => setCount(n)}>{n} {tr("سؤال", "Qs")}</button>)}
          </div>
          <label className="check" style={{ color: "var(--ink)" }}><input type="checkbox" checked={weakOnly} onChange={(e) => setWeakOnly(e.target.checked)} /><span>{tr("ركّز على المواضيع اللي لسه مش قوي فيها", "Focus on my weak topics")}</span></label>
        </div>
        <button className="btn primary" disabled={busy} onClick={generate}>{busy ? tr("بنكتب الأسئلة…", "Writing questions…") : tr("اعمل مجموعة أسئلة جديدة", "Generate a new set")}</button>
        {err === "__paywall" ? (
          <Paywall compact headline={tr("استخدمت مجموعة الأسئلة المجانية", "You've used the free question set")} value={tr("المشتركين بيعملوا 40 مجموعة في الترم بأسلوب كليتهم.", "Subscribers get 40 sets per term.")} cta={tr("افتح بنك الأسئلة", "Unlock the question bank")} onUpgrade={onUpgrade} />
        ) : err ? <div className="error">{err}</div> : null}
        {sets.length > 1 && (
          <div className="row wrap" style={{ gap: 6 }}>
            {sets.map((s, i) => (
              <button key={s.id} className={s.id === active ? "pill brand" : "pill"} style={{ border: 0, cursor: "pointer" }} onClick={() => setActive(s.id)}>
                {tr(`مجموعة ${sets.length - i}`, `Set ${sets.length - i}`)} · {s.questions.length}
              </button>
            ))}
          </div>
        )}
      </section>

      {set && (
        <>
          {answeredObj.length > 0 && (
            <div className="card row between wrap">
              <b>{tr(`نتيجتك: ${correct} من ${answeredObj.length}`, `Score: ${correct}/${answeredObj.length}`)}</b>
              <span className="muted small">{tr(`جاوبت ${Object.keys(set.answers).length} من ${set.questions.length}`, `${Object.keys(set.answers).length}/${set.questions.length} done`)}</span>
            </div>
          )}
          {set.questions.map((q, qi) => {
            const a = set.answers[qi];
            const t = topics.get(q.topic_id);
            return (
              <article key={qi} className="card q">
                <div className="row between wrap">
                  <span className="num">{tr("س", "Q")}{qi + 1}</span>
                  <span className="row" style={{ gap: 6 }}>
                    <span className="pill">{typeLabel[q.type]}</span>
                    <span className="pill">{diffLabel[q.difficulty]}</span>
                  </span>
                </div>
                {t && <span className="tiny" style={{ color: tierColor(t.probability), fontWeight: 700 }}>{t.name}</span>}
                <p style={{ whiteSpace: "pre-wrap" }}>{q.stem}</p>
                {objective(q) ? (
                  q.options.map((o, j) => (
                    <button key={j} className={a === undefined ? "opt" : j === q.correct_option ? "opt correct" : a === j ? "opt wrong" : "opt"} onClick={() => answer(qi, j)} disabled={a !== undefined}>
                      <b>{letters[j]}</b>
                      <span>{o}</span>
                    </button>
                  ))
                ) : a === undefined ? (
                  <button className="link-btn" onClick={() => answer(qi, "shown")}>{tr("حلّها في ورقة، وبعدين اعرض الحل", "Solve on paper, then show the solution")}</button>
                ) : null}
                {a !== undefined && (
                  <div className="answer small">
                    <b>{objective(q) ? (a === q.correct_option ? tr("✅ صح! ", "✅ Correct! ") : tr("❌ الإجابة: ", "❌ Answer: ")) : tr("الحل: ", "Solution: ")}</b>
                    {q.answer}
                    {q.explanation && <div className="muted" style={{ marginTop: 6 }}>{q.explanation}</div>}
                  </div>
                )}
              </article>
            );
          })}
        </>
      )}
    </div>
  );
}
