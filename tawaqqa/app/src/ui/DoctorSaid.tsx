import { useState } from "react";
import type { SavedAnalysis } from "../lib/types";
import { useT } from "./context";
import { doctorSaidOf } from "../lib/doctorSaid";
import "./doctor-said.css";

/**
 * «⭐ الدكتور قال مهم» — the doctor's own words from the student's lectures, merged per topic.
 * Repeated points first; tapping one jumps to that topic on the map (when it belongs to one).
 */
export function DoctorSaidStrip({ item, max = 4, onTopic, empty }: { item: SavedAnalysis; max?: number; onTopic?: (topicId: string) => void; empty?: boolean }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const [all, setAll] = useState(false);
  const list = doctorSaidOf(item);
  if (!list.length)
    return empty ? (
      <div className="ds ds-empty">
        <b>⭐ {ar ? "الدكتور قال مهم" : "The doctor said it's important"}</b>
        <small>{ar ? "لسه مفيش. ارفع محاضرة وأنا أطلّعلك كل مرة الدكتور قال «مهم» أو «هييجي في الامتحان» — وأعلّمها على الخريطة وأفكّرك بيها في تيليجرام." : "Nothing yet. Upload a lecture and every «this is important» gets marked on your map and sent to Telegram."}</small>
      </div>
    ) : null;
  const shown = all ? list : list.slice(0, max);
  const names = new Map(item.result.topics.map((t) => [t.id, t.name]));
  return (
    <section className="ds" aria-label={ar ? "الدكتور قال مهم" : "Doctor's emphasis"}>
      <header>
        <b>⭐ {ar ? "الدكتور قال مهم" : "The doctor said it's important"} <em>{list.length}</em></b>
        <small>{ar ? "من محاضراتك — بكلامه هو" : "From your lectures, in his words"}</small>
      </header>
      <ul>
        {shown.map((d) => {
          const q = d.quotes[0];
          const topic = d.topicId ? names.get(d.topicId) : undefined;
          const body = (
            <>
              <span className="ds-point" dir="auto">{d.point}{d.count > 1 && <i>{ar ? `قالها ${d.count} مرات 🔥` : `×${d.count} 🔥`}</i>}</span>
              <q dir="auto">{q.quote}</q>
              <small>🎙️ {q.title || (ar ? "محاضرة" : "Lecture")}{q.time ? ` · ${q.time}` : ""}{topic && topic !== d.point ? ` · 📍 ${topic}` : ""}</small>
            </>
          );
          return <li key={d.key}>{d.topicId && onTopic ? <button type="button" onClick={() => onTopic(d.topicId!)}>{body}</button> : <div>{body}</div>}</li>;
        })}
      </ul>
      {list.length > max && <button type="button" className="link-btn" onClick={() => setAll(!all)}>{all ? (ar ? "أقل" : "Less") : ar ? `شوف الكل (${list.length})` : `See all (${list.length})`}</button>}
    </section>
  );
}

/** The quiet confirmation after a lecture is saved. */
export function LectureSavedNote({ subject, found, onClose }: { subject: string; found: number; onClose: () => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  return (
    <div className="ds-saved" role="status">
      <span>✅</span>
      <p>{ar ? <>اتحفظت في «{subject}». {found ? <>لقينا <b>{found}</b> مرات الدكتور قال «مهم» — وعلّمناها على الخريطة وهتوصلك في تيليجرام ⭐</> : "ملقيناش «مهم» صريح المرة دي — الملخص والاختبار جاهزين تحت."}</> : <>Saved to «{subject}». {found ? `${found} «important» moments marked on your map.` : "No explicit emphasis this time."}</>}</p>
      <button type="button" aria-label={ar ? "قفل" : "Close"} onClick={onClose}>×</button>
    </div>
  );
}

/** Small badge on a map topic the doctor stressed. */
export function DoctorBadge({ count }: { count: number }) {
  const { lang } = useT();
  return <span className="ds-badge">⭐ {lang === "ar" ? (count > 1 ? `الدكتور قال مهم ×${count}` : "الدكتور قال مهم") : count > 1 ? `Doctor: important ×${count}` : "Doctor: important"}</span>;
}
