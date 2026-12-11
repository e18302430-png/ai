/**
 * «ادخل بجوجل» inside the Android app. Google refuses to sign in inside a WebView
 * («disallowed_useragent»), so the app opens our own page in a real Chrome tab:
 *
 *   app ──Browser.open──▶ https://site/?app_login=<sha256(nonce)>  (Google's button, in Chrome)
 *   Chrome ──intent──▶ tawaqqa://login?cred=<Google ID token>       (back to the app)
 *   app ──signInWithIdToken(cred, nonce)──▶ Supabase
 *
 * The raw nonce never leaves the app, and Google bakes its hash into the token: a token caught on the
 * way back is useless to anyone else.
 */
import { Capacitor } from "@capacitor/core";
import { supabase } from "./supabase";
import { trackProblem } from "./track";

export const SITE = "https://tawaqqa.gaddedhaeg.com";
const KEY = "tw_app_login";

export async function sha256hex(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Only in an app build that carries the Browser plugin (older installs keep Google's in-page button). */
export function canNativeGoogle(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("Browser");
}

export async function startNativeGoogle(): Promise<void> {
  const raw = crypto.randomUUID() + crypto.randomUUID();
  localStorage.setItem(KEY, JSON.stringify({ raw, at: Date.now() }));
  const { Browser } = await import("@capacitor/browser");
  await Browser.open({ url: `${SITE}/?app_login=${await sha256hex(raw)}` });
}

/** tawaqqa://login?cred=… → the Google ID token, or null for any other link. */
export function credFromReturn(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "tawaqqa:" || u.hostname !== "login") return null;
    const c = u.searchParams.get("cred");
    return c && /^[\w-]+\.[\w-]+\.[\w-]+$/.test(c) ? c : null;
  } catch {
    return null;
  }
}

/** The app was opened by the link back from Chrome: finish the sign-in. */
export async function finishNativeGoogle(url: string): Promise<boolean> {
  const cred = credFromReturn(url);
  if (!cred || !supabase) return false;
  let raw = "";
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as { raw: string; at: number } | null;
    if (s && Date.now() - s.at < 15 * 60_000) raw = s.raw;
  } catch { /* ignore */ }
  localStorage.removeItem(KEY);
  void import("@capacitor/browser").then(({ Browser }) => Browser.close()).catch(() => {});
  if (!raw) {
    trackProblem("login_google", "signin", "app_nonce_missing");
    return false;
  }
  const { error } = await supabase.auth.signInWithIdToken({ provider: "google", token: cred, nonce: raw });
  if (error) trackProblem("login_google", "signin", `app: ${error.message}`);
  return !error;
}

/** In Chrome: the nonce hash the app asked us to sign in with (?app_login=…), or null. */
export function appLoginNonce(search = typeof location !== "undefined" ? location.search : ""): string | null {
  const n = new URLSearchParams(search).get("app_login");
  return n && /^[0-9a-f]{64}$/.test(n) ? n : null;
}

/** In Chrome: the link that hands the Google token back to the app. */
export function backToAppUrl(cred: string): string {
  return `intent://login?cred=${encodeURIComponent(cred)}#Intent;scheme=tawaqqa;package=app.tawaqqa.android;end`;
}
