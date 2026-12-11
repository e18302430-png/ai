import { useEffect, useState } from "react";
import { publicTestimonials, type Testimonial } from "../lib/api";
import "./reviews.css";

/** «💬 من المشتركين» on the payment page: real reviews only; nothing shows until there is one. */
export function SubscriberVoices() {
  const [items, setItems] = useState<Testimonial[]>([]);
  useEffect(() => { void publicTestimonials().then(setItems); }, []);
  const shown = items.filter((t) => t.comment).slice(0, 3);
  if (!shown.length) return null;
  return (
    <section className="rv-voices" aria-label="آراء الطلاب">
      <h3>💬 قالوا عن توقّع</h3>
      {shown.map((t) => (
        <figure key={t.id} className="rv-voice">
          <blockquote>«{t.comment!.length > 220 ? `${t.comment!.slice(0, 217)}…` : t.comment}»</blockquote>
          <figcaption>
            <span className="rv-st" aria-label={`${t.rating} من 5`}>{"★".repeat(t.rating)}</span> {t.first_name}
            {t.subscriber && <em className="rv-badge">✅ مشترك</em>}
          </figcaption>
        </figure>
      ))}
    </section>
  );
}
