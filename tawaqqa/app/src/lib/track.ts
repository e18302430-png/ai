/**
 * «📈 الزيارات ومشاكل الطلاب» — best-effort, invisible to the student: one «visit» per page per session,
 * and every problem they hit (failed request, app crash), so the admin sees what to fix.
 * Never throws, never slows the app, no personal content (just a random device id + page + error code).
 */
import { API_URL } from "./api";
import { accessToken, cloud } from "./supabase";
import { isChunkError, reloadOnce } from "./lazy";

const KEY = "tawaqqa.visitor";
function visitor(): string {
  try {
    let v = localStorage.getItem(KEY);
    if (!v) { v = crypto.randomUUID().replace(/-/g, ""); localStorage.setItem(KEY, v); }
    return v;
  } catch {
    return "anon0000";
  }
}
const device = () => (/Capacitor|; wv\)/.test(navigator.userAgent) || (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() ? "app" : /Mobi|Android|iPhone/i.test(navigator.userAgent) ? "mobile" : "desktop");

let sent = 0;
async function send(body: Record<string, unknown>) {
  if (!cloud || sent > 60) return;
  sent++;
  try {
    const token = await accessToken().catch(() => null);
    void fetch(`${API_URL}/api/track`, { method: "POST", keepalive: true, headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ ...body, visitor: visitor(), device: device() }) }).catch(() => {});
  } catch { /* analytics never break the app */ }
}

const seen = new Set<string>();
/** Once per page per session. */
export function trackVisit(path: string) {
  if (seen.has(path)) return;
  seen.add(path);
  void send({ kind: "visit", path });
}

const IGNORE = new Set(["running", "aborted", "AbortError", "offline"]);
/** Browser noise that isn't a bug in the app (extensions, benign resize warnings, cross-origin scripts). */
const NOISE = /ResizeObserver loop|^Script error\.?$|chrome-extension:|moz-extension:|safari-extension:|webkit-masked-url|Non-Error promise rejection captured/i;
const problems = new Map<string, number>();
/** A problem the student hit (at most 3 of the same code per session). */
export function trackProblem(code: string, where: string, message = "") {
  if (IGNORE.has(code)) return;
  if (code === "js_error" && NOISE.test(message)) return;
  const n = (problems.get(code) ?? 0) + 1;
  problems.set(code, n);
  if (n > 3) return;
  void send({ kind: "problem", code, path: where.slice(0, 120), detail: message ? { message: message.slice(0, 300), where } : { where } });
}

let installed = false;
/** App crashes → «js_error». */
export function installProblemTracking() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("error", (e) => {
    // Errors from scripts that aren't ours (extensions, injected ads) aren't our bug.
    if (e.filename && !e.filename.startsWith(location.origin)) return;
    if (isChunkError(e.error ?? e.message) && reloadOnce()) return;
    trackProblem("js_error", location.pathname, `${e.message} @ ${(e.filename || "").split("/").pop()}:${e.lineno}`);
  });
  window.addEventListener("unhandledrejection", (e) => {
    const r = e.reason as { name?: string; message?: string; code?: string } | undefined;
    if (r?.name === "AbortError" || r?.name === "ApiError") return; // API errors are reported where they happen
    if (isChunkError(r) && reloadOnce()) return;
    trackProblem("js_error", location.pathname, String(r?.message ?? r ?? "unhandled"));
  });
}
