import { useT } from "./context";
import { BADGE, SHOW_SLOGANS, TAGLINE, useSlogan } from "../lib/slogans";

/**
 * A bold Egyptian slogan, shown prominently at entry to bond students to توقّع.
 * `variant="hero"` = the big signature tagline on the sign-in screen.
 * `variant="banner"` = a compact rotating slogan on top of Home (every visit).
 * Honest by construction (see lib/slogans.ts) — no grade promises.
 */
export function SloganHero({ variant = "banner" }: { variant?: "hero" | "banner" }) {
  const { lang } = useT();
  const rotating = useSlogan();
  if (!SHOW_SLOGANS) return null;
  const line = variant === "hero" ? TAGLINE : rotating;
  const text = lang === "ar" ? line.ar : line.en;

  if (variant === "hero") {
    return (
      <div className="slogan-hero" dir={lang === "ar" ? "rtl" : "ltr"}>
        <span className="slogan-badge">{lang === "ar" ? BADGE.ar : BADGE.en}</span>
        <span className="slogan-hero-text">{text}</span>
      </div>
    );
  }
  return (
    <div className="slogan-banner" role="note" dir={lang === "ar" ? "rtl" : "ltr"}>
      <span aria-hidden>✨</span>
      <b>{text}</b>
    </div>
  );
}
