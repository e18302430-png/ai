import { useEffect, useRef } from "react";
import { prefersReduced } from "./fx";

/**
 * The brand word made of particles. They fly in, assemble into «توقّع», scatter from the pointer,
 * and — as the hero scrolls (`progress` 0→1) — re-form into a ranked bar chart: the syllabus becomes
 * a map of what matters. Plain 2D canvas, no libraries; pauses off-screen.
 */
export interface Bar { pct: number; color: string }

/**
 * Opening sequence (ms): the particles drift in as faint dust, then gather into the word one by one
 * along the reading direction on curved paths with trails, the word locks in with a shockwave, and
 * `onLock` fires so the page can reveal its text. Skipped for reduced motion or once the page scrolls.
 */
const INTRO = { dust: 500, sweep: 1150, flight: [1350, 1850] as const, wave: 1100 };

/**
 * `hold`: while `hold.current` is true the particles float as a glowing cloud and wait; the
 * gathering starts the moment it turns false (the landing page releases it on the first touch,
 * so the brand sound and the gathering start together).
 */
export function Particles({ word, bars, progress, dir, onLock, center = 0.36, hold }: { word: string; bars: Bar[]; progress: { current: number }; dir: "rtl" | "ltr"; onLock?: () => void; center?: number; hold?: { current: boolean } }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduced = prefersReduced();
    let raf = 0;
    let running = true;
    let visible = true;
    let W = 0, H = 0, DPR = 1;
    type P = { x: number; y: number; vx: number; vy: number; tx: number; ty: number; bx: number; by: number; c: string; s: number; bar: number;
      sx: number; sy: number; cx: number; cy: number; delay: number; dur: number };
    let ps: P[] = [];
    const mouse = { x: -9999, y: -9999 };
    let t0 = 0;
    let locked = reduced;
    let lockAt = 0;
    let lockFired = false;
    const fireLock = () => { if (!lockFired) { lockFired = true; onLock?.(); } };
    const palette = ["#3B5BFF", "#6A4DFF", "#9B4DFF", "#E0459B", "#FF6A3D", "#FFB020"];

    const sampleWord = (count: number) => {
      const off = document.createElement("canvas");
      const ow = Math.floor(Math.min(W, 1200)), oh = Math.floor(Math.min(H * 0.4, 340));
      // A canvas with no size yet (app still starting, tab in the background): nothing to sample.
      if (ow < 2 || oh < 2) return [];
      off.width = ow; off.height = oh;
      const o = off.getContext("2d", { willReadFrequently: true })!;
      let size = oh * 0.82;
      o.font = `700 ${size}px "Readex Pro", "IBM Plex Sans Arabic", sans-serif`;
      while (o.measureText(word).width > ow * 0.92 && size > 40) { size -= 6; o.font = `700 ${size}px "Readex Pro", "IBM Plex Sans Arabic", sans-serif`; }
      o.direction = dir;
      o.textAlign = "center"; o.textBaseline = "middle"; o.fillStyle = "#000";
      o.fillText(word, ow / 2, oh / 2);
      const data = o.getImageData(0, 0, ow, oh).data;
      const pts: [number, number][] = [];
      const step = Math.max(2, Math.round(Math.sqrt((ow * oh * 0.18) / count)));
      for (let y = 0; y < oh; y += step) for (let x = 0; x < ow; x += step) if (data[(y * ow + x) * 4 + 3] > 128) pts.push([x + (W - ow) / 2, y + H * center - oh / 2]);
      return pts;
    };

    const build = () => {
      const r = canvas.getBoundingClientRect();
      // Weak phones (few cores / little memory) get a lighter canvas: fewer particles, 1x pixels.
      const nav = navigator as Navigator & { deviceMemory?: number };
      const weak = (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 3;
      DPR = weak ? 1 : Math.min(2, devicePixelRatio || 1);
      W = r.width; H = r.height;
      canvas.width = W * DPR; canvas.height = H * DPR;
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      const target = weak ? 800 : W < 600 ? 1400 : 3200;
      const pts = sampleWord(target);
      // bar-chart targets: rows of particles, widths by pct, aligned to the reading start edge
      const chartW = Math.min(W * 0.62, 640), rowH = Math.min(38, H * 0.055), gap = rowH * 0.7;
      const top = H * center - ((rowH + gap) * bars.length) / 2;
      const startX = dir === "rtl" ? (W + chartW) / 2 : (W - chartW) / 2;
      const total = bars.reduce((s, b) => s + b.pct, 0);
      const xs = pts.map(([x]) => x);
      const minX = Math.min(...xs), maxX = Math.max(...xs);
      ps = pts.map(([x, y], i) => {
        // assign particles to bars proportionally to bar length
        let acc = 0, bar = 0;
        const k = (i / pts.length) * total;
        for (let j = 0; j < bars.length; j++) { acc += bars[j].pct; if (k < acc) { bar = j; break; } }
        const len = bars.length ? chartW * (bars[bar].pct / 100) : 0;
        const along = Math.random() * len;
        const bx = bars.length ? (dir === "rtl" ? startX - along : startX + along) : x;
        const by = bars.length ? top + bar * (rowH + gap) + Math.random() * rowH : y;
        const c = palette[Math.min(palette.length - 1, Math.floor((x / W) * palette.length))];
        // Start as dust around the edges; fly on a curve; the word is written in reading order.
        const ang = Math.random() * Math.PI * 2, rad = Math.max(W, H) * (0.45 + Math.random() * 0.4);
        const sx = W / 2 + Math.cos(ang) * rad, sy = H * center + Math.sin(ang) * rad * 0.7;
        const mx = (sx + x) / 2, my = (sy + y) / 2, dx = x - sx, dy = y - sy;
        const bend = (Math.random() - 0.5) * 0.7;
        const order = maxX > minX ? (dir === "rtl" ? (maxX - x) / (maxX - minX) : (x - minX) / (maxX - minX)) : 0;
        const delay = INTRO.dust + order * INTRO.sweep + Math.random() * 300;
        const dur = INTRO.flight[0] + Math.random() * (INTRO.flight[1] - INTRO.flight[0]);
        const done = locked || lockFired;
        return { x: done ? x : sx, y: done ? y : sy, vx: 0, vy: 0, tx: x, ty: y, bx, by, c, s: Math.random() * 1.2 + 1.1, bar,
          sx, sy, cx: mx - dy * bend, cy: my + dx * bend, delay, dur };
      });
    };

    /** Build only once the canvas has a real size, and never throw: the page must always show. */
    const safeBuild = () => {
      try {
        const r = canvas.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return false;
        build();
        return ps.length > 0;
      } catch {
        ps = [];
        return false;
      }
    };
    const barColors = bars.map((b) => b.color);
    const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
    const lock = (now: number) => {
      locked = true;
      lockAt = now;
      // The shockwave: a push outwards from the word's centre; the springs pull everything back in.
      const cx = W / 2, cy = H * center;
      for (const q of ps) {
        q.x = q.tx; q.y = q.ty;
        const dx = q.x - cx, dy = q.y - cy, d = Math.sqrt(dx * dx + dy * dy) || 1;
        const f = 5.5 * (0.4 + Math.random() * 0.6);
        q.vx = (dx / d) * f; q.vy = (dy / d) * f;
      }
      fireLock();
    };
    const introFrame = (now: number) => {
      const el = now - t0;
      // Fade the previous frame instead of clearing it: soft trails behind every particle.
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "source-over";
      let last = 0;
      for (const q of ps) {
        const k = Math.min(1, Math.max(0, (el - q.delay) / q.dur));
        last = Math.max(last, q.delay + q.dur);
        const e = ease(k), u = 1 - e;
        q.x = u * u * q.sx + 2 * u * e * q.cx + e * e * q.tx;
        q.y = u * u * q.sy + 2 * u * e * q.cy + e * e * q.ty;
        const dust = Math.min(1, el / INTRO.dust);
        ctx.globalAlpha = k > 0 ? 0.35 + 0.65 * Math.min(1, k * 1.6) : 0.18 * dust;
        ctx.fillStyle = q.c;
        ctx.beginPath();
        ctx.arc(q.x, q.y, q.s * (k > 0 ? 1 + (1 - k) * 0.9 : 0.7), 0, 6.2832);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (el >= last) lock(now);
    };
    const wave = (now: number) => {
      const k = (now - lockAt) / INTRO.wave;
      if (k >= 1) return;
      const cx = W / 2, cy = H * center, R = Math.max(W, H) * 0.75 * ease(k);
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(1, Math.min(W, H) * 0.45));
      g.addColorStop(0, `rgba(120,140,255,${0.22 * (1 - k)})`);
      g.addColorStop(1, "rgba(120,140,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = `rgba(106,77,255,${0.55 * (1 - k)})`;
      ctx.lineWidth = 2 + 6 * (1 - k);
      ctx.beginPath();
      ctx.ellipse(cx, cy, R, R * 0.62, 0, 0, 6.2832);
      ctx.stroke();
    };
    // The waiting cloud: dust drifting and twinkling where each particle will start from.
    let held = !!hold?.current;
    const idleFrame = (now: number) => {
      ctx.clearRect(0, 0, W, H);
      const t = now / 1000;
      for (const q of ps) {
        const tw = 0.5 + 0.5 * Math.sin(t * 2.2 + q.tx * 0.07 + q.ty * 0.05);
        ctx.globalAlpha = 0.3 + 0.55 * tw;
        ctx.fillStyle = q.c;
        ctx.beginPath();
        ctx.arc(q.sx + Math.sin(t * 0.7 + q.ty) * 6, q.sy + Math.cos(t * 0.6 + q.tx) * 6, q.s * 1.1, 0, 6.2832);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };
    const tick = () => {
      if (!running) return;
      raf = requestAnimationFrame(tick);
      if (!visible) return;
      const now = performance.now();
      if (!locked) {
        // Scrolling away skips the opening: the word is simply there.
        if (progress.current > 0.02) lock(now);
        else if (held) {
          if (hold?.current) return idleFrame(now);
          // Released: the dust is already showing, so the first particles fly at once.
          held = false;
          t0 = now - INTRO.dust + 80;
          clearTimeout(fallback);
          fallback = window.setTimeout(fireLock, 6000);
          return introFrame(now);
        } else return introFrame(now);
      }
      const p = Math.min(1, Math.max(0, progress.current));
      const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      ctx.clearRect(0, 0, W, H);
      wave(now);
      const t = now / 1000;
      for (const q of ps) {
        const gx = q.tx + (q.bx - q.tx) * e + Math.sin(t * 1.3 + q.ty * 0.05) * (1 - e) * 0.6;
        const gy = q.ty + (q.by - q.ty) * e + Math.cos(t * 1.1 + q.tx * 0.05) * (1 - e) * 0.6;
        const dx = q.x - mouse.x, dy = q.y - mouse.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 9000) { const f = (9000 - d2) / 9000 * 2.4; const d = Math.sqrt(d2) || 1; q.vx += (dx / d) * f; q.vy += (dy / d) * f; }
        q.vx += (gx - q.x) * 0.045; q.vy += (gy - q.y) * 0.045;
        q.vx *= 0.82; q.vy *= 0.82;
        q.x += q.vx; q.y += q.vy;
        ctx.fillStyle = e > 0.5 ? barColors[q.bar] : q.c;
        ctx.beginPath();
        ctx.arc(q.x, q.y, q.s, 0, 6.2832);
        ctx.fill();
      }
    };

    const onMove = (ev: PointerEvent) => { const r = canvas.getBoundingClientRect(); mouse.x = ev.clientX - r.left; mouse.y = ev.clientY - r.top; };
    const onLeave = () => { mouse.x = mouse.y = -9999; };
    const io = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(([en]) => { visible = en.isIntersecting; }) : null;
    io?.observe(canvas);
    let resizeT = 0;
    const onResize = () => { clearTimeout(resizeT); resizeT = window.setTimeout(() => { if (!locked) lock(performance.now()); safeBuild(); }, 150); };
    // The canvas getting its size late (0 → real) counts as a resize too.
    let lastW = -1, lastH = -1;
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(([en]) => {
      const { width, height } = en.contentRect;
      if (Math.abs(width - lastW) < 1 && Math.abs(height - lastH) < 1) return;
      const first = lastW < 0;
      lastW = width; lastH = height;
      if (!first) onResize();
    }) : null;
    ro?.observe(canvas);
    // Never leave the page waiting on the opening (fonts or a hidden tab can stall it).
    let fallback = held ? 0 : window.setTimeout(fireLock, 6000);

    (document.fonts?.load(`700 120px "Readex Pro"`) ?? Promise.resolve()).catch(() => {}).finally(() => {
      if (!running) return;
      const ok = safeBuild();
      t0 = performance.now();
      // No size yet: show the page now (text and buttons); the word forms as soon as the canvas has a size.
      if (!ok) { locked = true; lockAt = t0; }
      if (locked) fireLock();
      tick();
    });
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerleave", onLeave);
    addEventListener("resize", onResize);
    return () => {
      running = false;
      clearTimeout(fallback);
      cancelAnimationFrame(raf);
      io?.disconnect();
      ro?.disconnect();
      clearTimeout(resizeT);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
      removeEventListener("resize", onResize);
    };
  }, [word, bars, progress, dir, center]); // eslint-disable-line react-hooks/exhaustive-deps -- onLock is read once

  return <canvas ref={canvasRef} className="wx-canvas" aria-hidden />;
}
