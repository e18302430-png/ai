/**
 * «رجوع» that behaves like a real app: every screen, tab, tool or popup the student opens adds one
 * step to the browser/phone history, so the back button (browser, Android, swipe) goes back ONE step
 * inside توقّع instead of throwing the student out of the site.
 *
 * - Routes (App screens): pushRoute / replaceRoute, restored through the onRoute callback.
 * - Layers (a popup, a tab inside a subject, a tool): useBackLayer / useNavState. Back closes the top one.
 * - A guard entry under the first screen: back on «الرئيسية» asks «اضغط رجوع تاني للخروج» first, and back
 *   on any other first screen goes to «الرئيسية» instead of leaving.
 */
import { useCallback, useEffect, useRef, useState } from "react";

type NavState = { tq: "g" } | { tq: "r"; k: number } | { tq: "l"; id: number };

interface Handlers {
  /** Show the route saved under this key. */
  onRoute: (key: number) => void;
  /** Back pressed on the very first screen: moved home, warned «اضغط تاني للخروج», or really leave. */
  onGuard: () => "moved" | "warn" | "exit";
}

let handlers: Handlers | null = null;
let skip = 0;
const queue: (() => void)[] = [];
const layers: { id: number; close: () => void }[] = [];
let nextLayer = 1;

const state = (): NavState | null => {
  const s = window.history.state as NavState | null;
  return s && typeof s === "object" && "tq" in s ? s : null;
};
const deadLayer = (s: NavState | null) => s?.tq === "l" && !layers.some((l) => l.id === s.id);

/** Runs now, or right after the history step we are waiting for has landed. */
function whenSettled(fn: () => void) {
  if (skip > 0) queue.push(fn);
  else fn();
}

function onPop(e: PopStateEvent) {
  if (skip > 0) {
    skip--;
    if (skip === 0) queue.splice(0).forEach((fn) => fn());
    return;
  }
  const s = (e.state && typeof e.state === "object" && "tq" in e.state ? e.state : null) as NavState | null;
  // Back while a popup / tab / tool is open: close it, the screen under it stays.
  if (layers.length) {
    const top = layers.pop()!;
    top.close();
    return;
  }
  // A step left over from a popup that closed on its own (or a screen that is gone): step over it.
  if (s?.tq === "l") {
    window.history.back();
    return;
  }
  if (s?.tq === "r") return handlers?.onRoute(s.k);
  if (s?.tq === "g") {
    const what = handlers?.onGuard() ?? "exit";
    if (what === "exit") {
      skip++;
      window.history.back();
    }
  }
}

let installed = false;
/** Called once by App, with the first route's key. */
export function installNav(firstKey: number, h: Handlers) {
  handlers = h;
  if (installed) return;
  installed = true;
  const keepUrl = location.pathname + location.search + location.hash;
  window.history.replaceState({ tq: "g" } satisfies NavState, "", keepUrl);
  window.history.pushState({ tq: "r", k: firstKey } satisfies NavState, "", keepUrl);
  window.addEventListener("popstate", onPop);
}

export function setNavHandlers(h: Handlers) {
  handlers = h;
}

/** A new screen: one more step back. */
export function pushRoute(key: number) {
  whenSettled(() => {
    if (!installed) return;
    // The step on top is a popup that already closed: reuse it instead of leaving a dead step behind.
    if (deadLayer(state())) window.history.replaceState({ tq: "r", k: key } satisfies NavState, "");
    else window.history.pushState({ tq: "r", k: key } satisfies NavState, "");
  });
}

/** Same step, other screen (e.g. «جاري التحليل» → «جاهز!»): back never returns to the spinner. */
export function replaceRoute(key: number) {
  whenSettled(() => {
    if (!installed) return;
    window.history.replaceState({ tq: "r", k: key } satisfies NavState, "");
  });
}

/** Back once more, as if the student pressed it (Android hardware back, «← رجوع» buttons). */
export function goBack() {
  window.history.back();
}

/** Re-adds the first screen's step above the guard (after «اضغط تاني للخروج» or a jump home). */
export function reArm(key: number) {
  window.history.pushState({ tq: "r", k: key } satisfies NavState, "");
}

function openLayer(close: () => void): number {
  const id = nextLayer++;
  layers.push({ id, close });
  whenSettled(() => window.history.pushState({ tq: "l", id } satisfies NavState, ""));
  return id;
}

function dropLayer(id: number) {
  const i = layers.findIndex((l) => l.id === id);
  if (i < 0) return; // already closed by the back button
  layers.splice(i, 1);
  const s = state();
  // Closed with its own ✕ while still on top: take its step out, so the next back is a real one.
  if (s?.tq === "l" && s.id === id && skip === 0) {
    skip++;
    window.history.back();
  }
}

/** A popup / sheet: while `open`, back closes it (calls onClose) instead of leaving the screen. */
export function useBackLayer(open: boolean, onClose: (() => void) | undefined) {
  const ref = useRef(onClose);
  ref.current = onClose;
  useEffect(() => {
    if (!open || !ref.current) return;
    const id = openLayer(() => ref.current?.());
    return () => dropLayer(id);
  }, [open]);
}

/**
 * useState for a screen's inner pages (a subject's tabs, a tool from the tools list…): every change
 * is one step, and back returns to the previous value. active=false (the screen is hidden but stays
 * mounted) hands the back button over to whatever is shown instead.
 */
export function useNavState<T>(initial: T | (() => T), active = true): [T, (v: T) => void] {
  const [value, setValue] = useState(initial);
  const mine = useRef<number[]>([]);
  const prevs = useRef(new Map<number, T>());
  const current = useRef(value);
  current.current = value;
  const set = useCallback((v: T) => {
    if (Object.is(v, current.current)) return;
    // «← رجوع» inside the screen to the page it came from = the same as the back button.
    const top = mine.current[mine.current.length - 1];
    const topLive = top !== undefined && layers[layers.length - 1]?.id === top;
    if (topLive && Object.is(prevs.current.get(top), v)) {
      layers.pop()!.close();
      skip++;
      window.history.back();
      return;
    }
    const prev = current.current;
    const id = openLayer(() => {
      mine.current = mine.current.filter((x) => x !== id);
      prevs.current.delete(id);
      current.current = prev;
      setValue(prev);
    });
    prevs.current.set(id, prev);
    mine.current.push(id);
    current.current = v;
    setValue(v);
  }, []);
  // The screen is gone or hidden (another screen opened): its steps become dead and back steps over them.
  const forget = () => {
    for (const id of mine.current) {
      const i = layers.findIndex((l) => l.id === id);
      if (i >= 0) layers.splice(i, 1);
    }
    mine.current = [];
    prevs.current.clear();
  };
  useEffect(() => { if (!active) forget(); }, [active]);
  useEffect(() => forget, []);
  return [value, set];
}
