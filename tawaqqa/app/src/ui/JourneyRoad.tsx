import { useT } from "./context";
import "./journey-road.css";

/** The whole trip in one line — ارفع ← نحلل ← جاهز ← الرئيسية — so the student always knows what comes next. */
export function JourneyRoad({ at }: { at: 0 | 1 | 2 | 3 }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const stops: [string, string][] = ar
    ? [["📤", "ارفع"], ["🧠", "بنحلل"], ["🎉", "جاهز"], ["🏠", "الرئيسية"]]
    : [["📤", "Upload"], ["🧠", "Analyse"], ["🎉", "Ready"], ["🏠", "Home"]];
  return (
    <ol className="jr" aria-label={ar ? "رحلتك" : "Your journey"}>
      {stops.map(([icon, label], n) => (
        <li key={label} data-state={n < at ? "done" : n === at ? "now" : "next"} aria-current={n === at ? "step" : undefined}>
          <span aria-hidden>{n < at ? "✓" : icon}</span><b>{label}</b>
        </li>
      ))}
    </ol>
  );
}
