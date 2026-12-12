import { useEffect, useState } from "react";
import { MODE_TITLE, leftText, type ExamClock } from "../lib/examClock";
import { useT } from "./context";

/** Ticks faster when it matters: every second on exam night/morning, every 30 s otherwise. */
export function useNow(fast: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), fast ? 1000 : 30_000);
    return () => window.clearInterval(id);
  }, [fast]);
  return now;
}

/**
 * «⏱️ ساعة الامتحان»: the one strip on top of Home — which mode the student is in, for which subject,
 * and how long is left. Every card under it follows the same clock (lib/examClock.ts).
 */
export function ExamClockBar({ clock, onSchedule }: { clock: ExamClock; onSchedule: () => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const m = MODE_TITLE[clock.mode];
  if (clock.mode === "none") {
    return (
      <button type="button" className="ecb ecb-none" onClick={onSchedule}>
        <span aria-hidden>{m.icon}</span>
        <span><b>{ar ? "امتحانك إمتى؟" : "When's your exam?"}</b><small>{ar ? "حط الميعاد، وكل حاجة هنا هتترتب عليه" : "Add the date and everything here follows it"}</small></span>
        <span className="ecb-go" aria-hidden>←</span>
      </button>
    );
  }
  const subject = clock.exam?.subject;
  const sub =
    clock.mode === "during" ? (ar ? "قفل الموبايل وركّز 💪 إحنا مستنيينك بعده" : "Phone away, focus. We'll be here after.")
    : clock.mode === "after" ? (clock.next ? (ar ? `اللي بعده: ${clock.next.subject} · ${leftText(clock.next.at - Date.now())}` : `Next: ${clock.next.subject}`) : (ar ? "مفيش امتحانات تانية متسجلة" : "No more exams saved"))
    : (ar ? leftText(clock.msLeft) : leftText(clock.msLeft, "en"));
  return (
    <section className={`ecb ecb-${clock.mode}`} role="status" aria-live="polite">
      <span className="ecb-icon" aria-hidden>{m.icon}</span>
      <span className="ecb-txt">
        <small>{ar ? m.ar : m.en}{subject && clock.mode !== "during" ? ` · ${subject}` : ""}</small>
        <b>{sub}</b>
      </span>
    </section>
  );
}
