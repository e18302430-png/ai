import { useEffect, useMemo, useState } from "react";
import { trackStep } from "../lib/track";
import type { SavedAnalysis } from "../lib/types";
import { dueCards, review, srsStats } from "../lib/srs";
import { dueMistakes, misconceptions, openMistakes, reviewMistake } from "../lib/mistakes";
import { tierColor, useT } from "../ui/context";

/** Active recall with spaced repetition — the single most effective study technique, built in. */
export function CardsTab({ item, onChange, visibleOnly, onUpgrade }: { item: SavedAnalysis; onChange: (a: SavedAnalysis) => void; visibleOnly?: Set<string>; onUpgrade?: () => void }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const due = useMemo(() => dueCards(item).filter((c) => !visibleOnly || visibleOnly.has(c.topicId)), [item, visibleOnly]);
  const stats = srsStats(item);
  const [flipped, setFlipped] = useState(false);
  const [session, setSession] = useState({ knew: 0, again: 0 });
  const card = due[0];
  useEffect(() => { trackStep("cards", "open"); }, []);
  // «كمّلوا» = no card left due after reviewing at least one this time.
  useEffect(() => { if (!card && session.knew + session.again > 0) trackStep("cards", "done"); }, [card, session]);

  const answer = (knew: boolean) => {
    if (!card) return;
    trackStep("cards", "start");
    setSession((s) => ({ knew: s.knew + (knew ? 1 : 0), again: s.again + (knew ? 0 : 1) }));
    setFlipped(false);
    onChange(review(item, card.id, knew));
  };

  return (
    <div className="stack">
      <MistakesReview item={item} onChange={onChange} />
      <div className="card stack" style={{ gap: 8 }}>
        <div className="row between wrap">
          <b>{tr("بطاقات المراجعة الذكية", "Smart flashcards")}</b>
          <span className="muted small">{tr(`${stats.mastered} من ${stats.total} اتثبتت`, `${stats.mastered}/${stats.total} mastered`)}</span>
        </div>
        <div className="boxes" aria-hidden>
          {stats.boxes.map((n, i) => <span key={i} style={{ flex: Math.max(n, 0.2), opacity: 0.35 + i * 0.16 }} title={`${n}`} />)}
        </div>
        <span className="muted tiny">{tr("اللي بتعرفه بيرجعلك بعد أيام، واللي بتنساه بيرجعلك النهارده — زي ما المخ بيحفظ بالظبط.", "Cards you know come back days later; ones you forget come back today.")}</span>
      </div>

      {visibleOnly && (
        <div className="banner small">
          {tr("في التجربة المجانية البطاقات بتاعة أعلى 3 مواضيع بس.", "The free trial includes cards for the top 3 topics.")}{" "}
          {onUpgrade && <button className="link-btn" onClick={onUpgrade}>{tr("افتح كل البطاقات", "Unlock all cards")}</button>}
        </div>
      )}
      {card ? (
        <>
          <button className={`flash ${flipped ? "is-flipped" : ""}`} onClick={() => setFlipped((f) => !f)} aria-label={tr("اقلب البطاقة", "Flip card")}>
            <span className="flash-topic" style={{ color: tierColor(card.probability) }}>{card.topicName} · {Math.round(card.probability * 100)}%</span>
            <span className="flash-text">{flipped ? card.back : card.front}</span>
            <span className="muted tiny">{flipped ? tr("الإجابة", "Answer") : tr("فكّر في الإجابة، وبعدين دوس تقلبها", "Think of the answer, then tap to flip")}</span>
          </button>
          {flipped ? (
            <div className="row" style={{ gap: 10 }}>
              <button className="btn" style={{ flex: 1 }} onClick={() => answer(false)}>{tr("لسه 😅", "Not yet 😅")}</button>
              <button className="btn primary" style={{ flex: 1 }} onClick={() => answer(true)}>{tr("عرفتها 💪", "Got it 💪")}</button>
            </div>
          ) : (
            <button className="btn block" onClick={() => setFlipped(true)}>{tr("اعرض الإجابة", "Show answer")}</button>
          )}
          <span className="muted small" style={{ textAlign: "center" }}>{tr(`فاضل ${due.length} بطاقة النهارده`, `${due.length} cards left today`)}</span>
        </>
      ) : (
        <div className="card empty">
          <span style={{ fontSize: 40 }}>🎉</span>
          <b>{tr("خلّصت مراجعة النهارده!", "Done for today!")}</b>
          <span className="muted small">{session.knew + session.again > 0 ? tr(`عرفت ${session.knew} ومحتاج تراجع ${session.again}. ارجع بكرة.`, `You knew ${session.knew}, ${session.again} to repeat. Come back tomorrow.`) : tr("البطاقات الجاية هتظهر في ميعادها.", "Next cards will appear when due.")}</span>
        </div>
      )}
    </div>
  );
}

