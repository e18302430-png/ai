import { lazy, type ComponentType } from "react";

/**
 * A new deploy replaces the app's files. A student whose page was opened before it still asks for
 * the old file names → «Failed to fetch dynamically imported module». We retry, then reload once
 * (never in a loop) so they quietly get the new version instead of a broken screen.
 */
const RELOAD_KEY = "tawaqqa.chunkReload";

export function isChunkError(e: unknown): boolean {
  const m = String((e as { message?: string })?.message ?? e ?? "");
  return /dynamically imported module|Importing a module script failed|Failed to fetch dynamically|error loading dynamically|ChunkLoadError|Loading chunk|Unable to preload CSS|module script.*MIME/i.test(m);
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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyRetry<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(async () => {
    for (let i = 0; ; i++) {
      try {
        return await load();
      } catch (e) {
        if (i < 2 && navigator.onLine !== false) { await wait(600 * (i + 1)); continue; }
        if (isChunkError(e) && reloadOnce()) return new Promise<never>(() => {}); // the page is reloading
        throw e;
      }
    }
  });
}
