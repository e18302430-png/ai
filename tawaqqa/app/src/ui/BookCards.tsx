import { useEffect, useState } from "react";
import { chapterPassages } from "../lib/chapterSearch";
import type { BookGuide } from "../lib/types";
import { useT } from "./context";

export type BookCard = { id: string; chapter: number; quote: string; pages: string; question: string; answer: string };

function validCard(value: unknown): value is BookCard {
  if (!value || typeof value !== "object") return false;
  const card = value as Partial<BookCard>;
  return Number.isInteger(card.chapter) && [card.id, card.quote, card.pages, card.question, card.answer].every((part) => typeof part === "string");
}

export function BookCards({ guide, bookKey, draft, setDraft, open }: {
  guide: BookGuide; bookKey: string; draft: BookCard | null; setDraft: (draft: BookCard | null) => void; open: (index: number) => void;
}) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => lang === "ar" ? ar : en;
  const [cards, setCards] = useState<BookCard[]>(() => {
    try {
      const value: unknown = bookKey && JSON.parse(localStorage.getItem(bookKey) ?? "[]");
      return Array.isArray(value) ? value.filter(validCard) : [];
    } catch { return []; }
  });
  const [error, setError] = useState(false);
  useEffect(() => {
    try { if (bookKey) localStorage.setItem(bookKey, JSON.stringify(cards)); setError(false); }
    catch { setError(true); }
  }, [bookKey, cards]);
  return <>
    {draft && <form className="card stack" onSubmit={(event) => {
      event.preventDefault();
      if (!draft.question.trim() || !draft.answer.trim()) return;
      setCards((previous) => [...previous, { ...draft, question: draft.question.trim(), answer: draft.answer.trim() }]);
      setDraft(null);
    }}>
      <h3>{tr("راجع البطاقة قبل حفظها", "Review the card before saving")}</h3>
      <blockquote>{draft.quote}</blockquote><small>{guide.chapters[draft.chapter]?.title} · {draft.pages}</small>
      <label className="field">{tr("سؤال الاستدعاء", "Recall question")}<input autoFocus className="input" required maxLength={400} value={draft.question} onChange={(e) => setDraft({ ...draft, question: e.target.value })} /></label>
      <label className="field">{tr("الإجابة", "Answer")}<textarea className="input" required maxLength={2000} value={draft.answer} onChange={(e) => setDraft({ ...draft, answer: e.target.value })} /></label>
      <div className="row wrap"><button className="btn primary">{tr("احفظ البطاقة", "Save card")}</button><button type="button" className="btn" onClick={() => setDraft(null)}>{tr("إلغاء", "Cancel")}</button></div>
    </form>}
    {cards.length > 0 && <details className="card stack"><summary>{tr("بطاقاتي من الكتاب", "My book cards")} · {cards.length}</summary>
      {cards.map((card) => {
        const chapter = guide.chapters[card.chapter];
        const matches = chapter && chapter.pages === card.pages && chapterPassages(chapter).some((text) => text.includes(card.quote));
        return <article key={card.id} className="stack">
          <b>{card.question}</b>
          <details><summary>{tr("اكشف الإجابة", "Reveal answer")}</summary><p>{card.answer}</p><blockquote>{card.quote}</blockquote></details>
          <small>{chapter?.title} · {card.pages}</small>
          {!matches && <p>{tr("راجع المرجع؛ المقطع المحفوظ اتغيّر.", "Review the source. The saved passage changed.")}</p>}
          <div className="row wrap">{chapter && <button className="btn" onClick={() => open(card.chapter)}>{tr("ارجع للفصل", "Open chapter")}</button>}
            <button className="btn" onClick={() => setCards((current) => current.filter((entry) => entry.id !== card.id))}>{tr("احذف البطاقة", "Remove card")}</button></div>
        </article>;
      })}
    </details>}
    {error && <p role="alert">{tr("تعذّر حفظ البطاقات على الجهاز. تظل متاحة لحد ما تقفل الصفحة.", "Device storage is unavailable. Cards remain available during this session.")}</p>}
  </>;
}
