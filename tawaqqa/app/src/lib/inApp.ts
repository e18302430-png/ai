/**
 * Opened from inside Instagram / Facebook / TikTok / Snapchat / Messenger (their built-in browser)?
 * Google blocks its sign-in there («disallowed_useragent»), so those students need email or a real browser.
 * Our own Android app (Capacitor) is NOT an in-app browser.
 */
export type InAppKind = "instagram" | "facebook" | "tiktok" | "snapchat" | "webview" | null;

export function inAppBrowser(ua = typeof navigator !== "undefined" ? navigator.userAgent : "", native = isNative()): InAppKind {
  if (native) return null;
  if (/Instagram/i.test(ua)) return "instagram";
  if (/FBAN|FBAV|FB_IAB|FBIOS|Messenger/i.test(ua)) return "facebook";
  if (/musical_ly|BytedanceWebview|TikTok|trill/i.test(ua)) return "tiktok";
  if (/Snapchat/i.test(ua)) return "snapchat";
  if (/; wv\)/.test(ua)) return "webview";
  return null;
}

function isNative(): boolean {
  return !!(typeof window !== "undefined" && (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.());
}

/** Android: open this page in Chrome (or the default browser) from inside the in-app browser. */
export function openInBrowserUrl(href = location.href, ua = navigator.userAgent): string | null {
  if (!/Android/i.test(ua)) return null;
  const u = new URL(href);
  // package=Chrome: Instagram/TikTok open it directly instead of showing a chooser (or refusing a bare intent).
  // No Chrome → the fallback URL just reloads here, where email sign-in still works.
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;package=com.android.chrome;action=android.intent.action.VIEW;S.browser_fallback_url=${encodeURIComponent(href)};end`;
}
