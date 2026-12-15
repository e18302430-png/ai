/**
 * «📈 الزيارات ومشاكل الطلاب» — best-effort, invisible to the student: one «visit» per page per session,
 * and every problem they hit (failed request, app crash), so the admin sees what to fix.
 * Never throws, never slows the app, no personal content (just a random device id + page + error code).
 */
import { API_URL } from "./api";
import { accessToken, cloud } from "./supabase";
import { isChunkError, reloadOnce } from "./lazy";
import { inAppBrowser } from "./inApp";

const KEY = "tawaqqa.visitor";
// Came out of Instagram/TikTok's mini-browser through «افتح في Chrome»? Keep the same visitor id, so the
// admin sees one student who signed in (not an Instagram visitor who "failed" + a new Chrome visitor).
try {
  const q = new URLSearchParams(location.search);
  const vid = q.get("vid") ?? "";
  // Always adopt it (even if this browser had another id): otherwise a student who escaped and signed in
  // counts as a failed Instagram sign-in in the admin numbers.
  if (/^inapp_[a-z]+$/.test(q.get("from") ?? "") && /^[a-z0-9]{8,40}$/.test(vid)) localStorage.setItem(KEY, vid);
} catch { /* private mode */ }

export function visitor(): string {
  try {
    let v = localStorage.getItem(KEY);
    if (!v) { v = crypto.randomUUID().replace(/-/g, ""); localStorage.setItem(KEY, v); }
    return v;
  } catch {
    return "anon0000";
  }
}
// Our Android app is «app»; Instagram/Facebook/TikTok's built-in browsers are their own (Google sign-in is blocked there).
const device = () => {
  if ((window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()) return "app";
  const k = inAppBrowser();
  if (k) return `inapp_${k}`;
  // Opened from the home-screen icon («📲 نزّل التطبيق»).
  if (window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true) return "pwa";
  return /Mobi|Android|iPhone/i.test(navigator.userAgent) ? "mobile" : "desktop";
};

let sent = 0;
/** A parent's private link (/p/<token>) is a password: it never goes into analytics or error logs. */
export const scrubSecrets = (s: string) => s.replace(/(\/p\/|\/api\/parent\/)[A-Za-z0-9_%-]{16,}/g, "$1…");
async function send(body: Record<string, unknown>) {
  if (!cloud || sent > 60) return;
  sent++;
  try {
    const token = await accessToken().catch(() => null);
    void fetch(`${API_URL}/api/track`, { method: "POST", keepalive: true, headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: scrubSecrets(JSON.stringify({ ...body, visitor: visitor(), device: device() })) }).catch(() => {});
  } catch { /* analytics never break the app */ }
}

let here = "";
let lastBeat = 0;
/** «🟢 أونلاين دلوقتي»: a tiny ping once a minute while the app is on screen (never when hidden). */
async function beat() {
  if (!cloud || document.visibilityState !== "visible" || Date.now() - lastBeat < 50_000) return;
  lastBeat = Date.now();
  try {
    const token = await accessToken().catch(() => null);
    void fetch(`${API_URL}/api/track`, { method: "POST", keepalive: true, headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ kind: "ping", path: here, visitor: visitor(), device: device() }) }).catch(() => {});
  } catch { /* presence never breaks the app */ }
}
let beating = false;
function startPresence() {
  if (beating || typeof window === "undefined") return;
  beating = true;
  setInterval(() => void beat(), 60_000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") void beat(); });
}

const seen = new Set<string>();
/** Once per page per session (and keeps «أونلاين دلوقتي» showing the current page). */
export function trackVisit(path: string) {
  startPresence();
  if (here !== path) { here = path; if (seen.has(path)) { lastBeat = 0; void beat(); } }
  if (seen.has(path)) return;
  lastBeat = Date.now(); // the visit itself counts as this minute's ping
  seen.add(path);
  void send({ kind: "visit", path });
}

/** Limits the student reached, not errors (see trackProblem). */
export const WALLS = new Set(["quota_exceeded", "exam_blackout"]);
const IGNORE = new Set(["running", "aborted", "AbortError", "offline"]);
/** Browser noise that isn't a bug in the app (extensions, benign resize warnings, cross-origin scripts). */
const NOISE = /ResizeObserver loop|^Script error\.?$|chrome-extension:|moz-extension:|safari-extension:|webkit-masked-url|Non-Error promise rejection captured/i;
declare const __BUILD__: string;
/** The commit this code was built from (the server compares it with what's live). */
const BUILD = typeof __BUILD__ === "string" ? __BUILD__ : "dev";
const problems = new Map<string, number>();
/** A problem the student hit (at most 3 of the same code per session). */
export function trackProblem(code: string, where: string, message = "") {
  if (IGNORE.has(code)) return;
  if ((code === "js_error" || code === "render_error") && NOISE.test(message.split(" @ ")[0].split(" | ")[0].trim())) return;
  // «رصيدك خلص» / «وقت الامتحانات» = the product said no on purpose, not a bug: record the wall once per
  // session per screen (it's a sales lead for «موظف الاشتراكات»), never every time they press «اسأل» again.
  const once = WALLS.has(code);
  const k = once ? `${code}@${where}` : code;
  const n = (problems.get(k) ?? 0) + 1;
  problems.set(k, n);
  if (n > (once ? 1 : 3)) return;
  void send({ kind: "problem", code, path: where.slice(0, 120), detail: message ? { message: message.slice(0, 300), where, build: BUILD } : { where, build: BUILD } });
}

let installed = false;
/** App crashes → «js_error». */
export function installProblemTracking() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("error", (e) => {
    // Errors from scripts that aren't ours (extensions, injected ads) aren't our bug.
    if (e.filename && !e.filename.startsWith(location.origin)) return;
    // «Script error.» = a cross-origin script (Google sign-in, extensions): the browser hides it, it isn't ours.
    if (!e.filename && /^Script error\.?$/i.test(e.message || "")) return;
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

/** «🚪 ليه بيمشوا»: the reason a student gives for leaving the subscribe page (one per device, ever). */
const EXIT_KEY = "tawaqqa.exitAsked.v1";
const PAY_KEY = "tawaqqa.payStarted";
/** Asked already (ever), skipped this session, or they did start paying this session. */
export function exitAsked(): boolean { try { return !!localStorage.getItem(EXIT_KEY) || !!sessionStorage.getItem(EXIT_KEY) || !!sessionStorage.getItem(PAY_KEY); } catch { return true; } }
export function exitSkipped() { try { sessionStorage.setItem(EXIT_KEY, "1"); } catch { /* private mode */ } }
export function markPayStarted() { try { sessionStorage.setItem(PAY_KEY, "1"); } catch { /* private mode */ } }
export function trackExit(code: string, note = "") {
  try { localStorage.setItem(EXIT_KEY, code); } catch { /* private mode */ }
  void send({ kind: "exit", path: "checkout", code, detail: note.trim() ? { note: note.trim().slice(0, 280) } : undefined });
}

/**
 * Ch.35 «🧭 قمع كل ميزة»: three steps per feature — opened it, started (first real action), finished — once
 * per session each, so the admin sees where students drop out of every tool, not just the whole app.
 */
export type FeatureId = "session" | "qbank" | "tutor" | "cards" | "studio" | "scan" | "nextstep" | "mock";
export type FeatureStep = "open" | "start" | "done";
export function trackStep(feature: FeatureId, step: FeatureStep) {
  const path = `f_${feature}_${step}`;
  // Not trackVisit: a step is not a page, so «أونلاين دلوقتي» keeps showing the screen the student is on.
  if (seen.has(path)) return;
  seen.add(path);
  void send({ kind: "visit", path });
}
