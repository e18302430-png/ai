import { pushKey, pushSubscribe } from "./api";
import { inAppBrowser } from "./inApp";
import { trackVisit } from "./track";

/**
 * «🔔 إشعارات على الموبايل» (Web Push). Works in Chrome/Edge/Firefox on Android and computers, and on
 * iPhone only once توقّع is added to the home screen (iOS 16.4+). Not inside Instagram/TikTok browsers.
 */
export type PushState = "unsupported" | "ios_install" | "denied" | "off" | "on";
const DISMISS = "tawaqqa.push.later";

const standalone = () => matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

export async function pushState(): Promise<PushState> {
  if (typeof window === "undefined" || inAppBrowser()) return "unsupported";
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (ios && !standalone()) return "ios_install";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription().catch(() => null);
  return sub && Notification.permission === "granted" ? "on" : "off";
}

const b64ToBytes = (b64: string) => {
  const s = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

/** Asks the browser's permission (must be called from a tap) and registers this device. */
export async function enablePush(): Promise<"on" | "denied" | "failed"> {
  try {
    trackVisit("push_ask");
    const perm = await Notification.requestPermission();
    if (perm !== "granted") { trackVisit("push_denied"); return "denied"; }
    const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
    await navigator.serviceWorker.ready;
    const key = await pushKey();
    if (!key) return "failed";
    const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) }));
    await pushSubscribe(sub.toJSON());
    trackVisit("push_on");
    return "on";
  } catch {
    return "failed";
  }
}

export const pushLater = () => { try { localStorage.setItem(DISMISS, String(Date.now())); } catch { /* private mode */ } };
export const pushSnoozed = () => { try { return Date.now() - Number(localStorage.getItem(DISMISS) ?? 0) < 5 * 86_400_000; } catch { return false; } };
