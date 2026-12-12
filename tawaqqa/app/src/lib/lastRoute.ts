/**
 * A reload (pull-to-refresh, the phone killing the tab, Instagram's browser) used to drop the student on
 * «الرئيسية» even when they were deep inside a subject. The screen they were on is kept for this tab only
 * (sessionStorage) and only for screens that are safe to reopen: never «جاري التحليل», the upload form,
 * or anything carrying a file or a draft. Pure helpers + tiny storage wrappers — tested in lastRoute.test.ts.
 */
export type SavedRoute = { name: "result"; id: string; tab?: string } | { name: (typeof SIMPLE)[number] };

const SIMPLE = ["schedule", "plan", "progress", "settings", "checkout", "lectures", "bank", "suggestions"] as const;
export const LAST_ROUTE_KEY = "tawaqqa.lastRoute";
/** Older than this, a reload starts fresh on «الرئيسية». */
export const LAST_ROUTE_MAX_MS = 6 * 3_600_000;

/** The part of a route worth restoring, or null (home and everything unsafe). */
export function restorable(r: { name: string; id?: unknown; tab?: unknown }): SavedRoute | null {
  if (r.name === "result" && typeof r.id === "string" && r.id) return { name: "result", id: r.id, ...(typeof r.tab === "string" && r.tab ? { tab: r.tab } : {}) };
  return (SIMPLE as readonly string[]).includes(r.name) ? ({ name: r.name } as SavedRoute) : null;
}

/** Parses what was stored; anything odd, foreign or stale → null. */
export function parseSaved(raw: string | null, now = Date.now()): SavedRoute | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { r?: { name: string; id?: unknown; tab?: unknown }; at?: number };
    if (!v?.r || typeof v.at !== "number" || now - v.at > LAST_ROUTE_MAX_MS || v.at > now + 60_000) return null;
    return restorable(v.r);
  } catch { return null; }
}

export function rememberRoute(r: { name: string; id?: unknown; tab?: unknown }) {
  try {
    const keep = restorable(r);
    if (keep) sessionStorage.setItem(LAST_ROUTE_KEY, JSON.stringify({ r: keep, at: Date.now() }));
    else sessionStorage.removeItem(LAST_ROUTE_KEY);
  } catch { /* private mode: a reload goes home, as before */ }
}

/** The tab inside the open subject (tabs are not routes), so a reload reopens the same tab. */
export function rememberTab(id: string, tab: string) {
  try {
    const cur = parseSaved(sessionStorage.getItem(LAST_ROUTE_KEY));
    if (cur?.name === "result" && cur.id === id) sessionStorage.setItem(LAST_ROUTE_KEY, JSON.stringify({ r: { ...cur, tab }, at: Date.now() }));
  } catch { /* ignore */ }
}

export function savedRoute(): SavedRoute | null {
  try { return parseSaved(sessionStorage.getItem(LAST_ROUTE_KEY)); } catch { return null; }
}

/** Signed out: the next person on this phone starts on «الرئيسية», not on someone's checkout or settings. */
export function forgetRoute() {
  try { sessionStorage.removeItem(LAST_ROUTE_KEY); } catch { /* ignore */ }
}
