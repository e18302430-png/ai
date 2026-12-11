/**
 * «📲 نزّل توقّع على موبايلك»: the site installs like an app — an icon on the home screen, full
 * screen, no store, no fees, and every update arrives the moment it's deployed.
 *
 * Android Chrome/Edge/Samsung give us a real install prompt (beforeinstallprompt) — one tap.
 * iPhone has no prompt: we show the two taps (Share → «إضافة إلى الشاشة الرئيسية») with an arrow
 * pointing at the Share button. Inside Instagram/TikTok/Facebook nothing can be installed: those
 * students first get «افتح في المتصفح» (ui/InAppEscape).
 */
import { useEffect, useState } from "react";
import { inAppBrowser } from "./inApp";
import { trackVisit } from "./track";

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

let deferred: PromptEvent | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const INSTALLED = "tw_installed";
const SNOOZE = "tw_install_snooze";

const native = () => !!(window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();

/** Opened from the home-screen icon (or the Android app). */
export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return native() || window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

/** Call once at startup: the install prompt fires early, before React mounts. */
export function initInstall() {
  if (typeof window === "undefined" || native()) return;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // our own button, at the right moment, instead of Chrome's mini-bar
    deferred = e as PromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    try { localStorage.setItem(INSTALLED, String(Date.now())); } catch { /* private mode */ }
    trackVisit("pwa_installed");
    emit();
  });
  if (isStandalone()) trackVisit("pwa_open");
  // Arrived from «افتح في Chrome/Safari» inside Instagram/TikTok/Facebook (ui/InAppEscape).
  const q = new URLSearchParams(location.search);
  if (/^inapp_[a-z]+$/.test(q.get("from") ?? "")) {
    trackVisit("inapp_arrived");
    q.delete("from");
    q.delete("vid");
    history.replaceState(history.state, "", location.pathname + (q.size ? `?${q}` : "") + location.hash);
  }
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", () => { void navigator.serviceWorker.register("/sw.js").catch(() => {}); });
  }
}

export type InstallWay = "prompt" | "ios" | "android" | null;

/** Pure: how this visitor can install, or null when they can't (or already did). */
export function installWay(env: { ua: string; standalone: boolean; inApp: boolean; hasPrompt: boolean; installedAt: number | null; now: number }): InstallWay {
  if (env.standalone || env.inApp) return null;
  if (env.hasPrompt) return "prompt";
  // Android fires the prompt only when it's not installed: a recent install means "it's already there".
  if (env.installedAt && env.now - env.installedAt < 30 * 86_400_000) return null;
  if (/iPhone|iPad|iPod/i.test(env.ua)) return "ios";
  if (/Android/i.test(env.ua)) return "android"; // a browser without the prompt (or it's coming): ⋮ → «تثبيت»
  return null; // desktop without a prompt: not worth a card
}

function currentWay(): InstallWay {
  let installedAt: number | null = null;
  try { installedAt = Number(localStorage.getItem(INSTALLED)) || null; } catch { /* ignore */ }
  return installWay({ ua: navigator.userAgent, standalone: isStandalone(), inApp: !!inAppBrowser(), hasPrompt: !!deferred, installedAt, now: Date.now() });
}

export function snoozed(): boolean {
  try { return Number(localStorage.getItem(SNOOZE) || 0) > Date.now(); } catch { return false; }
}
export function snooze(days = 10) {
  try { localStorage.setItem(SNOOZE, String(Date.now() + days * 86_400_000)); } catch { /* ignore */ }
  emit();
}

/** Android: the real one-tap install. Returns true when accepted. */
export async function promptInstall(): Promise<boolean> {
  const e = deferred;
  if (!e) return false;
  trackVisit("pwa_prompt");
  await e.prompt();
  const { outcome } = await e.userChoice.catch(() => ({ outcome: "dismissed" as const }));
  deferred = null;
  emit();
  return outcome === "accepted";
}

export function useInstall() {
  const [way, setWay] = useState<InstallWay>(() => (typeof window === "undefined" ? null : currentWay()));
  const [hidden, setHidden] = useState(() => snoozed());
  useEffect(() => {
    const f = () => { setWay(currentWay()); setHidden(snoozed()); };
    subs.add(f);
    f();
    return () => { subs.delete(f); };
  }, []);
  return { way, hidden };
}
