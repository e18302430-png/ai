import { useRef, type CSSProperties, type PointerEvent as RPointerEvent } from "react";
import { easeInOut, easeOut, interpolate, springy, useTimeline } from "./fx";

/**
 * «فيلم توقّع» — a 12-second composition rendered frame by frame (Remotion's model: every pixel is a
 * pure function of the current frame), played inside an editor-style player with a scrubbable
 * timeline (clips + playhead, like LosslessCut / Shotcut). Illustrative data only.
 */
const FPS = 30;
const SCENES = [
  { id: "upload", from: 0, to: 95 },
  { id: "scan", from: 95, to: 185 },
  { id: "rank", from: 185, to: 275 },
  { id: "plan", from: 275, to: 360 },
] as const;
const TOTAL = 360;

/** 0 → 1 → 0 opacity for a scene with short cross-fades at both ends. */
const sceneAlpha = (f: number, from: number, to: number) =>
  Math.min(interpolate(f, [from - 1, from + 10], [from === 0 ? 1 : 0, 1]), interpolate(f, [to - 10, to], [1, to === TOTAL ? 1 : 0]));

export function Player({ ar, onTry }: { ar: boolean; onTry: () => void }) {
  const tr = (a: string, e: string) => (ar ? a : e);
  const tl = useTimeline(TOTAL, FPS);
  const f = tl.frame;
  const track = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const labels: Record<(typeof SCENES)[number]["id"], string> = {
    upload: tr("ارفع", "Upload"),
    scan: tr("حلّل", "Analyse"),
    rank: tr("رتّب", "Rank"),
    plan: tr("خطة", "Plan"),
  };
  const current = SCENES.find((s) => f >= s.from && f < s.to) ?? SCENES[3];

  const seekFromPointer = (e: RPointerEvent<HTMLDivElement>) => {
    const el = track.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const rtl = getComputedStyle(el).direction === "rtl";
    const p = rtl ? (r.right - e.clientX) / r.width : (e.clientX - r.left) / r.width;
    tl.seek(p * TOTAL);
  };
  const fmt = (frames: number) => `00:${String(Math.floor(frames / FPS)).padStart(2, "0")}`;

  /* ── scene 1: files fly in ── */
  const files = [
    { t: tr("محاضرة ٣ · PDF", "Lecture 3 · PDF"), k: "pdf" },
    { t: tr("امتحان ٢٠٢١", "Exam 2021"), k: "exam" },
    { t: tr("امتحان ٢٠٢٢", "Exam 2022"), k: "exam" },
    { t: tr("تسجيل المحاضرة", "Lecture audio"), k: "audio" },
    { t: tr("امتحان ٢٠٢٤", "Exam 2024"), k: "exam" },
    { t: tr("الملزمة", "Handout"), k: "pdf" },
  ];
  /* ── scene 3: ranked topics ── */
  const topics: [string, number, string][] = [
    [tr("مسائل الباب التالت", "Unit 3 problems"), 91, "very"],
    [tr("مقال الباب الأول", "Unit 1 essay"), 84, "very"],
    [tr("قوانين الحركة", "Laws of motion"), 72, "likely"],
    [tr("الرسومات البيانية", "Graphs"), 58, "possible"],
    [tr("التعريفات", "Definitions"), 31, "unlikely"],
  ];
  const scanY = interpolate(f, [100, 168], [-8, 108], easeInOut);
  const counted = Math.round(interpolate(f, [110, 172], [0, 37], easeOut));

  return (
    <div className="nx-player" ref={tl.ref}>
      <div className="nx-screen" aria-hidden>
        <div className="nx-screen-top">
          <span className="nx-rec"><i />{tr("توقّع · تحليل مادة", "Tawaqqa · subject analysis")}</span>
          <span className="nx-scene-name">{labels[current.id]}</span>
        </div>

        {/* Scene 1 — upload */}
        <div className="nx-scene nx-s-upload" style={{ opacity: sceneAlpha(f, 0, 95) }}>
          <div className="nx-files">
            {files.map((file, i) => {
              const start = 6 + i * 9;
              const p = interpolate(f, [start, start + 22], [0, 1], springy);
              const out = interpolate(f, [80, 95], [0, 1], easeInOut);
              const style: CSSProperties = {
                opacity: interpolate(f, [start, start + 6], [0, 1]),
                transform: `translateY(${(1 - p) * -140 - out * 30}px) rotate(${(1 - p) * (i % 2 ? 18 : -14)}deg) scale(${1 - out * 0.15})`,
              };
              return (
                <span key={file.t} className={`nx-file ${file.k}`} style={style}>
                  <i />
                  <b>{file.t}</b>
                </span>
              );
            })}
          </div>
          <p className="nx-cap" style={{ opacity: interpolate(f, [40, 55], [0, 1]) }}>{tr("ملزمة، محاضرة، وامتحانات السنين اللي فاتت", "Handouts, lectures and past exams")}</p>
        </div>

        {/* Scene 2 — scan */}
        <div className="nx-scene nx-s-scan" style={{ opacity: sceneAlpha(f, 95, 185) }}>
          <div className="nx-doc">
            {[...Array(9).keys()].map((i) => {
              const lit = scanY > 8 + i * 10.5;
              const hot = [1, 4, 6].includes(i);
              return <span key={i} className={`nx-line ${lit ? "lit" : ""} ${lit && hot ? "hot" : ""}`} style={{ width: `${62 + ((i * 37) % 34)}%` }} />;
            })}
            <span className="nx-beam" style={{ top: `${scanY}%` }} />
          </div>
          <div className="nx-count">
            <b dir="ltr">{counted}</b>
            <span>{tr("سؤال اتعدّ في امتحانات مدرسك", "questions counted in your teacher's exams")}</span>
          </div>
          <div className="nx-tags">
            {[tr("تكرار", "Frequency"), tr("درجات", "Marks"), tr("تركيز المدرس", "Emphasis"), tr("حداثة", "Recency")].map((t, i) => (
              <span key={t} style={{ opacity: interpolate(f, [120 + i * 10, 130 + i * 10], [0, 1]), transform: `translateY(${interpolate(f, [120 + i * 10, 132 + i * 10], [12, 0], easeOut)}px)` }}>{t}</span>
            ))}
          </div>
        </div>

        {/* Scene 3 — rank */}
        <div className="nx-scene nx-s-rank" style={{ opacity: sceneAlpha(f, 185, 275) }}>
          <b className="nx-scene-title">{tr("خريطة الأهم", "What matters most")}</b>
          <ul className="nx-bars">
            {topics.map(([name, pct, tier], i) => {
              const s = 192 + i * 8;
              const p = interpolate(f, [s, s + 30], [0, 1], springy);
              return (
                <li key={name} style={{ opacity: interpolate(f, [s, s + 8], [0, 1]) }}>
                  <span className="nx-bar-name">{name}</span>
                  <span className="nx-bar"><i className={tier} style={{ width: `${Math.max(0, pct * p)}%` }} /></span>
                  <b dir="ltr">{Math.round(pct * Math.min(1, p))}%</b>
                </li>
              );
            })}
          </ul>
          <p className="nx-note">{tr("احتمالات من ٥٪ لـ ٩٥٪ — مش ضمانات", "Probabilities from 5% to 95% — never guarantees")}</p>
        </div>

        {/* Scene 4 — plan */}
        <div className="nx-scene nx-s-plan" style={{ opacity: sceneAlpha(f, 275, TOTAL) }}>
          <b className="nx-scene-title">{tr("خطتك لحد الامتحان", "Your plan to exam day")}</b>
          <div className="nx-days">
            {[...Array(14).keys()].map((d) => {
              const s = 282 + d * 3;
              const kind = d < 6 ? "hot" : d < 11 ? "rest" : "rev";
              return <span key={d} className={`nx-day ${kind} ${d === 0 ? "today" : ""}`} style={{ opacity: interpolate(f, [s, s + 6], [0, 1]), transform: `scale(${interpolate(f, [s, s + 12], [0.4, 1], springy)})` }}><em dir="ltr">{d + 1}</em></span>;
            })}
          </div>
          <div className="nx-today" style={{ opacity: interpolate(f, [318, 330], [0, 1]), transform: `translateY(${interpolate(f, [318, 334], [16, 0], easeOut)}px)` }}>
            <span>{tr("النهارده", "Today")}</span>
            <b>{tr("مسائل الباب التالت · ٤٥ دقيقة", "Unit 3 problems · 45 min")}</b>
          </div>
        </div>

        <span className="nx-illus">{tr("مثال توضيحي", "Illustrative")}</span>
      </div>

      <div className="nx-controls">
        <button
          type="button"
          className="nx-play"
          onClick={() => tl.setPlaying(!tl.playing)}
          aria-label={tl.playing ? tr("إيقاف مؤقت", "Pause") : tr("تشغيل", "Play")}
        >
          {tl.playing ? <svg viewBox="0 0 24 24" width="18" height="18"><path d="M7 5h3v14H7zM14 5h3v14h-3z" fill="currentColor" /></svg> : <svg viewBox="0 0 24 24" width="18" height="18"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>}
        </button>
        <div
          className="nx-track"
          ref={track}
          role="slider"
          tabIndex={0}
          aria-label={tr("مكان الفيديو", "Video position")}
          aria-valuemin={0}
          aria-valuemax={TOTAL / FPS}
          aria-valuenow={Math.floor(f / FPS)}
          aria-valuetext={`${labels[current.id]} · ${fmt(f)}`}
          onPointerDown={(e) => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); seekFromPointer(e); }}
          onPointerMove={(e) => dragging.current && seekFromPointer(e)}
          onPointerUp={() => { dragging.current = false; }}
          onKeyDown={(e) => {
            const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
            if (step) { e.preventDefault(); tl.seek(f + step * (ar ? -1 : 1) * FPS); }
            if (e.key === " " || e.key === "Enter") { e.preventDefault(); tl.setPlaying(!tl.playing); }
          }}
        >
          {SCENES.map((s) => (
            <span key={s.id} className={`nx-clip c-${s.id} ${current.id === s.id ? "on" : ""}`} style={{ flexGrow: s.to - s.from }}>
              {labels[s.id]}
            </span>
          ))}
          <span className="nx-head" style={{ insetInlineStart: `${(f / TOTAL) * 100}%` }} />
        </div>
        <span className="nx-time" dir="ltr">{fmt(f)} / {fmt(TOTAL)}</span>
      </div>
      <button type="button" className="nx-try-link" onClick={onTry}>{tr("جرّبها على درسك إنت ←", "Try it on your own lesson →")}</button>
    </div>
  );
}
