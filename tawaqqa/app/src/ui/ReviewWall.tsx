import { useEffect, useState } from "react";
import { publicReviews, type PublicReviews } from "../lib/api";
import "./reviews.css";

/**
 * «💬 الطلاب بيقولوا إيه» — the big, early proof on the landing page and the payment page.
 * Real reviews only (written by students, published with their consent); the average is the real one.
 * Shows nothing until the first review exists.
 */
export function ReviewWall({ variant = "landing", ar = true }: { variant?: "landing" | "pay"; ar?: boolean }) {
  const [d, setD] = useState<PublicReviews | null>(null);
  useEffect(() => { void publicReviews().then(setD); }, []);
  const items = (d?.items ?? []).filter((t) => (t.comment ?? "").trim().length >= 5).slice(0, variant === "pay" ? 6 : 12);
  if (!items.length) return null;
  const { count, avg } = d!.stats;
  const subs = items.filter((t) => t.subscriber).length;
  return (
    <section className={`rv-wall ${variant}`} aria-label={ar ? "آراء الطلاب" : "What students say"}>
      <div className="rv-wall-head">
        <h2>{variant === "pay" ? (ar ? "💬 قبل ما تدفع: اسمع من اللي جرّبوا" : "💬 Before you pay: hear from students") : (ar ? "💬 الطلاب بيقولوا إيه عن توقّع" : "💬 What students say")}</h2>
        {count >= 3 && (
          <p className="rv-score">
            <span className="rv-st" aria-hidden>★★★★★</span>
            <b dir="ltr">{avg.toFixed(1)}</b>
            <span>{ar ? `من 5 · ${count} تقييم حقيقي` : `of 5 · ${count} real ratings`}{subs ? (ar ? ` · منهم مشتركين دفعوا` : " · incl. paying subscribers") : ""}</span>
          </p>
        )}
      </div>
      <div className="rv-wall-grid" tabIndex={0}>
        {items.map((t) => (
          <figure key={t.id} className="rv-big">
            <span className="rv-st" aria-label={`${t.rating}/5`}>{"★".repeat(t.rating)}<i>{"★".repeat(5 - t.rating)}</i></span>
            <blockquote>«{t.comment!.length > 260 ? `${t.comment!.slice(0, 257)}…` : t.comment}»</blockquote>
            <figcaption>
              <span className="rv-av" aria-hidden>{t.first_name.charAt(0)}</span>
              <b>{t.first_name}</b>
              {t.subscriber ? <em className="rv-badge">✅ {ar ? "مشترك" : "Subscriber"}</em> : <em className="rv-badge soft">{ar ? "جرّب توقّع" : "Tried Tawaqqa"}</em>}
            </figcaption>
          </figure>
        ))}
      </div>
      <p className="rv-note">{ar ? "كل الآراء دي كتبها طلاب بأنفسهم ووافقوا تتنشر باسمهم الأول." : "Written by students themselves, shared with their consent."}</p>
    </section>
  );
}
