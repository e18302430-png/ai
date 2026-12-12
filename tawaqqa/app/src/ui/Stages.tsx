import { useState } from "react";
import type { RankedTopic, SavedAnalysis, Stage, StageSaved, StageVisual } from "../lib/types";
import { makeStage, modeOf, ApiError } from "../lib/api";
import { addMistakes } from "../lib/mistakes";
import { visibleTopicIds } from "../lib/paywall";
import { Paywall } from "./Paywall";
import { useT } from "./context";
import { bestAfterNewSet, passMark, stageLevel, stagePassed } from "../lib/stagePass";
import "./stages.css";

/**
 * «🎯 مراحل المهم»: the few topics that matter most become stages. Each stage = a one-minute lesson,
 * one picture (the right kind for the topic), and 3–5 checked questions (passMark: ~80%). The score feeds the plan
 * (mastery) and every wrong answer goes to the mistake notebook.
 */
export const STAGE_COUNT = 4;
/** @deprecated the pass mark depends on how many questions the stage has: lib/stagePass.ts */
export const PASS = 4;

export function stageTopics(item: SavedAnalysis, paid: boolean): RankedTopic[] {
  const r = item.result;
  const open = paid ? null : visibleTopicIds(r);
  return [...r.topics].sort((a, b) => b.score - a.score).filter((t) => !open || open.has(t.id)).slice(0, STAGE_COUNT);
}

/** Western digits, like the rest of the app (this screen used to mix ١٢٣ with 123). */
const arNum = (n: number) => String(n);

