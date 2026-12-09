import { useEffect, useRef, useState } from "react";
import { Particles, type Bar } from "../screens/landing/Particles";
import { INTRO_KEY } from "../lib/intro";
import { useT } from "./context";
import "./brand-intro.css";

/** The splash never scrolls: the word stays a word. */
const STILL = { current: 0 };
/** Stable empty list: a new [] each render would restart the animation. */
const NO_BARS: Bar[] = [];

/**
 * Opening sound. Browsers only let a page start sound by itself when they trust the site
 * (desktop Chrome after a few visits); otherwise sound waits for the first touch, click or key.
 * So we try at once, and if the browser says no, the brand sting plays on the first gesture,
 * with no "turn sound on" button in the student's way.
 */
function useIntroSound() {
  const rise = useRef<HTMLAudioElement | null>(null);
  const lock = useRef<HTMLAudioElement | null>(null);
  const blocked = useRef(false);
  const locked = useRef(false);

  useEffect(() => {
    const mk = (src: string, vol: number) => { const a = new Audio(src); a.preload = "auto"; a.volume = vol; return a; };
    rise.current = mk("/sfx/intro-rise.mp3", 0.5);
    lock.current = mk("/sfx/intro-lock.mp3", 0.75);
    rise.current.play().catch(() => { blocked.current = true; });
    const unlock = () => {
      if (!blocked.current) return;
      blocked.current = false;
      locked.current = true;
      rise.current?.pause();
      // The first touch: play the sting (it also lifts the curtain), so the sound is never lost.
      void lock.current?.play().catch(() => { /* the device is on silent or refuses: stay quiet */ });
    };
    const opts = { capture: true, once: true } as const;
    addEventListener("pointerdown", unlock, opts);
    addEventListener("touchstart", unlock, opts);
    addEventListener("keydown", unlock, opts);
    return () => {
      removeEventListener("pointerdown", unlock, opts);
      removeEventListener("touchstart", unlock, opts);
      removeEventListener("keydown", unlock, opts);
    };
  }, []);

  /** Called the moment the word locks in. */
  return () => {
    if (locked.current) return;
    locked.current = true;
    rise.current?.pause();
    lock.current?.play().then(() => { blocked.current = false; }).catch(() => { blocked.current = true; });
  };
}

/**
 * «توقّع» opening: particles gather slowly into the brand word, it locks in with a shockwave,
 * the promise appears under it, then the curtain lifts onto the student's own page.
 * Tap or any key skips it.
 */
export function BrandIntro({ onDone }: { onDone: () => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const [stage, setStage] = useState<"gather" | "locked" | "leaving">("gather");
  const done = useRef(false);
  const playLock = useIntroSound();

  const finish = () => {
    if (done.current) return;
    done.current = true;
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
      <Particles word={ar ? "توقّع" : "Tawaqqa"} bars={NO_BARS} progress={STILL} dir={ar ? "rtl" : "ltr"} center={0.44} onLock={() => { playLock(); setStage((s) => (s === "gather" ? "locked" : s)); }} />
      <p className="bi-line">{ar ? "اعرف تبدأ منين." : "Know where to start."}</p>
      <span className="bi-skip">{ar ? "اضغط في أي مكان للتخطي" : "Tap anywhere to skip"}</span>
    </div>
  );
}
