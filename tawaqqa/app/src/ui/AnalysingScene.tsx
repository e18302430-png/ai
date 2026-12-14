import { useEffect, useState } from "react";
import { IconLogo } from "./icons";
import "./analysing.css";

/**
 * «🧠 توقّع بيحلّل» — the stage shown while an analysis runs.
 * Driven by one typed progress object; every number it shows comes from that object, so it can only
 * say what is actually known (the uploaded files first, then whatever the server reports).
 * Pure CSS transform/opacity animation, nothing blocks: the parent swaps it out the moment a result lands.
 */
export interface AnalysisProgress {
  /** 0-based stage index and its labels. */
  stage: number;
  stages: string[];
  files: { name: string; kind: string; pages: number | null }[];
  /** Real facts, in the order they became known («🧾 3 امتحانات قديمة»). */
  facts: { icon: string; text: string }[];
  /** Topics with their weight 0..1, only once the server knows them; otherwise skeleton bars. */
  topics?: { name: string; weight: number }[];
  /** What the topic bars mean right now («مواضيع لقيناها لحد دلوقتي» / «مرتّبة»). */
  topicsNote?: string | null;
  /** A real counter under the current step («قرينا 3 من 7 أجزاء»). */
  detail?: string | null;
}

const KIND_ICON: Record<string, string> = { past_exam: "🧾", lecture: "🎓", notes: "📝" };

export function AnalysingScene({ p, ar = true }: { p: AnalysisProgress; ar?: boolean }) {
  const files = p.files.length ? p.files : [{ name: ar ? "ملفك" : "Your file", kind: "notes", pages: null }];
  // Which file the scanner is on: walks through them and loops while the stage holds.
  const [tick, setTick] = useState(0);
  useEffect(() => { const i = setInterval(() => setTick((n) => n + 1), 2200); return () => clearInterval(i); }, []);
  const reading = tick % files.length;
  const pct = Math.round(((p.stage + 0.5) / p.stages.length) * 100);

  return (
    <section className="az" aria-live="polite" dir={ar ? "rtl" : "ltr"}>
      <div className="az-sky" aria-hidden>{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ ["--i" as string]: i }} />)}</div>

      <div className="az-core" style={{ ["--pct" as string]: pct }}>
        <div className="az-ring" aria-hidden />
        <div className="az-ring r2" aria-hidden />
        <span className="az-logo"><IconLogo /></span>
        <div className="az-deck" aria-hidden>
          {files.slice(0, 5).map((f, i) => (
            <span key={i} className={"az-page" + (i === reading % Math.min(5, files.length) ? " on" : "")} style={{ ["--i" as string]: i }}>
              <b>{KIND_ICON[f.kind] ?? "📄"}</b><em /><em /><em />
            </span>
          ))}
        </div>
      </div>

      <p className="az-now" key={reading}>
        <span>{ar ? "بنقرا دلوقتي" : "Reading now"}</span>
        <b dir="auto">{KIND_ICON[files[reading].kind] ?? "📄"} {files[reading].name.replace(/\.(pdf|jpe?g|png|heic|docx?|pptx?)$/i, "")}</b>
      </p>

      <ol className="az-stages">
        {p.stages.map((s, i) => (
          <li key={i} className={i < p.stage ? "done" : i === p.stage ? "on" : ""}><i />{s.replace(/…$/, "")}{i === p.stage && p.detail ? <small className="az-detail"> — {p.detail}</small> : null}</li>
        ))}
      </ol>

      {p.facts.length > 0 && (
        <ul className="az-facts">
          {p.facts.map((f, i) => <li key={f.text} style={{ ["--i" as string]: i }}><span aria-hidden>{f.icon}</span>{f.text}</li>)}
        </ul>
      )}

      <div className="az-plan">
        <span className="az-plan-h">🗺️ {ar ? "خطتك بتتبني" : "Your plan is taking shape"}<small>{p.topics?.length ? (p.topicsNote ?? (ar ? "الأطول = بيتسأل أكتر" : "longer = asked more")) : (ar ? "بنرتّب المواضيع…" : "ranking topics…")}</small></span>
        {p.topics?.length ? (
          <ul>
            {p.topics.slice(0, 5).map((t, i) => (
              <li key={t.name} style={{ ["--i" as string]: i, ["--w" as string]: Math.max(0.08, t.weight) }}>
                <span dir="auto">{t.name}</span><i />
              </li>
            ))}
          </ul>
        ) : (
          <ul className="skel">{[0.8, 0.6, 0.45, 0.3].map((w, i) => <li key={i} style={{ ["--i" as string]: i, ["--w" as string]: w }}><span /><i /></li>)}</ul>
        )}
      </div>
    </section>
  );
}

/** Facts we already know for sure from what the student uploaded — no server needed. */
export function factsFromFiles(files: AnalysisProgress["files"], ar: boolean): AnalysisProgress["facts"] {
  const n = (k: string) => files.filter((f) => f.kind === k).length;
  const pages = files.reduce((s, f) => s + (f.pages ?? 0), 0);
  const out: AnalysisProgress["facts"] = [];
  const ex = n("past_exam"), lec = n("lecture"), notes = n("notes");
  if (ex) out.push({ icon: "🧾", text: ar ? (ex === 1 ? "امتحان قديم واحد" : `${ex} امتحانات قديمة`) : `${ex} past paper(s)` });
  if (lec) out.push({ icon: "🎓", text: ar ? (lec === 1 ? "محاضرة واحدة" : `${lec} محاضرات`) : `${lec} lecture(s)` });
  if (notes) out.push({ icon: "📝", text: ar ? (notes === 1 ? "مذكرة واحدة" : `${notes} مذكرات`) : `${notes} note file(s)` });
  if (pages) out.push({ icon: "📄", text: ar ? `${pages} صفحة` : `${pages} pages` });
  return out;
}
