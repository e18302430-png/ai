import { LectureReview } from "../ui/LectureReview";
import { useState } from "react";
import type { LectureResult, SavedAnalysis } from "../lib/types";
import { modeOf } from "../lib/api";
import { LectureRecorder, LectureView } from "./LectureTool";
import { useT } from "../ui/context";

/** Tools → «سجّل المحاضرة»: record/upload, link to a subject, keep the notes with that subject. */
export function LectureTool(props: { items: SavedAnalysis[]; onChange?: (a: SavedAnalysis) => void; onBack: () => void }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const [itemId, setItemId] = useState(props.items[0]?.result.id ?? "");
  const [subject, setSubject] = useState("");
  // Lectures made without a saved subject survive navigation (kept on this device; wiped on sign-out).
  const [fresh, setFreshState] = useState<LectureResult[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("tq-fresh-lectures") || "[]");
    } catch {
      return [];
    }
  });
  const setFresh = (f: (x: LectureResult[]) => LectureResult[]) =>
    setFreshState((cur) => {
      const next = f(cur).slice(0, 10);
      try {
        localStorage.setItem("tq-fresh-lectures", JSON.stringify(next));
      } catch {
        /* full or private mode */
      }
      return next;
    });
  const item = props.items.find((x) => x.result.id === itemId);
  const saved = item?.extras?.lectures ?? [];

  function done(r: LectureResult) {
    if (item && props.onChange) {
      const entry = { ...r, id: crypto.randomUUID(), created_at: new Date().toISOString() };
      props.onChange({ ...item, extras: { ...(item.extras ?? {}), lectures: [entry, ...(item.extras?.lectures ?? [])].slice(0, 30) } });
    } else setFresh((f) => [r, ...f]);
  }

  return (
    <main className="screen stack-lg" style={{ maxWidth: 760 }}>
      <button className="link-btn" style={{ justifySelf: "start" }} onClick={props.onBack}>{tr("→ رجوع", "← Back")}</button>
      <h2 style={{ fontSize: 24 }}>🎙️ {tr("استوديو المحاضرة", "Lecture studio")}</h2>
      <p className="muted small">{tr("ارفع PDF المحاضرة أو صور الشيت، أو سجّلها صوت، أو ارفع فويس واتساب. هنفهمها ونطلّعلك: المحاضرة في 3 سطور، وملاحظات منظمة بشرح مبسّط، وكل مرة الدكتور قال «مهم»، وخريطة ذهنية، واختبار، وبطاقات، وبودكاست بالمصري — وكلها بتدخل في توقعات امتحانك.", "Record near the lecturer, or upload a recording/WhatsApp voice note. We transcribe, summarise and pull out every 'this is important' moment with its timestamp.")}</p>

      <section className="card stack">
        <label className="field">
          <span>{tr("المادة", "Subject")}</span>
          <select className="input" value={itemId} onChange={(e) => setItemId(e.target.value)}>
            {props.items.map((x) => <option key={x.result.id} value={x.result.id}>{x.result.meta.subject}</option>)}
            <option value="">{tr("مادة تانية (من غير تحليل)", "Another subject (no analysis)")}</option>
          </select>
        </label>
        {!item && <input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={tr("اسم المادة", "Subject name")} maxLength={160} />}
        <LectureRecorder
          subject={item?.result.meta.subject ?? subject}
          level={item?.result.meta.level ?? "university"}
          track={item?.result.meta.track ?? ""}
          mode={modeOf(item?.result, lang)}
          onDone={done}
        />
      </section>

      {item && props.onChange && <LectureReview key={item.result.id} item={item} onChange={props.onChange} />}
      {[...fresh, ...saved].map((r, i) => <LectureView key={i} r={r} />)}
      {item && saved.length === 0 && fresh.length === 0 && <p className="muted small" style={{ textAlign: "center" }}>{tr("محاضراتك المسجّلة هتتحفظ هنا مع المادة.", "Your recorded lectures will be saved here with the subject.")}</p>}
    </main>
  );
}
