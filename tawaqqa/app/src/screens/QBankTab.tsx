import { arCount } from "../lib/arCount";
import { addMistakes } from "../lib/mistakes";
import { useEffect, useState } from "react";
import { trackStep } from "../lib/track";
import { questionMinutes } from "../lib/questionMeta";
import { makeQBank, modeOf, ApiError } from "../lib/api";
import type { QItem, QSet, SavedAnalysis } from "../lib/types";
import { Paywall } from "../ui/Paywall";
import { tierColor, useT } from "../ui/context";

/**
 * «بنك الأسئلة» — unlimited-feeling practice in the style of the student's own faculty:
 * clinical cases for medicine & nursing, problems for engineering, case law for law,
 * calculations for commerce, ministry MCQs for Thanaweya. Built from their material only.
 */
export function QBankTab({ item, onChange, onUpgrade, paid = true }: { item: SavedAnalysis; onChange: (a: SavedAnalysis) => void; onUpgrade?: () => void; /** Free = one set (server FREE.qbank): confirm before spending it. */ paid?: boolean }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const sets = item.extras?.qbank ?? [];
  const [active, setActive] = useState<string | null>(sets[0]?.id ?? null);
  const [count, setCount] = useState(15);
  const ar = lang === "ar";
  const [weakOnly, setWeakOnly] = useState(false);
  const [reviewSetup, setReviewSetup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = sets.find((s) => s.id === active) ?? null;
  const topics = new Map(item.result.topics.map((t) => [t.id, t]));

  useEffect(() => { trackStep("qbank", "open"); }, []);
  const save = (next: QSet[]) => onChange({ ...item, extras: { ...(item.extras ?? {}), qbank: next } });

  async function generate() {
    if ((!reviewSetup && !paid) || busy) return;
    setBusy(true);
    setErr(null);
    try {
      const weak = item.result.topics.filter((t) => (item.mastery[t.id] ?? 0) < 2).map((t) => t.id);
      const questions = await makeQBank(item.result, count, modeOf(item.result, lang), weakOnly && weak.length ? weak : undefined);
      const s: QSet = { id: crypto.randomUUID(), created_at: new Date().toISOString(), questions, answers: {} };
      save([s, ...sets].slice(0, 20));
      setActive(s.id);
      setReviewSetup(false);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "";
      setErr(code === "quota_exceeded" ? "__paywall" : code === "rate_limited" ? tr("استنى شوية وجرّب تاني.", "Please wait a bit.") : tr("مقدرناش نعمل الأسئلة دلوقتي، جرّب تاني.", "Couldn't generate questions."));
    } finally {
      setBusy(false);
    }
  }

  const answer = (qi: number, v: number | "shown", work?: string) => {
    if (!set || set.answers[qi] !== undefined) return;
    trackStep("qbank", "start");
    // «كمّلوا» = answered the whole set.
    if (Object.keys(set.answers).length + 1 >= set.questions.length) trackStep("qbank", "done");
    save(sets.map((s) => (s.id === set.id ? { ...s, work: work === undefined ? s.work : { ...s.work, [qi]: work }, answers: { ...s.answers, [qi]: v } } : s)));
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
            {[10, 15, 25].map((n) => <button key={n} aria-pressed={count === n} disabled={busy} onClick={() => { setCount(n); setReviewSetup(false); }}>{ar ? arCount(n, "question") : `${n} Qs`}</button>)}
          </div>
          <label className="check" style={{ color: "var(--ink)" }}><input type="checkbox" checked={weakOnly} disabled={busy} onChange={(e) => { setWeakOnly(e.target.checked); setReviewSetup(false); }} /><span>{tr("ركّز على المواضيع اللي لسه مش قوي فيها", "Focus on my weak topics")}</span></label>
        </div>
        {!paid && !sets.length && !reviewSetup && <p className="muted small" style={{ margin: 0 }}>{tr("🎁 عندك مجموعة تدريب واحدة ببلاش — اختار عدد الأسئلة وابدأ.", "🎁 You have one free practice set — pick the size and start.")}</p>}
        {reviewSetup && <p role="status">{tr(`هتبدأ مجموعة من ${arCount(count, "question")} عن ${item.result.meta.subject}${paid ? "" : " (دي مجموعتك المجانية)"}. اختار إجابتك أو اكتب خطوات الحل قبل ما تفتح التصحيح.`, `Start a set of ${count} questions in ${item.result.meta.subject}${paid ? "" : " (your free set)"}. Answer or work through each question before checking it.`)}</p>}
        {/* Subscribers start in one tap; a free student confirms first, because it's their only set. */}
        <button className="btn primary" disabled={busy} onClick={() => paid || reviewSetup ? void generate() : setReviewSetup(true)}>{busy ? tr("بنكتب الأسئلة…", "Writing questions…") : reviewSetup ? tr("أكّد وابدأ التدريب", "Confirm and start") : tr("✍️ ابدأ التدريب", "✍️ Start practice")}</button>
        {err === "__paywall" ? (
          <Paywall compact headline={tr("استخدمت مجموعة الأسئلة المجانية", "You've used the free question set")} value={tr("المشتركين بيعملوا 40 مجموعة في الترم بأسلوب كليتهم.", "Subscribers get 40 sets per term.")} cta={tr("افتح بنك الأسئلة", "Unlock the question bank")} onUpgrade={onUpgrade} />
        ) : err ? <div className="error" role="alert">{err}</div> : null}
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
          {/* Ch.27: a generated question is never shown as a Ministry one. */}
          <p className="muted small" style={{ margin: 0 }}>{tr("🧪 أسئلة تدريب كتبها توقّع من مادتك — بأسلوب الامتحان، لكنها مش أسئلة وزارة ولا امتحانات سابقة.", "🧪 Practice questions Tawaqqa wrote from your material — exam style, but not official or past-exam questions.")}</p>
          {answeredObj.length > 0 && (
            <div className="card row between wrap">
              <b>{tr(`نتيجتك: ${correct} من ${answeredObj.length}`, `Score: ${correct}/${answeredObj.length}`)}</b>
              <span className="muted small">{tr(`جاوبت ${Object.keys(set.answers).length} من ${set.questions.length}`, `${Object.keys(set.answers).length}/${set.questions.length} done`)}</span>
            </div>
          )}
          {set.questions.map((q, qi) => {
            const next = set.questions.findIndex((_, index) => set.answers[index] === undefined);
            if (next >= 0 && qi > next && set.answers[qi] === undefined) return null;
            const a = set.answers[qi];
            const t = topics.get(q.topic_id);
            return (
              <article key={set.id + ":" + qi} className="card q">
                <div className="row between wrap">
                  <span className="num">{tr("س", "Q")}{qi + 1}</span>
                  <span className="row" style={{ gap: 6 }}>
                    <span className="pill">{typeLabel[q.type]}</span>
                    <span className="pill">{diffLabel[q.difficulty]}</span>
                    <span className="pill" title={tr("وقت تقريبي تديه للسؤال ده في الامتحان", "A rough time to give this question in the exam")}>⏱️ {tr(`${questionMinutes(q)} د`, `${questionMinutes(q)} min`)}</span>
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
                  <form className="stack" onSubmit={(event) => {
                    event.preventDefault();
                    answer(qi, "shown", String(new FormData(event.currentTarget).get("work") ?? "").trim());
                  }}>
                    <label className="field">{q.type === "problem" ? tr("المعطيات وخطوات الحل والوحدة", "Givens, solution steps and units") : tr("اكتب إجابتك وسببها", "Write your answer and reasoning")}
                      <textarea className="input" rows={4} maxLength={3000} dir="auto" defaultValue={set.work?.[qi] ?? ""} name="work" />
                    </label>
                    {t && <details><summary>{tr("راجع نقاط الدرس جنب الحل", "Read the topic alongside your work")}</summary><ul>{t.key_points.map((point, idx) => <li key={idx}>{point}</li>)}</ul></details>}
                    <button className="btn" type="submit">{tr("قارن حلّي بالإجابة", "Compare my work with the answer")}</button>
                  </form>
                ) : null}
                {a !== undefined && (
                  <div className="answer small">
                    <b>{objective(q) ? (a === q.correct_option ? tr("✅ صح! ", "✅ Correct! ") : tr("❌ الإجابة: ", "❌ Answer: ")) : tr("الحل: ", "Solution: ")}</b>
                    {set.work?.[qi] && <p dir="auto">{tr("محاولتك", "Your work")} · {set.work[qi]}</p>}
                    {q.answer}
                    {typeof a === "number" && q.correct_option !== null && a !== q.correct_option && (
                      (item.extras?.mistakes ?? []).some((m) => m.stem === q.stem)
                        ? <p>{tr("موجودة في دفتر أخطائك", "In your mistake notebook")}</p>
                        : <button className="btn" onClick={() => onChange(addMistakes(item, [{ source: "qbank", topicId: q.topic_id, stem: q.stem,
                          options: q.options, correct: q.correct_option!, chosen: a, explanation: q.explanation }]))}>{tr("احفظ الغلطة للمراجعة المتباعدة", "Save for spaced review")}</button>
                    )}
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
