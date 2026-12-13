import { peekStudyDraft } from "../screens/TutorStart";
import { useEffect, useRef, useState } from "react";
import { savedExamAt } from "../lib/hoursPlan";
import { inAppBrowser, openInBrowserUrl, type InAppKind } from "../lib/inApp";
import { trackVisit, visitor } from "../lib/track";

const NAME: Record<string, string> = { instagram: "إنستجرام", facebook: "فيسبوك", tiktok: "تيك توك", snapchat: "سناب شات", webview: "التطبيق ده" };
/** The exact words of the «open in browser» item in each app's ⋯ menu. */
export const ITEM: Record<string, string> = {
  instagram: "Open in external browser",
  facebook: "Open in external browser",
  tiktok: "Open in browser",
  snapchat: "Open in Safari",
  webview: "Open in browser",
};

/** The link opened in the real browser carries where it came from, so the admin sees who made it across. */
export function escapeHref(kind: InAppKind, href = location.href): string {
  const u = new URL(href);
  u.searchParams.set("from", `inapp_${kind ?? "webview"}`);
  u.searchParams.set("vid", visitor());
  // Chrome opens on the landing again: reopen the sign-in sheet there instead of making them find «ابدأ» twice.
  u.searchParams.set("signin", "1");
  // The hours picked inside Instagram/TikTok live in that app's storage: carry them to Chrome.
  const at = savedExamAt();
  if (at && !u.searchParams.get("h")) u.searchParams.set("h", String(Math.ceil((at - Date.now()) / 3_600_000)));
  // A lesson tried before sign-up: Chrome doesn't share Instagram's storage, so it travels in the link.
  const study = peekStudyDraft();
  if (study) u.searchParams.set("study", `${study.subject.replace(/\|/g, " ")}|${study.lesson.replace(/\|/g, " ")}`);
  return u.toString();
}

/** iPhone: links that jump straight out of the in-app browser into Chrome (if installed) or Safari (iOS 17+). */
export function iosBrowserLinks(href: string): { chrome: string; safari: string } {
  return { chrome: href.replace(/^https:/, "googlechromes:").replace(/^http:/, "googlechrome:"), safari: `x-safari-${href}` };
}

const ChromeLogo = () => (
  <svg viewBox="0 0 48 48" width="26" height="26" aria-hidden>
    <circle cx="24" cy="24" r="22" fill="#fff" />
    <path d="M24 2a22 22 0 0 1 19.05 11H24a11 11 0 0 0-9.53 5.5L8.9 8.98A21.94 21.94 0 0 1 24 2z" fill="#EA4335" />
    <path d="M43.05 13A22 22 0 0 1 26.2 45.9l9.33-16.4A11 11 0 0 0 35 18.5l8.05-5.5z" fill="#FBBC05" />
    <path d="M26.2 45.9A22 22 0 0 1 8.9 8.98l5.57 9.52A11 11 0 0 0 24 35a11 11 0 0 0 11.53-5.5z" fill="#34A853" />
    <circle cx="24" cy="24" r="8.5" fill="#4285F4" stroke="#fff" strokeWidth="3" />
  </svg>
);
const SafariLogo = () => (
  <svg viewBox="0 0 48 48" width="26" height="26" aria-hidden>
    <circle cx="24" cy="24" r="22" fill="#fff" />
    <circle cx="24" cy="24" r="19" fill="#1E90FF" />
    <path d="M24 24 33 15l-6 12z" fill="#FF3B30" />
    <path d="M24 24 15 33l6-12z" fill="#fff" />
    <circle cx="24" cy="24" r="2" fill="#fff" />
  </svg>
);

/**
 * A tiny looping movie of exactly what to tap: a hand goes to ⋯ at the top, the app's menu slides up,
 * and the hand taps «Open in browser» (in the app's own English words, as students see them).
 */
function TapMovie({ kind }: { kind: string }) {
  return (
    <div className="esc-movie" aria-label={`دوس ⋯ فوق، وبعدين ${ITEM[kind] ?? ITEM.webview}`}>
      <div className="esc-mphone">
        <div className="esc-mbar"><span className="esc-mx">✕</span><span className="esc-murl">tawaqqa…</span><span className="esc-mdots">⋯</span></div>
        <div className="esc-mbody" />
        <div className="esc-mmenu">
          <span>Copy link</span>
          <span className="esc-mhit">{ITEM[kind] ?? ITEM.webview}</span>
          <span>Share</span>
        </div>
        <span className="esc-mhand" aria-hidden>👆</span>
      </div>
      <ol className="esc-msteps">
        <li><b>١</b> دوس <b className="esc-dots">⋯</b> اللي فوق</li>
        <li><b>٢</b> اختار <b dir="ltr">«{ITEM[kind] ?? ITEM.webview}»</b></li>
      </ol>
    </div>
  );
}

