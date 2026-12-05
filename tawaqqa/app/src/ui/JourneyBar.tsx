import { journey } from "../lib/journey";
import { goalOf } from "../lib/goal";
import type { SavedAnalysis } from "../lib/types";
import { useT } from "./context";
import "./journey.css";

/** «إنت فين دلوقتي» — a GPS of the student's journey in this subject, always visible on top. */
export function JourneyBar({ item, subject }: { item: SavedAnalysis; subject?: boolean }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const j = journey(item, lang);
  const here = j.stations[j.current];
  const next = j.stations[j.current + 1];
  const goal = goalOf(item);
  return (
    <section className="jb" aria-label={ar ? "إنت فين دلوقتي" : "Where you are now"}>
      <div className="jb-head">
        <div className="jb-where">
          <span className="jb-kicker">📍 {ar ? "إنت فين دلوقتي" : "Where you are now"}{subject ? ` · ${item.result.meta.subject}` : ""}</span>
          <b>{here ? here.label : ar ? "خلّصت الرحلة كلها 🎉" : "Journey complete 🎉"}</b>
          {next && <span className="jb-next">{ar ? "اللي بعدها:" : "Then:"} {next.label}</span>}
        </div>
        <div className="jb-stats">
          <span><b>{j.percent}%</b>{ar ? "من الرحلة" : "of the journey"}</span>
          <span><b>{j.readiness}%</b>{ar ? "جاهزيتك" : "readiness"}</span>
          {goal !== null && <span className={j.readiness >= goal ? "jb-goal met" : "jb-goal"}><b>🎯 {goal}%</b>{j.readiness >= goal ? (ar ? "وصلت هدفك!" : "goal reached!") : ar ? `هدفك · فاضل ${goal - j.readiness}%` : `goal · ${goal - j.readiness}% to go`}</span>}
        </div>
      </div>
      <ol className="jb-track" style={{ ["--p" as string]: Math.min(j.current, j.stations.length - 1) / (j.stations.length - 1), ["--n" as string]: j.stations.length }}>
        {j.stations.map((s, i) => (
          <li key={s.label} data-state={s.done ? "done" : i === j.current ? "here" : "next"} aria-current={i === j.current ? "step" : undefined}>
            <i aria-hidden>{s.done ? "✓" : i === j.current ? "●" : ""}</i>
            <span>{s.label}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
