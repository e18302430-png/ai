import { useEffect, useState } from "react";

/**
 * «يظهر كلمة كلمة»: a fresh AI answer is revealed word by word (≈1.5–3 s whatever its length), like a live
 * chat, instead of landing as one block. Older messages render instantly. Reduced-motion users get it at once.
 */
export function Typed({ text, live }: { text: string; live: boolean }) {
  const words = text.split(/(\s+)/);
  const still = !live || (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  const [n, setN] = useState(still ? words.length : 0);
  useEffect(() => {
    if (n >= words.length) return;
    const step = Math.max(2, Math.ceil(words.length / 70));
    const t = setTimeout(() => setN((x) => Math.min(words.length, x + step)), 30);
    return () => clearTimeout(t);
  }, [n, words.length]);
  if (n >= words.length) return <>{text}</>;
  return <>{words.slice(0, n).join("")}<span className="typed-caret" aria-hidden>▍</span></>;
}
