import { useEffect, useState } from "react";
import { inAppBrowser, openInBrowserUrl, type InAppKind } from "../lib/inApp";
import { trackVisit } from "../lib/track";

const NAME: Record<string, string> = { instagram: "إنستجرام", facebook: "فيسبوك", tiktok: "تيك توك", snapchat: "سناب شات", webview: "التطبيق ده" };
/** Where the «open in browser» menu lives, per app (iPhone). */
const MENU: Record<string, string> = {
  instagram: "دوس ⋯ فوق ← «افتح في متصفح خارجي»",
  facebook: "دوس ⋯ فوق ← «افتح في Safari»",
  tiktok: "دوس ⋯ فوق ← «افتح في المتصفح»",
  snapchat: "دوس ⋯ أو اسحب لفوق ← «افتح في Safari»",
  webview: "دوس ⋯ ← «افتح في المتصفح»",
};

/** The link opened in the real browser carries where it came from, so the admin sees who made it across. */
export function escapeHref(kind: InAppKind, href = location.href): string {
  const u = new URL(href);
  u.searchParams.set("from", `inapp_${kind ?? "webview"}`);
  return u.toString();
}

/**
 * Students tap the bio link inside Instagram/TikTok/Facebook — a mini-browser where Google sign-in is
 * blocked, the app can't be installed and files often fail to upload. Right at the top, before anything:
 * Android → one tap opens the same page in Chrome; iPhone → an arrow to the exact menu, plus «انسخ اللينك».
 */
export function InAppEscape() {
  const [kind] = useState(() => inAppBrowser());
  const [small, setSmall] = useState(() => { try { return sessionStorage.getItem("tw_inapp_small") === "1"; } catch { return false; } });
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (kind) trackVisit("inapp_banner"); }, [kind]);
  if (!kind) return null;
  const href = escapeHref(kind);
  const android = openInBrowserUrl(href);
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent);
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
    return (
      <div className="esc-strip" role="note">
        <span>🌐 الأحسن تفتح توقّع في {ios ? "Safari" : "Chrome"}</span>
        {android ? <a href={android} onClick={() => trackVisit("inapp_escape")}>افتح ←</a> : <button onClick={() => setSmall(false)}>إزاي؟</button>}
      </div>
    );
  }
  return (
    <div className="esc" role="dialog" aria-label="افتح في المتصفح">
      {!android && <div className="esc-arrow" aria-hidden>⬆</div>}
      <div className="esc-card">
        <b className="esc-title">👋 إنت فاتح توقّع من جوه {NAME[kind] ?? "تطبيق تاني"}</b>
        <span className="esc-sub">افتحه في {ios ? "Safari" : "Chrome"} عشان:</span>
        <ul className="esc-why">
          <li>✅ تدخل بجوجل في ثانية (جوه {NAME[kind] ?? "التطبيق"} جوجل بيرفض)</li>
          <li>✅ ترفع ملفاتك من غير ما تقف</li>
          <li>✅ تنزّل توقّع على شاشة موبايلك كتطبيق</li>
        </ul>
        {android ? (
          <a className="btn primary block esc-go" href={android} onClick={() => trackVisit("inapp_escape")}>🌐 افتح في Chrome</a>
        ) : (
          <>
            <div className="esc-steps"><b>{MENU[kind] ?? MENU.webview}</b></div>
            <button className="btn primary block" onClick={copy}>{copied ? "✅ اتنسخ — الصقه في Safari" : "📋 أو انسخ اللينك"}</button>
          </>
        )}
        <button className="esc-stay" onClick={minimize}>كمّل هنا (بالإيميل)</button>
      </div>
    </div>
  );
}
