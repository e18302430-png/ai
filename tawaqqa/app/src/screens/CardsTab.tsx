import { useMemo, useState } from "react";
import type { SavedAnalysis } from "../lib/types";
import { dueCards, review, srsStats } from "../lib/srs";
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

  const answer = (knew: boolean) => {
    if (!card) return;
    setSession((s) => ({ knew: s.knew + (knew ? 1 : 0), again: s.again + (knew ? 0 : 1) }));
    setFlipped(false);
    onChange(review(item, card.id, knew));
  };

  return (
    <div className="stack">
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
