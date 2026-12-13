import { useEffect, useState } from "react";
import { arCount } from "../lib/arCount";
import { brainStats, type BrainStats } from "../lib/api";
import "./brain-panel.css";

/** Turn it off to hide the brain panel and the answer notes (nothing else depends on it). */
export const BRAIN_UI = true;

/**
 * «🧠 مخ مادتك»: what the platform has learnt from THIS student's files — passages read, topics understood,
 * explanations it remembers. Real counts from the server, nothing estimated. A live «neural» orb on the side.
 */
export function BrainPanel({ analysisId, subject, topics, lang }: { analysisId: string; subject: string; topics: number; lang: string }) {
  const [s, setS] = useState<BrainStats | null>(null);
  useEffect(() => {
    let on = true;
    void brainStats(analysisId).then((x) => on && setS(x));
    return () => { on = false; };
  }, [analysisId]);
  if (!BRAIN_UI) return null;
  const ar = lang !== "en";
  const tr = (a: string, e: string) => (ar ? a : e);
  const facts: [string, string][] = [
    ["🧩", tr(`فاهم ${arCount(topics, "topic")} مترتبين بالأهم`, `${topics} topics, ranked`)],
  ];
  if (s && s.passages > 0) facts.unshift(["📄", tr(`حافظ ${s.passages} فقرة من ${arCount(s.files.length || 1, "file")} بتوعك`, `${s.passages} passages from ${s.files.length || 1} of your files`)]);
  if (s && s.lessons + s.answers > 0) facts.push(["⚡", tr(`فاكر ${s.lessons + s.answers} شرح — بيرجعوا فورًا ومن غير ما يتخصم من رصيدك`, `${s.lessons + s.answers} explanations remembered — instant and free`)]);
  return (
    <section className="brp" dir={ar ? "rtl" : "ltr"} aria-label={tr("مخ مادتك", "Your subject's brain")}>
      <div className="brp-orb" aria-hidden>
        <svg viewBox="0 0 80 80">
          {[[40, 14], [64, 30], [58, 60], [24, 62], [14, 34], [40, 40]].map(([x, y], i, a) => a.slice(i + 1).map(([x2, y2], j) => <line key={`${i}-${j}`} x1={x} y1={y} x2={x2} y2={y2} style={{ ["--d" as string]: `${(i + j) * 0.25}s` }} />))}
          {[[40, 14], [64, 30], [58, 60], [24, 62], [14, 34], [40, 40]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i === 5 ? 6 : 4} style={{ ["--d" as string]: `${i * 0.3}s` }} />)}
        </svg>
      </div>
      <div className="brp-body">
        <b>🧠 {tr(`مخ «${subject}»`, `"${subject}" brain`)}</b>
        <ul>{facts.map(([i, t]) => <li key={t}><span aria-hidden>{i}</span>{t}</li>)}</ul>
        {s && s.passages === 0 && <small className="brp-hint">{tr("💡 ارفع ملفات المادة دي تاني مرة واحدة، والمخ هيحفظها ويرد من كلامها بالنص.", "Re-upload this subject's files once and the brain will keep them.")}</small>}
      </div>
    </section>
  );
}

/** Under an answer: where it came from — the subject's memory, the student's own files — and which files. */
export function BrainNote({ brain, sources, lang }: { brain?: "memory" | "files"; sources?: string[]; lang: string }) {
  if (!BRAIN_UI || (!brain && !sources?.length)) return null;
  const ar = lang !== "en";
  return (
    <div className="brn" dir={ar ? "rtl" : "ltr"}>
      {brain === "memory" && <span className="brn-mem">🧠 {ar ? "من مخ توقّع: اتشرحت قبل كده لمادتك · فورًا ومن غير ما يتخصم" : "From the brain: explained before · instant & free"}</span>}
      {brain === "files" && <span className="brn-mem">📄 {ar ? "من ملفاتك مباشرة" : "Straight from your files"}</span>}
      {sources?.map((f) => <span key={f} className="brn-src" dir="auto">📎 {f}</span>)}
    </div>
  );
}
