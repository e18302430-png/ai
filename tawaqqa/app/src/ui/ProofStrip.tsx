import { useEffect, useState } from "react";
import { getProof, type Proof } from "../lib/api";
import "./proof-strip.css";

/**
 * «✅ التوقعات اتحققت؟» — what students logged after real exams: how many of their questions were in the
 * topics Tawaqqa ranked likely. Real numbers only; nothing renders until there's enough data.
 */
export function ProofStrip({ compact }: { compact?: boolean }) {
  const [p, setP] = useState<Proof | null>(null);
  useEffect(() => { getProof().then(setP).catch(() => setP(null)); }, []);
  if (!p?.ready) return null;
  const pct = Math.round((p.hit / p.questions) * 100);
  const n = (x: number) => x.toLocaleString("ar-EG");
  return (
    <section className={`proof ${compact ? "compact" : ""}`} dir="rtl" aria-label="التوقعات اتحققت؟">
      <div className="proof-head">
        <span className="proof-big">{n(pct)}٪</span>
        <div>
          <b>من الأسئلة اللي جت فعلًا كانت في توقعاتنا</b>
          <small>{n(p.students)} طالب خرجوا من امتحانات حقيقية وسجّلوا {n(p.questions)} سؤال جالهم. {n(p.hit)} منهم كانوا في الدروس اللي توقّع رتّبها «متوقع».</small>
        </div>
      </div>
      {!compact && p.subjects.length > 1 && (
        <ul className="proof-subjects">
          {p.subjects.map((s) => (
            <li key={s.subject}><span>{s.subject}</span><i style={{ width: `${Math.round((s.hit / s.questions) * 100)}%` }} /><b>{n(s.hit)}/{n(s.questions)}</b></li>
          ))}
        </ul>
      )}
    </section>
  );
}