/** The stages as a row of steps (for «ابدأ هنا»): what's done, what's next. */
export function StagesStrip({ item, paid, onOpen }: { item: SavedAnalysis; paid: boolean; onOpen: (topicId: string) => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const tops = stageTopics(item, paid);
  if (!tops.length) return null;
  const saved = item.extras?.stages ?? {};
  const done = tops.filter((t) => stagePassed(saved[t.id])).length;
  const next = tops.find((t) => !stagePassed(saved[t.id])) ?? tops[0];
  return (
    <section className="stg-strip" aria-label={ar ? "مراحل المهم" : "Key stages"}>
      <div className="stg-strip-head">
        <b>🎯 {ar ? "ذاكر المهم بس" : "Study what matters"}</b>
        <span>{ar ? `${arNum(done)} من ${arNum(tops.length)} مراحل` : `${done} of ${tops.length} stages`}</span>
      </div>
      <ol className="stg-dots">
        {tops.map((t, i) => {
          const s = saved[t.id];
          const st = stagePassed(s) ? "done" : s ? "tried" : t.id === next.id ? "next" : "";
          return (
            <li key={t.id}>
              <button type="button" className={`stg-dot ${st}`} onClick={() => onOpen(t.id)} aria-label={t.name}>
                <span className="stg-n">{st === "done" ? "✓" : ar ? arNum(i + 1) : i + 1}</span>
                <span className="stg-name" dir="auto">{t.name}</span>
                {s?.best != null && <span className="stg-score">{`${s.best}/${s.stage.questions.length || 5}`}</span>}
              </button>
            </li>
          );
        })}
      </ol>
      <button type="button" className="btn primary block stg-go" onClick={() => onOpen(next.id)}>
        {done === tops.length ? (ar ? "🔁 راجع المراحل" : "🔁 Review the stages") : saved[next.id] ? (ar ? `كمّل: ${next.name}` : `Continue: ${next.name}`) : (ar ? `ابدأ المرحلة ${arNum(tops.indexOf(next) + 1)}: ${next.name}` : `Start stage ${tops.indexOf(next) + 1}: ${next.name}`)}
      </button>
    </section>
  );
}

/** One stage, full screen inside the subject. */
export function StagesTab({ item, onChange, paid, onUpgrade, startId }: { item: SavedAnalysis; onChange: (a: SavedAnalysis) => void; paid: boolean; onUpgrade?: () => void; startId?: string | null }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const tr = (a: string, e: string) => (ar ? a : e);
  const tops = stageTopics(item, paid);
  const [id, setId] = useState<string | null>(startId && tops.some((t) => t.id === startId) ? startId : tops.find((t) => !stagePassed(item.extras?.stages?.[t.id]))?.id ?? tops[0]?.id ?? null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const topic = tops.find((t) => t.id === id) ?? null;
  const saved: StageSaved | undefined = id ? item.extras?.stages?.[id] : undefined;
  const idx = topic ? tops.indexOf(topic) : -1;

  if (!tops.length) return <p className="muted">{tr("مفيش مواضيع كفاية في التحليل ده.", "Not enough topics in this analysis.")}</p>;

  const save = (patch: Partial<StageSaved> & { stage?: Stage }, base: SavedAnalysis = item) => {
    if (!id) return base;
    const prev = base.extras?.stages?.[id];
    const next: StageSaved = { stage: patch.stage ?? prev!.stage, best: patch.best !== undefined ? patch.best : prev?.best ?? null, last: patch.last !== undefined ? patch.last : prev?.last ?? null, at: new Date().toISOString() };
    return { ...base, extras: { ...(base.extras ?? {}), stages: { ...(base.extras?.stages ?? {}), [id]: next } } };
  };

  const build = async (fresh: boolean) => {
    if (!topic) return;
    setBusy(true); setErr(null);
    try {
      const stage = await makeStage(item.result, topic, modeOf(item.result, lang));
      setAnswers({});
      onChange(save({ stage, last: null, best: bestAfterNewSet(saved?.best, saved?.stage.questions.length, stage.questions.length, fresh) }));
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "";
      setErr(code === "quota_exceeded" ? "__paywall" : code === "rate_limited" ? tr("استنى دقيقة وجرّب تاني.", "Please wait a minute.") : tr("مقدرناش نجهّز المرحلة دلوقتي. جرّب تاني بعد شوية.", "Couldn't prepare this stage. Try again shortly."));
    } finally { setBusy(false); }
  };

  const pick = (qi: number, oi: number) => {
    if (!saved || answers[qi] !== undefined) return;
    const a = { ...answers, [qi]: oi };
    setAnswers(a);
    const qs = saved.stage.questions;
    if (Object.keys(a).length === qs.length && topic) {
      const score = qs.filter((q, i) => a[i] === q.correct_option).length;
      const wrong = qs.flatMap((q, i) => (a[i] !== q.correct_option ? [{ source: "qbank" as const, topicId: topic.id, stem: q.stem, options: q.options, correct: q.correct_option, chosen: a[i], explanation: q.why }] : []));
      let next = save({ last: score, best: Math.max(score, saved.best ?? 0) });
      next = addMistakes(next, wrong);
      // All right: strong; passed: ok; less: weak — the plan brings weak topics back sooner.
      const level = stageLevel(score, qs.length);
      next = { ...next, mastery: { ...next.mastery, [topic.id]: level } };
      onChange(next);
    }
  };

  const qs = saved?.stage.questions ?? [];
  const finished = qs.length > 0 && Object.keys(answers).length === qs.length;
  const score = finished ? qs.filter((q, i) => answers[i] === q.correct_option).length : null;
  const nextTopic = tops[idx + 1];

  return (
    <div className="stg">
      <nav className="stg-tabs" aria-label={tr("المراحل", "Stages")}>
        {tops.map((t, i) => {
          const passed = stagePassed(item.extras?.stages?.[t.id]);
          return (
            <button key={t.id} type="button" className={`${t.id === id ? "on" : ""} ${passed ? "done" : ""}`} onClick={() => { setId(t.id); setAnswers({}); setErr(null); }}>
              <span>{passed ? "✓" : ar ? arNum(i + 1) : i + 1}</span>{t.name}
            </button>
          );
        })}
      </nav>

      {topic && (
        <article className="stg-page" key={topic.id}>
          <header>
            <span className="stg-kicker">{tr(`المرحلة ${arNum(idx + 1)} من ${arNum(tops.length)}`, `Stage ${idx + 1} of ${tops.length}`)} · {tr(`احتمال ييجي ${arNum(Math.round(topic.probability * 100))}%`, `${Math.round(topic.probability * 100)}% likely`)}</span>
            <h3 dir="auto">{topic.name}</h3>
            {topic.chapter && <small className="muted" dir="auto">📍 {topic.chapter}</small>}
          </header>

          {!saved && (
            <div className="stg-start">
              <p>{tr("دقيقة شرح + صورة تفهّمك + أسئلة قصيرة تعرف منها إنك فهمت.", "A one-minute lesson, one picture, and a few questions to check you got it.")}</p>
              <button type="button" className="btn primary block" disabled={busy} onClick={() => build(false)}>{busy ? tr("⏳ بنجهّز المرحلة من ملفاتك…", "⏳ Preparing from your files…") : tr("▶️ ابدأ المرحلة", "▶️ Start the stage")}</button>
            </div>
          )}

          {err === "__paywall" ? (
            <Paywall compact headline={tr("خلصت أسئلة النهارده المجانية", "Today's free questions are used")} value={tr("كل مرحلة بتتحسب زي سؤال للمدرّس. المشتركين عندهم 15 في اليوم.", "Each stage counts as one tutor question. Subscribers get 15 a day.")} cta={tr("كمّل المراحل", "Keep going")} onUpgrade={onUpgrade} />
          ) : err ? <p className="error" role="alert">{err}</p> : null}

          {saved && (
            <>
              <section className="stg-lesson">
                <h4>📖 {tr("في دقيقة", "In one minute")}</h4>
                <p dir="auto">{saved.stage.explain}</p>
                {saved.stage.example && <p className="stg-ex" dir="auto"><b>{tr("مثال: ", "Example: ")}</b>{saved.stage.example}</p>}
              </section>
              <Visual v={saved.stage.visual} />
              <section className="stg-quiz">
                <h4>✍️ {tr("اختبر نفسك", "Check yourself")}</h4>
                {qs.map((q, qi) => {
                  const a = answers[qi];
                  return (
                    <div key={qi} className="stg-q">
                      <p dir="auto"><b>{ar ? arNum(qi + 1) : qi + 1}.</b> {q.stem}</p>
                      <div className="stg-opts">
                        {q.options.map((o, oi) => (
                          <button key={oi} type="button" dir="auto" disabled={a !== undefined}
                            className={a === undefined ? "" : oi === q.correct_option ? "right" : oi === a ? "wrong" : "dim"}
                            onClick={() => pick(qi, oi)}>{o}</button>
                        ))}
                      </div>
                      {a !== undefined && <p className={`stg-why ${a === q.correct_option ? "ok" : "no"}`} dir="auto">{a === q.correct_option ? "✅ " : "❌ "}{q.why}</p>}
                    </div>
                  );
                })}
              </section>
              {finished && score !== null && (
                <section className={`stg-result ${score >= passMark(qs.length) ? "pass" : "again"}`} aria-live="polite">
                  <b className="stg-big">{ar ? `${arNum(score)} من ${arNum(qs.length)}` : `${score} of ${qs.length}`}</b>
                  <span>{score >= passMark(qs.length) ? tr("⭐ عدّيت المرحلة. الموضوع ده بقى في جيبك.", "⭐ Stage passed.") : tr("لسه محتاج تثبّته. غلطاتك اتحفظت في دفتر الأخطاء، وهنرجّعلك الموضوع ده في المراجعة.", "Not yet: your mistakes went to the notebook and this topic comes back in review.")}</span>
                  <div className="stg-actions">
                    <button type="button" className="btn" onClick={() => setAnswers({})}>{tr("🔁 حل نفس الأسئلة تاني", "🔁 Same questions again")}</button>
                    {score < passMark(qs.length) && <button type="button" className="btn" disabled={busy} onClick={() => build(true)}>{busy ? "⏳" : tr("✨ أسئلة جديدة", "✨ New questions")}</button>}
                    {nextTopic && <button type="button" className="btn primary" onClick={() => { setId(nextTopic.id); setAnswers({}); window.scrollTo({ top: 0, behavior: "smooth" }); }}>{tr("المرحلة اللي بعدها ←", "Next stage →")}</button>}
                  </div>
                </section>
              )}
            </>
          )}
        </article>
      )}
    </div>
  );
}

/** The one picture: drawn by the app (clear Arabic, no image model), its kind chosen for the topic. */
export function Visual({ v }: { v: StageVisual }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const head = <h4 dir="auto">🖼️ {v.title}</h4>;
  if (v.kind === "compare" && v.rows.length) {
    return (
      <figure className="stg-vis compare">
        {head}
        <div className="cmp">
          <div className="cmp-row cmp-head"><span /><b dir="auto">{v.left}</b><b dir="auto">{v.right}</b></div>
          {v.rows.map((r, i) => (
            <div className="cmp-row" key={i}><span dir="auto">{r.aspect}</span><p dir="auto">{r.left}</p><p dir="auto">{r.right}</p></div>
          ))}
        </div>
      </figure>
    );
  }
  if (v.kind === "steps" && v.steps.length) {
    return (
      <figure className="stg-vis steps">
        {head}
        <ol>{v.steps.map((s, i) => <li key={i} style={{ animationDelay: `${i * 120}ms` }}><span>{ar ? arNum(i + 1) : i + 1}</span><p dir="auto">{s}</p></li>)}</ol>
      </figure>
    );
  }
  if (v.kind === "analogy" && v.pairs.length) {
    return (
      <figure className="stg-vis analogy">
        {head}
        {v.everyday && <p className="ana-thing" dir="auto">{ar ? "تخيّل: " : "Picture "}<b>{v.everyday}</b></p>}
        <ul>{v.pairs.map((p, i) => <li key={i} style={{ animationDelay: `${i * 120}ms` }}><b dir="auto">{p.idea}</b><span aria-hidden>{ar ? "زي" : "is like"}</span><em dir="auto">{p.like}</em></li>)}</ul>
      </figure>
    );
  }
  if (v.cards.length) {
    return (
      <figure className="stg-vis poster">
        {head}
        <div className="pst">{v.cards.map((c, i) => <div key={i} className="pst-card" style={{ animationDelay: `${i * 100}ms` }}><b dir="auto">{c.name}</b>{c.note && <p dir="auto">{c.note}</p>}{c.example && <small dir="auto">{ar ? "مثال: " : "e.g. "}{c.example}</small>}</div>)}</div>
      </figure>
    );
  }
  return null;
}
