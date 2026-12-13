import { useEffect, useRef, useState } from "react";
import { arCount } from "../lib/arCount";
import { brainStats, brainStudy, type BrainStats, type BrainTopic } from "../lib/api";
import "./brain-panel.css";

/** Turn it off to hide the brain panel and the answer notes (nothing else depends on it). */
export const BRAIN_UI = true;

/**
 * «🧠 مخ مادتك»: what the platform has learnt from THIS student's files — passages read, topics understood,
 * explanations it remembers — and «🧠 المخ بيذاكر»: right after the analysis it studies the most important
 * topics one by one (once per material, the only AI after the analysis). Each studied topic becomes a lesson
 * on the smart board + a quiz, opened from here with zero AI. Real counts from the server, nothing estimated.
 */
export function BrainPanel({ analysisId, subject, topics, lang, mode, onLesson }: { analysisId: string; subject: string; topics: number; lang: string; mode?: string; onLesson?: (t: BrainTopic) => void }) {
  const [s, setS] = useState<BrainStats | null>(null);
  const [list, setList] = useState<BrainTopic[]>([]);
  const [now, setNow] = useState<string | null>(null); // the topic being studied right now
  const alive = useRef(true);
  const m = mode ?? lang;
  useEffect(() => {
    alive.current = true;
    void (async () => {
      const x = await brainStats(analysisId, m);
      if (!alive.current) return;
      setS(x);
      let cur = x?.topics ?? [];
      setList(cur);
      // Study what's left, one topic per call; a busy moment waits a minute (3 tries), then stops quietly.
      let misses = 0;
      while (alive.current && cur.some((t) => !t.ready) && misses < 3) {
        setNow(cur.find((t) => !t.ready)?.name ?? null);
        const r = await brainStudy(analysisId, m);
        if (!alive.current) return;
        if (!r) { misses++; setNow(null); await new Promise((ok) => setTimeout(ok, 60_000)); continue; }
        cur = r.topics;
        setList(cur);
        if (!r.studied) break;
      }
      if (alive.current) setNow(null);
    })();
    return () => { alive.current = false; };
  }, [analysisId, m]);
  if (!BRAIN_UI) return null;
  const ar = lang !== "en";
  const tr = (a: string, e: string) => (ar ? a : e);
  const ready = list.filter((t) => t.ready);
  const facts: [string, string][] = [
    ["🧩", tr(`فاهم ${arCount(topics, "topic")} مترتبين بالأهم`, `${topics} topics, ranked`)],
  ];
  if (s && s.passages > 0) facts.unshift(["📄", tr(`حافظ ${s.passages} فقرة من ${arCount(s.files.length || 1, "file")} بتوعك`, `${s.passages} passages from ${s.files.length || 1} of your files`)]);
  if (s && s.lessons + s.answers > 0) facts.push(["⚡", tr(`فاكر ${s.lessons + s.answers} شرح — بيرجعوا فورًا`, `${s.lessons + s.answers} explanations remembered — instant`)]);
  return (
    <section className={`brp${now ? " brp-busy" : ""}`} dir={ar ? "rtl" : "ltr"} aria-label={tr("مخ مادتك", "Your subject's brain")}>
      <div className="brp-top">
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
      </div>
      {list.length > 0 && (
        <div className="brp-study">
          <div className="brp-line">
            <span>{now ? tr(`🧠 المخ بيذاكر «${now}» وأسئلة الدكتور عليه…`, `🧠 Studying "${now}" and the doctor's questions on it…`) : ready.length === list.length ? tr("✅ المخ ذاكر أهم المواضيع واللي الدكتور كرره: افتح أي درس", "✅ Studied the key topics and what the doctor repeats: open any lesson") : tr("🧠 المخ بيكمّل مذاكرة أول ما يقدر", "🧠 Will keep studying shortly")}</span>
            <small>{ready.length}/{list.length}</small>
          </div>
          <div className="brp-bar" aria-hidden><i style={{ width: `${(ready.length / list.length) * 100}%` }} /></div>
          {ready.length > 0 && onLesson && (
            <div className="brp-chips">
              {ready.map((t) => <button type="button" key={t.id} onClick={() => onLesson(t)} dir="auto">📋 {t.name}</button>)}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** Under an answer: where it came from — the subject's memory, the student's own files — and which files. */
export function BrainNote({ brain, sources, lang }: { brain?: "memory" | "files"; sources?: string[]; lang: string }) {
  if (!BRAIN_UI || (!brain && !sources?.length)) return null;
  const ar = lang !== "en";
  return (
    <div className="brn" dir={ar ? "rtl" : "ltr"}>
      {brain === "memory" && <span className="brn-mem">🧠 {ar ? "من مخ توقّع: متذاكر قبل كده لمادتك · فوري" : "From the brain: studied for your material · instant"}</span>}
      {brain === "files" && <span className="brn-mem">📄 {ar ? "من ملفاتك مباشرة" : "Straight from your files"}</span>}
      {sources?.map((f) => <span key={f} className="brn-src" dir="auto">📎 {f}</span>)}
    </div>
  );
}
