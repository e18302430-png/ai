import { useEffect, useRef, useState } from "react";

export const prefersReduced = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const coarse = () => typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;

/** Remotion-style interpolate: maps `x` from [a,b] onto [c,d], clamped, with an optional easing. */
export function interpolate(x: number, [a, b]: [number, number], [c, d]: [number, number], ease: (t: number) => number = (t) => t) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return c + (d - c) * ease(t);
}
export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** Spring-ish overshoot, like Remotion's spring() with low damping. */
export const springy = (t: number) => 1 - Math.cos(t * Math.PI * 2.4) * Math.exp(-6 * t);

/**
 * A tiny video clock: frame counter at `fps`, play / pause / seek, loops.
 * Pauses itself while off-screen so it never burns battery in the background.
 */
export function useTimeline(total: number, fps = 30) {
  const reduced = prefersReduced();
  const [frame, setFrame] = useState(reduced ? total - 1 : 0);
  const [playing, setPlaying] = useState(!reduced);
  const [visible, setVisible] = useState(true);
  const ref = useRef<HTMLDivElement>(null);
  const frameRef = useRef(frame);
  useEffect(() => { frameRef.current = frame; }, [frame]);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || !visible) return;
    let raf = 0;
    let last = performance.now();
    let acc = frameRef.current;
    const tick = (now: number) => {
      acc += ((now - last) / 1000) * fps;
      last = now;
      if (acc >= total) acc = 0;
      setFrame(Math.floor(acc));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, visible, total, fps]);

  const seek = (f: number) => setFrame(Math.max(0, Math.min(total - 1, Math.round(f))));
  return { ref, frame, playing, setPlaying, seek, total, fps };
}

/** Sets --x / --y (px inside the element) on pointer move: drives spotlight borders and glows. */
export function usePointerVars<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || coarse()) return;
    const move = (e: PointerEvent) => {
      const cards = el.querySelectorAll<HTMLElement>("[data-glow]");
      const targets = cards.length ? Array.from(cards) : [el];
      for (const c of targets) {
        const r = c.getBoundingClientRect();
        c.style.setProperty("--x", `${e.clientX - r.left}px`);
        c.style.setProperty("--y", `${e.clientY - r.top}px`);
      }
    };
    el.addEventListener("pointermove", move);
    return () => el.removeEventListener("pointermove", move);
  }, []);
  return ref;
}

/** Gentle 3D tilt towards the pointer. */
export function useTilt<T extends HTMLElement>(max = 6) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || coarse() || prefersReduced()) return;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      el.style.setProperty("--rx", `${(-py * max).toFixed(2)}deg`);
      el.style.setProperty("--ry", `${(px * max).toFixed(2)}deg`);
    };
    const leave = () => { el.style.setProperty("--rx", "0deg"); el.style.setProperty("--ry", "0deg"); };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); };
  }, [max]);
  return ref;
}

/** Buttons with [data-magnet] lean slightly towards the cursor. */
export function useMagnets() {
  useEffect(() => {
    if (coarse() || prefersReduced()) return;
    const els = Array.from(document.querySelectorAll<HTMLElement>("[data-magnet]"));
    const offs = els.map((el) => {
      const move = (e: PointerEvent) => {
        const r = el.getBoundingClientRect();
        el.style.transform = `translate(${((e.clientX - r.left - r.width / 2) * 0.18).toFixed(1)}px, ${((e.clientY - r.top - r.height / 2) * 0.28).toFixed(1)}px)`;
      };
      const leave = () => { el.style.transform = ""; };
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerleave", leave);
      return () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); };
    });
    return () => offs.forEach((off) => off());
  }, []);
}

/** Page scroll progress 0→1 written to --scroll on the given element. */
export function useScrollProgress<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const h = document.documentElement.scrollHeight - innerHeight;
        const p = h > 0 ? scrollY / h : 0;
        ref.current?.style.setProperty("--scroll", p.toFixed(4));
        setScrolled(scrollY > 12);
      });
    };
    on();
    addEventListener("scroll", on, { passive: true });
    return () => { removeEventListener("scroll", on); cancelAnimationFrame(raf); };
  }, []);
  return [ref, scrolled] as const;
}

/** Cycles through `n` items every `ms` (stays on the first one for reduced motion). */
export function useCycle(n: number, ms = 2400) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (prefersReduced() || n < 2) return;
    const id = setInterval(() => setI((v) => (v + 1) % n), ms);
    return () => clearInterval(id);
  }, [n, ms]);
  return i;
}

/**
 * Scroll progress through a tall section (0 when its top reaches the viewport top, 1 when its
 * bottom reaches the viewport bottom). Writes --p on the element, keeps a ref for canvas loops,
 * and re-renders only when the integer `step` (progress × steps) changes.
 */
export function useSectionProgress<T extends HTMLElement>(steps = 1) {
  const ref = useRef<T>(null);
  const progress = useRef(0);
  const [step, setStep] = useState(0);
  useEffect(() => {
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = ref.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        const span = r.height - innerHeight;
        const p = span > 0 ? Math.min(1, Math.max(0, -r.top / span)) : 0;
        progress.current = p;
        el.style.setProperty("--p", p.toFixed(4));
        setStep(Math.min(steps - 1, Math.floor(p * steps)));
      });
    };
    on();
    addEventListener("scroll", on, { passive: true });
    addEventListener("resize", on);
    return () => { removeEventListener("scroll", on); removeEventListener("resize", on); cancelAnimationFrame(raf); };
  }, [steps]);
  return { ref, progress, step };
}

/** One-shot "is on screen" flag. */
export function useInView<T extends HTMLElement>(threshold = 0.3) {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === "undefined" || prefersReduced());
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [seen, threshold]);
  return [ref, seen] as const;
}
