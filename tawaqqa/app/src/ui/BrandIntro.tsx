import { useEffect, useRef, useState } from "react";
import { Particles, type Bar } from "../screens/landing/Particles";
import { INTRO_KEY } from "../lib/intro";
import { brandRise, brandSting } from "../lib/brandSound";
import { useT } from "./context";
import "./brand-intro.css";

/** The splash never scrolls: the word stays a word. */
const STILL = { current: 0 };
/** Stable empty list: a new [] each render would restart the animation. */
const NO_BARS: Bar[] = [];

export function BrandIntro({ onDone }: { onDone: () => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const [stage, setStage] = useState<"gather" | "locked" | "leaving">("gather");
  const done = useRef(false);
  useEffect(() => { void brandRise(); }, []);

  const finish = () => {
    if (done.current) return;
    done.current = true;
    // A tap/key to skip is a user gesture: the one moment every browser lets the sting play for sure.
    brandSting();
    try { sessionStorage.setItem(INTRO_KEY, "1"); } catch { /* plays again next time */ }
    setStage("leaving");
    window.setTimeout(onDone, 750);
  };

  useEffect(() => {
    if (stage !== "locked") return;
    const t = window.setTimeout(finish, 1500);
    return () => clearTimeout(t);
  }, [stage]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const skip = () => finish();
    addEventListener("keydown", skip);
    return () => removeEventListener("keydown", skip);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={`bi bi-${stage}`} role="presentation" onClick={finish}>
      <div className="bi-glow" aria-hidden />
      <Particles word={ar ? "توقّع" : "Tawaqqa"} bars={NO_BARS} progress={STILL} dir={ar ? "rtl" : "ltr"} center={0.44} onLock={() => { brandSting(); setStage((s) => (s === "gather" ? "locked" : s)); }} />
      <p className="bi-line">{ar ? "اعرف تبدأ منين." : "Know where to start."}</p>
      <span className="bi-skip">{ar ? "اضغط في أي مكان للتخطي" : "Tap anywhere to skip"}</span>
    </div>
  );
}