/** «دفتر الأخطاء» — the questions you got wrong, back on a spaced schedule until you nail them. */
function MistakesReview({ item, onChange }: { item: SavedAnalysis; onChange: (a: SavedAnalysis) => void }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const due = dueMistakes(item);
  const open = openMistakes(item);
  const [pick, setPick] = useState<number | null>(null);
  const m = due[0];
  if (!open.length) return null;
  return (
    <section className="card stack mistakes" style={{ gap: 8 }}>
      <div className="row between wrap">
        <b>📕 {tr("دفتر الأخطاء", "Mistakes notebook")}</b>
        <span className="muted small">{tr(`${due.length} مستنيين النهارده · ${open.length} لسه ما اتقنتهمش`, `${due.length} due today · ${open.length} open`)}</span>
      </div>
      <Misconceptions item={item} />
      <details><summary>{tr("إدارة بطاقات الأخطاء", "Manage mistake cards")}</summary>
        {open.map((card) => <div className="stack" key={card.id}><b>{card.stem}</b><small>{tr("المراجعة الجاية", "Next review")} · {card.due}</small>
          <button className="btn" onClick={() => {
            setPick(null);
            onChange({ ...item, extras: { ...item.extras, mistakes: item.extras?.mistakes?.filter((entry) => entry.id !== card.id) } });
          }}>{tr("شيل من المراجعة", "Remove from review")}</button></div>)}
      </details>
      {!m ? (
        <p className="muted small" style={{ margin: 0 }}>{tr("خلصت أخطاء النهارده 👏 هترجعلك في ميعادها لحد ما تتقنها.", "Done for today 👏 they'll come back on schedule.")}</p>
      ) : (
        <>
          <p style={{ margin: 0, fontWeight: 600 }} dir="auto">{m.stem}</p>
          {m.wrongCount > 1 && <span className="tiny" style={{ color: "var(--bad)" }}>{tr(`غلطت فيه ${m.wrongCount} مرات — ركّز`, `Missed ${m.wrongCount} times — focus`)}</span>}
          <div className="stack" style={{ gap: 6 }}>
            {m.options.map((o, i) => (
              <button key={i} className="btn" dir="auto" disabled={pick !== null} style={{ justifyContent: "flex-start", textAlign: "start", ...(pick !== null && i === m.correct ? { borderColor: "var(--ok)", background: "color-mix(in srgb, var(--ok) 12%, transparent)" } : pick === i ? { borderColor: "var(--bad)" } : {}) }} onClick={() => setPick(i)}>
                {o}{pick !== null && i === m.chosen && i !== m.correct ? tr("  ← إجابتك المرة اللي فاتت", "  ← your last answer") : ""}
              </button>
            ))}
          </div>
          {pick !== null && (
            <div className="stack" style={{ gap: 6 }}>
              <span className="small" style={{ color: pick === m.correct ? "var(--ok)" : "var(--bad)", fontWeight: 700 }}>{pick === m.correct ? tr("✓ صح! هيرجعلك بعد فترة أطول.", "✓ Right! It'll come back later.") : tr("✗ لسه — هيرجعلك بكرة.", "✗ Not yet — back tomorrow.")}</span>
              {m.explanation && <p className="small muted" style={{ margin: 0 }} dir="auto">{m.explanation}</p>}
              <button className="btn primary" onClick={() => { onChange(reviewMistake(item, m.id, pick === m.correct)); setPick(null); }}>{tr("اللي بعده", "Next")}</button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/** Ch.12 «🧩 أفكار فهمتها غلط»: what the student believed vs what is right — from their own wrong answers, no AI. */
function Misconceptions({ item }: { item: SavedAnalysis }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const list = misconceptions(item);
  if (!list.length) return null;
  return (
    <details className="miscon">
      <summary>🧩 {tr(`أفكار فهمتها غلط (${list.length})`, `Ideas you got wrong (${list.length})`)}</summary>
      <div className="stack" style={{ gap: 8, marginTop: 8 }}>
        {list.map((m) => (
          <div key={m.id} className="miscon-card">
            {m.topic && <small className="muted">{m.topic}{m.pattern ? tr(" · ⚠️ غلطة متكررة في الدرس ده", " · ⚠️ a pattern in this topic") : ""}</small>}
            <p dir="auto"><span aria-hidden>❌</span> {tr("كنت فاكر: ", "You thought: ")}<b>{m.believed}</b></p>
            <p dir="auto"><span aria-hidden>✅</span> {tr("الصح: ", "Right: ")}<b>{m.right}</b></p>
            {m.why && <p className="small muted" dir="auto">💡 {m.why}</p>}
            {m.times > 1 && <small style={{ color: "var(--bad)" }}>{tr(`اتكررت ${m.times} مرات`, `Missed ${m.times} times`)}</small>}
          </div>
        ))}
      </div>
    </details>
  );
}
