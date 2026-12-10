import { lazy, type ComponentType } from "react";

/**
 * A new deploy replaces the app's files. A student whose page was opened before it still asks for
 * the old file names → «Failed to fetch dynamically imported module». We retry, then reload once
 * (never in a loop) so they quietly get the new version instead of a broken screen.
 */
const RELOAD_KEY = "tawaqqa.chunkReload";

export function isChunkError(e: unknown): boolean {
  const m = String((e as { message?: string })?.message ?? e ?? "");
  return /chunk_missing|dynamically imported module|Importing a module script failed|Failed to fetch dynamically|error loading dynamically|ChunkLoadError|Loading chunk|Unable to preload CSS|module script.*MIME/i.test(m);
}

/** Reload at most once every 30 seconds. Returns false if we just reloaded (so don't loop). */
export function reloadOnce(): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
    if (Date.now() - last < 30_000) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch { /* private mode: still reload once */ }
  location.reload();
  return true;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Every screen's loader, so they can all be fetched ahead of time (see `warmScreens`). */
const loaders: { load: () => Promise<unknown>; admin: boolean }[] = [];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyRetry<T extends ComponentType<any>>(load: () => Promise<{ default: T }>, opts: { admin?: boolean } = {}) {
  loaders.push({ load, admin: !!opts.admin });
  return lazy(async () => {
    for (let i = 0; ; i++) {
      try {
        const mod = await load();
        // An import that "succeeded" with nothing in it (old deploy's file gone) is a missing chunk too.
        if (!mod || !mod.default) throw new Error("chunk_missing");
        return mod;
      } catch (e) {
        if (i < 2 && navigator.onLine !== false) { await wait(600 * (i + 1)); continue; }
        // «reading 'X' of undefined» from `.then((m) => ({ default: m.X }))` = the module never arrived.
        const empty = e instanceof TypeError && /of undefined|reading '/.test(e.message);
        if ((isChunkError(e) || empty) && reloadOnce()) return new Promise<never>(() => {}); // the page is reloading
        throw e;
      }
    }
  });
}

/**
 * Fetch every screen quietly once the app is idle, two at a time. Then:
 *  - opening any page is instant (its code is already on the phone, no ~1 s download), and
 *  - a deploy can't break the open tab: the browser keeps modules it already loaded, so it never asks
 *    the server for a file the new deploy removed («حصلت لخبطة» / «reading 'default'»).
 * Skipped on «Data Saver» and 2G; admin screens only for admins.
 */
let warmed = false;
export function warmScreens(opts: { admin?: boolean } = {}) {
  if (warmed || typeof window === "undefined") return;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (conn?.saveData || /(^|-)2g$/.test(conn?.effectiveType ?? "")) return;
  warmed = true;
  const queue = loaders.filter((l) => opts.admin || !l.admin).map((l) => l.load);
  const idle = (fn: () => void) => ((window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 200)))(fn, { timeout: 2000 });
  const next = () => {
    const load = queue.shift();
    if (!load) return;
    idle(() => { void load().catch(() => {}).finally(next); });
  };
  next();
  next();
}