/**
 * Students tap the bio link inside Instagram/TikTok/Facebook — a mini-browser where Google sign-in is
 * blocked, the app can't be installed and files often fail to upload. Right at the top, before anything:
 * Android → one tap opens Chrome. iPhone → «Chrome» and «Safari» buttons that jump straight out; if the
 * phone doesn't move within a second and a half, a little movie shows the two taps in the app's own menu.
 */
export function InAppEscape({ startSmall = false }: { startSmall?: boolean } = {}) {
  const [kind] = useState(() => inAppBrowser());
  const [small, setSmall] = useState(() => { if (startSmall) return true; try { return sessionStorage.getItem("tw_inapp_small") === "1"; } catch { return false; } });
  const [movie, setMovie] = useState(false);
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => { if (kind) trackVisit("inapp_banner"); }, [kind]);
  useEffect(() => {
    // Left the page (Chrome/Safari opened)? Then the fallback movie isn't needed.
    const gone = () => { if (document.visibilityState === "hidden") window.clearTimeout(timer.current); };
    document.addEventListener("visibilitychange", gone);
    return () => { document.removeEventListener("visibilitychange", gone); window.clearTimeout(timer.current); };
  }, []);
  if (!kind) return null;
  const href = escapeHref(kind);
  const android = openInBrowserUrl(href);
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  const links = iosBrowserLinks(href);
  const jump = (which: "chrome" | "safari") => {
    trackVisit(`inapp_escape_${which}`);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { if (document.visibilityState === "visible") { setMovie(true); trackVisit("inapp_movie"); } }, 1500);
    location.href = links[which];
  };
  const copy = async () => {
    trackVisit("inapp_copy");
    try { await navigator.clipboard.writeText(href); } catch {
      const t = document.createElement("textarea"); t.value = href; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); } catch { /* ignore */ } t.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 4000);
  };
  const minimize = () => { setSmall(true); try { sessionStorage.setItem("tw_inapp_small", "1"); } catch { /* ignore */ } };

  if (small) {
    // One big bar, one tap: straight to Chrome (Android) or Safari (iPhone). If the phone doesn't move,
    // the full card opens with the «where to tap» movie.
    const go = () => {
      if (android) { trackVisit("inapp_escape"); location.href = android; return; }
      trackVisit("inapp_escape_safari");
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => { if (document.visibilityState === "visible") { setSmall(false); setMovie(true); trackVisit("inapp_movie"); } }, 1500);
      location.href = links.safari;
    };
    return (
      <div className="esc-strip" role="note">
        <span className="esc-strip-txt"><b>جوه {NAME[kind] ?? "التطبيق"} توقّع أبطأ</b><small>وجوجل مش بيدخّلك. افتحه برّه في ثانية ←</small></span>
        <button className="esc-strip-go" onClick={go}>{android ? <ChromeLogo /> : <SafariLogo />}<span>افتح في {android ? "Chrome" : "Safari"}</span></button>
      </div>
    );
  }
  return (
    <div className="esc" role="dialog" aria-label="افتح في المتصفح">
      <div className="esc-card">
        <b className="esc-title">👋 إنت فاتح توقّع من جوه {NAME[kind] ?? "تطبيق تاني"}</b>
        <span className="esc-sub">افتحه في Chrome أو Safari عشان:</span>
        <ul className="esc-why">
          <li>✅ تدخل بجوجل في ثانية (جوه {NAME[kind] ?? "التطبيق"} جوجل بيرفض)</li>
          <li>✅ ترفع ملفاتك من غير ما تقف</li>
          <li>✅ تنزّل توقّع على شاشة موبايلك كتطبيق</li>
        </ul>
        {android ? (
          <a className="btn block esc-go esc-chrome" href={android} onClick={() => trackVisit("inapp_escape")}><ChromeLogo /> افتح في Chrome</a>
        ) : (
          <>
            <div className="esc-pick">
              <button className="esc-go esc-chrome" onClick={() => jump("chrome")}><ChromeLogo /><span>Chrome</span></button>
              <button className="esc-go esc-safari" onClick={() => jump("safari")}><SafariLogo /><span>Safari</span></button>
            </div>
            <span className="esc-hint">دوس على المتصفح اللي عندك 👆</span>
            {movie || !ios ? <TapMovie kind={kind} /> : <button className="esc-how" onClick={() => setMovie(true)}>مافتحش؟ وريني أدوس فين ↓</button>}
            {movie && <button className="esc-how" onClick={copy}>{copied ? "✅ اتنسخ — افتح Chrome أو Safari والصقه فوق" : "📋 أو انسخ اللينك والصقه في المتصفح"}</button>}
          </>
        )}
        <button className="esc-stay" onClick={minimize}>كمّل هنا (بالإيميل)</button>
      </div>
    </div>
  );
}
