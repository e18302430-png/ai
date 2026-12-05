import { useEffect, useRef } from "react";
import { prefersReduced } from "./fx";

/**
 * The brand word made of particles. They fly in, assemble into «توقّع», scatter from the pointer,
 * and — as the hero scrolls (`progress` 0→1) — re-form into a ranked bar chart: the syllabus becomes
 * a map of what matters. Plain 2D canvas, no libraries; pauses off-screen.
 */
export interface Bar { pct: number; color: string }

export function Particles({ word, bars, progress, dir }: { word: string; bars: Bar[]; progress: { current: number }; dir: "rtl" | "ltr" }) {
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
    type P = { x: number; y: number; vx: number; vy: number; tx: number; ty: number; bx: number; by: number; c: string; s: number; bar: number };
    let ps: P[] = [];
    const mouse = { x: -9999, y: -9999 };
    const palette = ["#3B5BFF", "#6A4DFF", "#9B4DFF", "#E0459B", "#FF6A3D", "#FFB020"];

    const sampleWord = (count: number) => {
      const off = document.createElement("canvas");
      const ow = Math.min(W, 1200), oh = Math.min(H * 0.4, 340);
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
      for (let y = 0; y < oh; y += step) for (let x = 0; x < ow; x += step) if (data[(y * ow + x) * 4 + 3] > 128) pts.push([x + (W - ow) / 2, y + H * 0.36 - oh / 2]);
      return pts;
    };

    const build = () => {
      const r = canvas.getBoundingClientRect();
      DPR = Math.min(2, devicePixelRatio || 1);
      W = r.width; H = r.height;
      canvas.width = W * DPR; canvas.height = H * DPR;
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      const target = W < 600 ? 1400 : 3200;
      const pts = sampleWord(target);
      // bar-chart targets: rows of particles, widths by pct, aligned to the reading start edge
      const chartW = Math.min(W * 0.62, 640), rowH = Math.min(38, H * 0.055), gap = rowH * 0.7;
      const top = H * 0.36 - ((rowH + gap) * bars.length) / 2;
      const startX = dir === "rtl" ? (W + chartW) / 2 : (W - chartW) / 2;
      const total = bars.reduce((s, b) => s + b.pct, 0);
      ps = pts.map(([x, y], i) => {
        // assign particles to bars proportionally to bar length
        let acc = 0, bar = 0;
        const k = (i / pts.length) * total;
        for (let j = 0; j < bars.length; j++) { acc += bars[j].pct; if (k < acc) { bar = j; break; } }
        const len = chartW * (bars[bar].pct / 100);
        const along = Math.random() * len;
        const bx = dir === "rtl" ? startX - along : startX + along;
        const by = top + bar * (rowH + gap) + Math.random() * rowH;
        const c = palette[Math.min(palette.length - 1, Math.floor((x / W) * palette.length))];
        const sx = reduced ? x : Math.random() * W, sy = reduced ? y : Math.random() * H * 1.2 - H * 0.1;
        return { x: sx, y: sy, vx: 0, vy: 0, tx: x, ty: y, bx, by, c, s: Math.random() * 1.2 + 1.1, bar };
      });
    };

    const barColors = bars.map((b) => b.color);
    const tick = () => {
      if (!running) return;
      raf = requestAnimationFrame(tick);
      if (!visible) return;
      const p = Math.min(1, Math.max(0, progress.current));
      const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      ctx.clearRect(0, 0, W, H);
      const t = performance.now() / 1000;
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
    const onResize = () => { clearTimeout(resizeT); resizeT = window.setTimeout(build, 150); };

    (document.fonts?.load(`700 120px "Readex Pro"`) ?? Promise.resolve()).catch(() => {}).finally(() => {
      if (!running) return;
      build();
      tick();
    });
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerleave", onLeave);
    addEventListener("resize", onResize);
    return () => {
      running = false;
      cancelAnimationFrame(raf);
      io?.disconnect();
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
      removeEventListener("resize", onResize);
    };
  }, [word, bars, progress, dir]);

  return <canvas ref={canvasRef} className="wx-canvas" aria-hidden />;
}
