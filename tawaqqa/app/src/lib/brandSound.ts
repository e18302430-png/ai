/**
 * The «توقّع» brand sound: a soft rise while the particles gather, a sting when the word locks.
 *
 * Browsers only let a page start sound by itself when they already trust the site (desktop
 * Chrome after a few visits). Everywhere else, sound must wait for the first touch, click or
 * key. So we try at once; if the browser refuses, the sting waits for the student's first
 * gesture anywhere on the page (a scroll touch counts), with no "turn sound on" button.
 */
let rise: HTMLAudioElement | null = null;
let lock: HTMLAudioElement | null = null;
let stungAt = 0;
let pending = false;
let armed = false;
let lockedIn = false;

function load() {
  if (rise || typeof Audio === "undefined") return;
  const mk = (src: string, vol: number) => { const a = new Audio(src); a.preload = "auto"; a.volume = vol; return a; };
  rise = mk("/sfx/intro-rise.mp3", 0.7);
  lock = mk("/sfx/intro-lock.mp3", 0.9);
}

const EVENTS = ["pointerdown", "touchstart", "keydown", "click"] as const;
function onGesture() {
  if (!pending) return;
  pending = false;
  disarm();
  if (lockedIn) playSting();
  else rise?.play().catch(() => { /* silent mode or refused */ });
}
function arm() {
  if (armed) return;
  armed = true;
  for (const e of EVENTS) addEventListener(e, onGesture, { capture: true, passive: true });
}
function disarm() {
  armed = false;
  for (const e of EVENTS) removeEventListener(e, onGesture, { capture: true });
}

function playSting() {
  if (!lock) return;
  stungAt = Date.now();
  rise?.pause();
  lock.currentTime = 0;
  lock.play().catch(() => {
    // Still refused (no gesture yet): wait for the first one.
    stungAt = 0;
    pending = true;
    arm();
  });
}

/**
 * Particles start gathering. Resolves true when the sound really started (autoplay allowed or
 * called inside a touch/click handler), false when the browser refused.
 */
export function brandRise(): Promise<boolean> {
  load();
  if (!rise) return Promise.resolve(false);
  if (!rise.paused) return Promise.resolve(true);
  rise.currentTime = 0;
  return rise.play().then(() => { pending = false; return true; }, () => { pending = true; arm(); return false; });
}

/** The word locked in. Plays at most once per page load. */
export function brandSting(): void {
  load();
  lockedIn = true;
  if (stungAt) return;
  playSting();
}
