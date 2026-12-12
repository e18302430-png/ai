import { useEffect, useState, type ReactNode } from "react";

/**
 * «يظهر كلمة كلمة»: a fresh AI answer is revealed word by word (≈1.5–3 s whatever its length), like a live
 * chat, instead of landing as one block. Older messages render instantly. Reduced-motion users get it at once.
 */
/** `render` draws the text (e.g. VisualText); the half-typed prefix goes through it too, so nothing jumps at the end. */
export function Typed({ text, live, render }: { text: string; live: boolean; render?: (t: string, done: boolean) => ReactNode }) {
  const words = text.split(/(\s+)/);
  const still = !live || (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  const [n, setN] = useState(still ? words.length : 0);
  useEffect(() => {
    if (n >= words.length) return;
    const step = Math.max(2, Math.ceil(words.length / 70));
    const t = setTimeout(() => setN((x) => Math.min(words.length, x + step)), 30);
    return () => clearTimeout(t);
  }, [n, words.length]);
  if (n >= words.length) return <>{render ? render(text, true) : text}</>;
  const part = words.slice(0, n).join("");
  return <>{render ? render(part, false) : part}<span className="typed-caret" aria-hidden>▍</span></>;
}
