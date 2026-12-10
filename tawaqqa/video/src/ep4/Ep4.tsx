import { Audio } from "@remotion/media";
import React from "react";
import { AbsoluteFill, Freeze, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { f, type Line, wordsOf } from "../timeline";
import { ease, Grain, Logo, pop, Rtl, shake, useT } from "../ui";
import { L4, S4, VOICE4 } from "./timeline";

/* ═══════════════ «ملفات الامتحان» — the series look ═══════════════
   One motion language for every case: black film, crime-tape yellow, blood red, paper white.
   Hero = one thing per shot. Line art draws itself on. Hard cuts, punch-ins, film grain. */
const K = {
  ink: "#05060A",
  paper: "#EFE8D8",
  tape: "#FFD400",
  red: "#E5262B",
  white: "#F4F1EA",
  dim: "#8A8578",
  cork: "#2B1E15",
};
const TYPE = "Readex, Plex, sans-serif";

const useAbs = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return frame / fps;
};
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
const scene = (k: keyof typeof S4) => ({ from: f(S4[k][0]), durationInFrames: f(S4[k][1]) - f(S4[k][0]) });
const at = (text: string) => L4.find((l) => l.text === text)?.from ?? 0;

/* ─────────── Atmosphere ─────────── */
const Dark: React.FC<{ t: number; light?: string; x?: number; y?: number }> = ({ t, light = "#1B2433", x = 50, y = 30 }) => {
  const flick = 0.92 + 0.08 * Math.sin(t * 37) * Math.sin(t * 13);
  return (
    <AbsoluteFill style={{ background: K.ink }}>
      <AbsoluteFill style={{ background: `radial-gradient(900px 1100px at ${x}% ${y}%, ${light}, transparent 70%)`, opacity: flick }} />
      <Dust t={t} />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 50%, transparent 45%, rgba(0,0,0,0.85) 100%)" }} />
    </AbsoluteFill>
  );
};

/** Floating dust in the light beam. */
const Dust: React.FC<{ t: number }> = ({ t }) => (
  <AbsoluteFill>
    {Array.from({ length: 26 }).map((_, i) => {
      const sx = (i * 137) % 1080;
      const sy = (i * 263) % 1920;
      const x = sx + Math.sin(t * 0.3 + i) * 40;
      const y = (sy - t * (12 + (i % 5) * 6)) % 1920;
      return <div key={i} style={{ position: "absolute", left: x, top: y < 0 ? y + 1920 : y, width: 3 + (i % 3), height: 3 + (i % 3), borderRadius: "50%", background: "#fff", opacity: 0.08 + (i % 4) * 0.04 }} />;
    })}
  </AbsoluteFill>
);

/** Self-drawing line art: every path in `d` draws on between a and a+d. */
const Draw: React.FC<{ t: number; a: number; d?: number; paths: string[]; w: number; h: number; vb: string; color?: string; sw?: number; style?: React.CSSProperties }> = ({ t, a, d = 0.8, paths, w, h, vb, color = K.white, sw = 3, style }) => (
  <svg width={w} height={h} viewBox={vb} style={style}>
    {paths.map((p, i) => {
      const k = ease(t, a + (i / paths.length) * d * 0.6, d * 0.6);
      return <path key={i} d={p} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - k} fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />;
    })}
  </svg>
);

/** Crime-scene tape across the frame. */
const Tape: React.FC<{ t: number; a: number; rot: number; y: number; text?: string; from?: number }> = ({ t, a, rot, y, text = "ملفات الامتحان  •  ممنوع الاقتراب  •  ملفات الامتحان  •  ممنوع الاقتراب  •  ", from = 1 }) => {
  const p = a <= 0 ? 1 : ease(t, a, 0.25);
  return (
    <div style={{ position: "absolute", left: -300, right: -300, top: y, height: 110, background: K.tape, rotate: `${rot}deg`, translate: `${(1 - p) * 1600 * from}px 0px`, boxShadow: "0 18px 40px rgba(0,0,0,0.6)", display: "flex", alignItems: "center", overflow: "hidden" }}>
      <div dir="rtl" style={{ whiteSpace: "nowrap", fontFamily: TYPE, fontWeight: 700, fontSize: 52, color: "#111", translate: `${(t * 60) % 400}px 0px` }}>{text.repeat(3)}</div>
    </div>
  );
};

/** Typewriter text. */
const Typed: React.FC<{ t: number; a: number; text: string; cps?: number; style?: React.CSSProperties }> = ({ t, a, text, cps = 28, style }) => {
  const n = Math.max(0, Math.min(text.length, Math.floor((t - a) * cps)));
  const caret = t > a && n < text.length ? "▌" : "";
  return <Rtl style={{ fontFamily: TYPE, ...style }}>{text.slice(0, n)}<span style={{ opacity: 0.8 }}>{caret}</span></Rtl>;
};

/** Hard punch-in on a beat. */
const punch = (t: number, beats: number[], amt = 0.06) => 1 + Math.max(0, ...beats.map((b) => (t >= b && t < b + 0.35 ? (1 - (t - b) / 0.35) * amt : 0)));

/* ─────────── HUD: case file + story clock + evidence counter ─────────── */
const storyClock = (t: number): string => {
  if (t < 11.3) return "02:04";
  if (t < 16.7) return "08:30";
  if (t < 18.95) {
    const p = (t - 16.7) / 2.25;
    const mins = Math.round(lerp(2 * 60 + 4 + 24 * 60, 20 * 60, p)) % (24 * 60);
    return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
  }
  if (t < 28.45) return "20:00";
  if (t < 41.2) return "22:00";
  if (t < 48.2) return "02:00";
  return "--:--";
};
const Hud: React.FC = () => {
  const t = useAbs();
  if (t < 0.9 || t > 58.4) return null;
  const inn = ease(t, 0.9, 0.4);
  const ev = t >= 41.27 ? 3 : t >= 28.54 ? 2 : t >= 18.99 ? 1 : 0;
  const rewinding = t > 16.7 && t < 18.95;
  const you = t > 57.15;
  return (
    <AbsoluteFill style={{ pointerEvents: "none", opacity: inn }}>
      <div dir="rtl" style={{ position: "absolute", top: 120, right: 70, left: 70, display: "flex", justifyContent: "space-between", alignItems: "flex-start", fontFamily: TYPE }}>
        <div>
          <div style={{ fontSize: 30, color: K.tape, fontWeight: 700, letterSpacing: 1 }}>ملفات الامتحان • القضية #١</div>
          <div style={{ fontSize: 40, color: K.white, fontWeight: 700, marginTop: 4 }}>{you ? <span style={{ color: K.red }}>المتهم: إنت</span> : "ليلة يوسف"}</div>
          <div style={{ display: "flex", gap: 10, marginTop: 12, alignItems: "center" }}>
            <span style={{ fontSize: 26, color: K.dim }}>الأدلة</span>
            {[0, 1, 2].map((i) => (
              <span key={i} style={{ width: 34, height: 12, borderRadius: 3, background: i < ev ? K.tape : "rgba(255,255,255,0.15)", boxShadow: i < ev ? `0 0 14px ${K.tape}` : "none" }} />
            ))}
          </div>
        </div>
        <div dir="ltr" style={{ textAlign: "right" }}>
          <div style={{ fontFamily: TYPE, fontWeight: 700, fontSize: 64, color: rewinding ? K.tape : K.red, letterSpacing: 4, textShadow: `0 0 24px ${rewinding ? K.tape : K.red}99`, opacity: 0.85 + 0.15 * Math.sin(t * 6) }}>
            {rewinding ? "◀◀ " : ""}{storyClock(t)}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

/* ─────────── Documentary captions ─────────── */
const Caps: React.FC<{ lines: Line[] }> = ({ lines }) => {
  const t = useAbs();
  const line = lines.find((l) => l.caption !== false && t >= l.from - 0.05 && t <= l.to + 0.25);
  if (!line) return null;
  const words = wordsOf(line);
  const enter = ease(t, line.from - 0.05, 0.15);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-end", paddingBottom: 330 }}>
      <div dir="rtl" lang="ar" style={{ maxWidth: 900, textAlign: "center", fontFamily: TYPE, fontWeight: 700, fontSize: 60, lineHeight: 1.35, opacity: enter, translate: `0px ${(1 - enter) * 14}px`, textShadow: "0 4px 18px #000, 0 0 2px #000" }}>
        {words.map((w, i) => {
          const said = t >= w.from;
          const now = said && t < w.to;
          return (
            <span key={i} style={{ display: "inline-block", marginInline: 8, color: now ? K.tape : K.white, opacity: said ? 1 : 0.3 }}>{w.text}</span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

/* ═══════════════ Scenes ═══════════════ */
const Silhouette: React.FC<{ size: number; color?: string }> = ({ size, color = "#0E1118" }) => (
  <svg width={size} height={size * 1.15} viewBox="0 0 200 230">
    <circle cx="100" cy="72" r="46" fill={color} />
    <path d="M18 230 C 22 150, 60 128, 100 128 C 140 128, 178 150, 182 230 Z" fill={color} />
  </svg>
);

const TapeScene: React.FC = () => {
  const t = useT(S4.tape[0]);
  return (
    <AbsoluteFill style={{ scale: punch(t, [0, 2.0], 0.05) }}>
      <Dark t={t} light="#24131A" y={40} />
      {/* frame 0: the clock is already up, the tape already across */}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div dir="ltr" style={{ fontFamily: TYPE, fontWeight: 700, fontSize: 300, color: K.red, letterSpacing: 10, textShadow: `0 0 80px ${K.red}AA`, translate: shake(t, 0, 14, 0.4), opacity: 0.85 + 0.15 * Math.sin(t * 22) }}>02:04</div>
        <Rtl style={{ fontSize: 64, fontWeight: 700, color: K.white, marginTop: 20, opacity: ease(t, 2.1, 0.25) }}>ليلة الامتحان</Rtl>
      </AbsoluteFill>
      <Tape t={t} a={0} rot={-14} y={330} />
      <Tape t={t} a={0.12} rot={10} y={1390} from={-1} />
    </AbsoluteFill>
  );
};

const Yusuf: React.FC = () => {
  const t = useT(S4.yusuf[0]);
  const phone = ease(t, 5.55, 0.35);
  const msg = t > at("«أنا خلصت.»") ? pop(t, at("«أنا خلصت.»"), 10) : 0;
  return (
    <AbsoluteFill>
      <Dark t={t} light="#1E2A3D" y={25} />
      {/* portrait under one hard spotlight */}
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 380, opacity: 1 - phone }}>
        <div style={{ position: "relative", scale: interpolate(ease(t, 2.45, 2.8), [0, 1], [1.12, 1]) }}>
          <div style={{ position: "absolute", left: -120, right: -120, top: -260, height: 900, background: "radial-gradient(closest-side, rgba(255,240,210,0.22), transparent)", filter: "blur(10px)" }} />
          <Silhouette size={430} color="#141924" />
        </div>
        <Typed t={t} a={3.34} text="يوسف" cps={10} style={{ fontSize: 120, fontWeight: 700, color: K.white, marginTop: 30 }} />
        <Rtl style={{ fontSize: 54, fontWeight: 700, color: K.dim, marginTop: 10, opacity: ease(t, 4.29, 0.3), position: "relative" }}>
          أضعف واحد في الدفعة
          <span style={{ position: "absolute", left: 0, right: 0, bottom: -8, height: 6, background: K.red, transformOrigin: "right", scale: `${ease(t, 4.6, 0.5)} 1` }} />
        </Rtl>
      </AbsoluteFill>
      {/* the group chat */}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: phone, perspective: 1600 }}>
        <div style={{ width: 640, height: 1080, borderRadius: 70, background: "#0B0D12", border: "3px solid #2A2E38", boxShadow: "0 0 120px rgba(120,160,255,0.25)", rotate: "0deg", transform: `rotateY(${lerp(-18, -6, phone)}deg) rotateX(6deg)`, padding: "70px 40px", display: "flex", flexDirection: "column", justifyContent: "flex-end", gap: 22 }}>
          <Rtl style={{ position: "absolute", top: 50, left: 0, right: 0, textAlign: "center", fontSize: 34, color: K.dim, fontWeight: 700 }}>جروب الدفعة</Rtl>
          {["حد خلّص الفصل التالت؟", "لسه في النص والله", "أنا هسهر للصبح"].map((m, i) => (
            <Rtl key={m} style={{ alignSelf: i % 2 ? "flex-start" : "flex-end", fontSize: 36, background: "#1C212C", padding: "18px 28px", borderRadius: 28, color: "#C9CCD4", opacity: ease(t, 5.6 + i * 0.2, 0.2) }}>{m}</Rtl>
          ))}
          <Rtl style={{ alignSelf: "flex-end", fontSize: 54, fontWeight: 700, background: K.tape, color: "#111", padding: "22px 40px", borderRadius: 30, scale: msg, boxShadow: `0 0 60px ${K.tape}88` }}>
            أنا خلصت.
            <div style={{ fontSize: 24, fontWeight: 400, opacity: 0.7, textAlign: "left" }} dir="ltr">02:04</div>
          </Rtl>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** Screen shuts off like an old CRT. */
const Off: React.FC = () => {
  const t = useT(S4.off[0]);
  const k = ease(t, 7.73, 0.28);
  return (
    <AbsoluteFill style={{ background: "#000", alignItems: "center", justifyContent: "center" }}>
      <div style={{ width: lerp(640, 900, k), height: lerp(1080, 4, k), background: k < 1 ? "#cfd8ff" : "transparent", borderRadius: 20, boxShadow: `0 0 ${80 * (1 - k) + 40}px #9fb4ff`, opacity: 1 - ease(t, 8.05, 0.35) }} />
      <Rtl style={{ position: "absolute", bottom: 700, fontSize: 46, color: K.dim, opacity: ease(t, 8.15, 0.3) }}>تم إغلاق الموبايل</Rtl>
    </AbsoluteFill>
  );
};

const Laugh: React.FC = () => {
  const t = useT(S4.laugh[0]);
  const names = ["أحمد", "منة", "كريم", "سلمى", "عمر", "نور", "زياد"];
  return (
    <AbsoluteFill>
      <Dark t={t} light="#1A1F2B" />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 18, paddingBottom: 260 }}>
        {names.map((n, i) => {
          const a = 8.9 + i * 0.12;
          return (
            <Rtl key={n} style={{ fontSize: 44, background: "#1C212C", color: "#C9CCD4", padding: "14px 30px", borderRadius: 26, translate: `${(i % 2 ? -1 : 1) * 120}px ${(1 - ease(t, a, 0.2)) * 80}px`, opacity: ease(t, a, 0.15), rotate: `${(i % 3) - 1}deg` }}>
              <span style={{ color: K.dim, fontSize: 30 }}>{n}: </span>ههههههههه
            </Rtl>
          );
        })}
      </AbsoluteFill>
      <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 520, opacity: ease(t, 9.72, 0.3) }}>
        <Rtl style={{ fontSize: 40, color: K.dim, marginBottom: 12 }}>المنهج عند الدفعة</Rtl>
        <div style={{ width: 760, height: 30, borderRadius: 15, background: "rgba(255,255,255,0.1)", overflow: "hidden" }} dir="rtl">
          <div style={{ width: `${50 * ease(t, 9.9, 0.8)}%`, height: "100%", background: K.red }} />
        </div>
        <Rtl style={{ fontSize: 60, fontWeight: 700, color: K.red, marginTop: 10 }}>٥٠٪</Rtl>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const NextDay: React.FC = () => {
  const t = useT(S4.nextDay[0]);
  const walk = ease(t, 12.07, 1.6);
  const card = t > 13.91 ? pop(t, 13.91, 12) : 0;
  const hush = ease(t, 15.15, 0.6);
  return (
    <AbsoluteFill style={{ scale: punch(t, [11.38, 13.91, 15.15]) }}>
      <Dark t={t} light="#2A2A22" y={20} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 330 }}>
        <Typed t={t} a={11.38} text="تاني يوم" cps={14} style={{ fontSize: 110, fontWeight: 700, color: K.white }} />
      </AbsoluteFill>
      {/* exam hall door and a figure walking out first */}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 120, opacity: 1 - card * 0.85 }}>
        <div style={{ position: "relative", width: 520, height: 700 }}>
          <Draw t={t} a={11.5} d={0.6} w={520} h={700} vb="0 0 520 700" paths={["M60 690 V40 H460 V690", "M100 690 V80 H420 V690"]} color={K.dim} sw={4} />
          <div style={{ position: "absolute", left: 180, bottom: 0, translate: `${walk * -260}px ${walk * 30}px`, scale: 1 + walk * 0.25, opacity: ease(t, 12.07, 0.3) }}>
            <Silhouette size={170} color="#000" />
          </div>
          <Rtl style={{ position: "absolute", top: 90, left: 0, right: 0, textAlign: "center", fontSize: 48, fontWeight: 700, color: K.tape, opacity: ease(t, 12.9, 0.3) }}>أول واحد يخرج</Rtl>
        </div>
      </AbsoluteFill>
      {/* the sentence: classified until 0:49 */}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div dir="rtl" style={{ width: 860, background: K.paper, padding: "50px 50px", borderRadius: 8, rotate: "-2deg", scale: card, boxShadow: "0 40px 100px rgba(0,0,0,0.7)", translate: shake(t, 15.15, 8, 0.4) }}>
          <div style={{ fontFamily: TYPE, fontSize: 36, color: "#4A443A", fontWeight: 700 }}>الجملة اللي قالها:</div>
          {[88, 70, 80].map((w, i) => <div key={i} style={{ height: 52, width: `${w}%`, background: "#111", marginTop: 26 }} />)}
          <div style={{ position: "absolute", left: 40, bottom: 30, fontFamily: TYPE, fontWeight: 700, fontSize: 64, color: K.red, border: `7px solid ${K.red}`, padding: "2px 26px", rotate: "-14deg", opacity: clamp01(card * 1.5) }}>سرّي</div>
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{ background: "#000", opacity: hush * 0.45 }} />
    </AbsoluteFill>
  );
};

const Rewind: React.FC = () => {
  const t = useT(S4.rewind[0]);
  const p = clamp01((t - 16.7) / 2.2);
  const jitter = Math.sin(t * 90) * 8;
  return (
    <AbsoluteFill style={{ background: "#07080C" }}>
      {Array.from({ length: 9 }).map((_, i) => (
        <div key={i} style={{ position: "absolute", left: 0, right: 0, top: ((i * 230 + t * 2400) % 2100) - 100, height: 18 + (i % 3) * 10, background: "rgba(255,255,255,0.08)", filter: "blur(2px)" }} />
      ))}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", translate: `${jitter}px 0px` }}>
        <Rtl style={{ fontSize: 70, fontWeight: 700, color: K.tape, letterSpacing: 2 }}>◀◀ نرجع ٦ ساعات لورا</Rtl>
        <div dir="ltr" style={{ fontFamily: TYPE, fontWeight: 700, fontSize: 250, color: K.white, marginTop: 20, textShadow: `-8px 0 0 rgba(255,0,60,0.6), 8px 0 0 rgba(0,200,255,0.6)` }}>{storyClock(t)}</div>
        <div style={{ width: 700, height: 10, background: "rgba(255,255,255,0.15)", marginTop: 30 }}>
          <div style={{ width: `${p * 100}%`, height: "100%", background: K.tape, marginLeft: "auto" }} />
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/* ─────────── The evidence board ─────────── */
const PIN = [
  { x: 300, y: 720, rot: -4 },
  { x: 780, y: 800, rot: 5 },
  { x: 540, y: 1220, rot: -2 },
];
const Polaroid: React.FC<{ i: number; label: string; children?: React.ReactNode; empty?: boolean; dark?: boolean }> = ({ i, label, children, empty }) => (
  <div style={{ position: "absolute", left: PIN[i].x - 190, top: PIN[i].y - 40, width: 380, rotate: `${PIN[i].rot}deg` }}>
    <div style={{ background: K.paper, padding: "20px 20px 70px", boxShadow: "0 25px 60px rgba(0,0,0,0.7)" }}>
      <div style={{ width: 340, height: 320, background: empty ? "#1a1a1a" : "#0C0E13", position: "relative", overflow: "hidden", display: "grid", placeItems: "center" }}>
        {empty ? <div style={{ fontFamily: TYPE, fontSize: 160, fontWeight: 700, color: "#333" }}>؟</div> : children}
      </div>
      <Rtl style={{ fontSize: 34, fontWeight: 700, color: "#2A251E", marginTop: 14, textAlign: "center" }}>{label}</Rtl>
    </div>
    <div style={{ position: "absolute", left: 175, top: -14, width: 30, height: 30, borderRadius: "50%", background: K.red, boxShadow: "0 4px 8px rgba(0,0,0,0.6)" }} />
  </div>
);

const NotebookArt: React.FC<{ t: number; a: number }> = ({ t, a }) => (
  <div style={{ position: "relative" }}>
    <Draw t={t} a={a} d={0.8} w={300} h={260} vb="0 0 300 260" paths={["M20 30 H140 V240 H20 Z", "M160 30 H280 V240 H160 Z", "M40 70 H120", "M180 70 H260"]} sw={3} />
    {[0, 1, 2, 3, 4, 5].map((k) => (
      <div key={k} style={{ position: "absolute", left: k < 3 ? 50 : 190, top: 90 + (k % 3) * 48, fontFamily: TYPE, fontWeight: 700, fontSize: 40, color: K.tape, opacity: ease(t, a + 0.6 + k * 0.12, 0.2) }}>؟ ____</div>
    ))}
  </div>
);
const PapersArt: React.FC<{ t: number; a: number }> = ({ t, a }) => (
  <svg width={320} height={280} viewBox="0 0 320 280">
    {[0, 1, 2].map((k) => (
      <g key={k} transform={`translate(${12 + k * 100} ${30 + (k % 2) * 16})`}>
        <rect width="90" height="200" fill="none" stroke={K.white} strokeWidth="3" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - ease(t, a + k * 0.15, 0.5)} />
        {[30, 55, 80, 105, 130, 155].map((y) => <line key={y} x1="12" x2="78" y1={y} y2={y} stroke="#555" strokeWidth="3" opacity={ease(t, a + 0.4, 0.3)} />)}
        <ellipse cx="45" cy="105" rx="40" ry="16" fill="none" stroke={K.red} strokeWidth="4" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - ease(t, 32.06 + k * 0.25, 0.4)} />
      </g>
    ))}
    <path d="M57 151 L157 135 L257 151" fill="none" stroke={K.red} strokeWidth="3" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - ease(t, 33.16, 0.6)} />
  </svg>
);
const WindowsArt: React.FC<{ t: number; a: number }> = ({ t, a }) => (
  <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 46px)", gap: 12 }}>
    {Array.from({ length: 25 }).map((_, k) => {
      const his = k === 12;
      const on = ease(t, a + k * 0.02, 0.2) * (his ? 1 - ease(t, 44.54, 0.3) : 1);
      return <div key={k} style={{ width: 46, height: 40, background: `rgba(255,205,110,${0.1 + on * 0.8})`, boxShadow: on > 0.5 ? "0 0 14px rgba(255,200,100,0.6)" : "none", outline: his && t > 44.54 ? `3px solid ${K.tape}` : "none" }} />;
    })}
  </div>
);

const Board: React.FC<{ t: number; focus: number | null; from: number; level: number }> = ({ t, focus, from, level }) => {
  // camera: overview → push in on the active polaroid
  const p = focus === null ? 0 : ease(t, from, 0.8);
  const fx = focus === null ? 540 : PIN[focus].x;
  const fy = focus === null ? 960 : PIN[focus].y + 140;
  const s = lerp(1, 1.75, p);
  const tx = lerp(0, 540 - fx, p);
  const ty = lerp(0, 860 - fy, p);
  const drift = Math.sin(t * 0.6) * 6;
  return (
    <AbsoluteFill style={{ background: K.cork, perspective: 1800 }}>
      <AbsoluteFill style={{ background: "radial-gradient(800px 900px at 50% 45%, rgba(255,220,160,0.22), transparent 70%)" }} />
      <AbsoluteFill style={{ transformOrigin: "540px 960px", transform: `translate(${tx + drift}px, ${ty}px) scale(${s}) rotateX(${(1 - p) * 8}deg)` }}>
        <svg width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
          {level >= 2 && <line x1={PIN[0].x} y1={PIN[0].y - 25} x2={PIN[1].x} y2={PIN[1].y - 25} stroke={K.red} strokeWidth={4} pathLength={1} strokeDasharray={1} strokeDashoffset={focus === 1 ? 1 - ease(t, from + 0.3, 0.6) : 0} />}
          {level >= 3 && <line x1={PIN[1].x} y1={PIN[1].y - 25} x2={PIN[2].x} y2={PIN[2].y - 25} stroke={K.red} strokeWidth={4} pathLength={1} strokeDasharray={1} strokeDashoffset={focus === 2 ? 1 - ease(t, from + 0.3, 0.6) : 0} />}
        </svg>
        <Polaroid i={0} label="الدليل ١ • 20:00">{level >= 1 && <NotebookArt t={t} a={focus === 0 ? from + 0.6 : -10} />}</Polaroid>
        {level >= 2 ? <Polaroid i={1} label="الدليل ٢ • 22:00"><PapersArt t={t} a={focus === 1 ? from + 0.8 : -10} /></Polaroid> : <Polaroid i={1} label="الدليل ٢" empty />}
        {level >= 3 ? <Polaroid i={2} label="الدليل ٣ • 02:00"><WindowsArt t={t} a={focus === 2 ? from + 0.6 : -10} /></Polaroid> : <Polaroid i={2} label="الدليل ٣" empty />}
      </AbsoluteFill>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 50%, transparent 40%, rgba(0,0,0,0.85) 100%)" }} />
    </AbsoluteFill>
  );
};

/** Evidence title slam + typed findings under the polaroid. */
const Finding: React.FC<{ t: number; title: string; titleAt: number; notes: { at: number; text: string; strike?: boolean; hot?: boolean }[] }> = ({ t, title, titleAt, notes }) => (
  <>
    <AbsoluteFill style={{ alignItems: "center", paddingTop: 330 }}>
      <Rtl style={{ fontSize: 70, fontWeight: 700, color: "#111", background: K.tape, padding: "6px 40px", scale: t < titleAt ? 0 : interpolate(pop(t, titleAt, 10), [0, 1], [1.6, 1]), boxShadow: "0 16px 40px rgba(0,0,0,0.6)" }}>{title}</Rtl>
    </AbsoluteFill>
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 470, gap: 14 }}>
      {notes.map((n) => (
        <div key={n.text} style={{ position: "relative", opacity: t >= n.at ? 1 : 0 }}>
          <Typed t={t} a={n.at} text={n.text} cps={32} style={{ fontSize: 56, fontWeight: 700, color: n.hot ? K.tape : K.white, background: "rgba(0,0,0,0.6)", padding: "6px 26px" }} />
          {n.strike && <div style={{ position: "absolute", left: 10, right: 10, top: "52%", height: 7, background: K.red, transformOrigin: "right", scale: `${ease(t, n.at + 0.5, 0.3)} 1` }} />}
        </div>
      ))}
    </AbsoluteFill>
  </>
);

const Ev1: React.FC = () => {
  const t = useT(S4.ev1[0]);
  return (
    <AbsoluteFill style={{ scale: punch(t, [18.99, 24.69]) }}>
      <Board t={t} focus={0} from={19.0} level={1} />
      <Finding t={t} title="الدليل الأول" titleAt={18.99} notes={[
        { at: 22.26, text: "ملخص", strike: true },
        { at: 24.69, text: "أسئلة بس", hot: true },
        { at: 25.56, text: "يقرا ← يقفل ← يسأل نفسه" },
      ]} />
    </AbsoluteFill>
  );
};
const Ev2: React.FC = () => {
  const t = useT(S4.ev2[0]);
  return (
    <AbsoluteFill style={{ scale: punch(t, [28.54, 34.34]) }}>
      <Board t={t} focus={1} from={28.55} level={2} />
      <Finding t={t} title="الدليل التاني" titleAt={28.54} notes={[
        { at: 30.3, text: "٣ امتحانات قديمة" },
        { at: 33.16, text: "نفس الأفكار… بتتكرر", hot: true },
        { at: 36.57, text: "ذاكر اللي الدكتور بيحبه" },
      ]} />
    </AbsoluteFill>
  );
};
const Like: React.FC = () => {
  const t = useT(S4.like[0]);
  const press = t > 39.79 ? pop(t, 39.79, 8) : 0;
  return (
    <AbsoluteFill>
      <Board t={t} focus={null} from={0} level={2} />
      <AbsoluteFill style={{ background: "rgba(0,0,0,0.86)", opacity: ease(t, 38.0, 0.3) }} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 120 }}>
        <Rtl style={{ fontSize: 76, fontWeight: 700, color: K.white, textAlign: "center", lineHeight: 1.3, opacity: ease(t, 38.03, 0.3) }}>فهمت السر<br />قبل الدليل التالت؟</Rtl>
        <div style={{ marginTop: 50, width: 260, height: 260, borderRadius: "50%", border: `6px solid ${K.tape}`, display: "grid", placeItems: "center", background: press ? K.tape : "transparent", scale: (t < 39.7 ? 0.9 : 1) * (1 + press * 0.15), boxShadow: press ? `0 0 90px ${K.tape}` : "none" }}>
          <Draw t={t} a={38.3} d={0.8} w={150} h={150} vb="0 0 24 24" sw={1.6} color={press ? "#111" : K.tape} paths={["M7 10v11H3V10z", "M7 10l4-8c1.7 0 3 1.3 3 3v3h5.5a2 2 0 0 1 2 2.3l-1.4 8.4A2 2 0 0 1 18.1 21H7"]} />
        </div>
        <Rtl style={{ fontSize: 64, fontWeight: 700, color: K.tape, marginTop: 30, opacity: ease(t, 39.79, 0.2) }}>دوس لايك… وكمّل</Rtl>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
const Ev3: React.FC = () => {
  const t = useT(S4.ev3[0]);
  const brain = ease(t, 45.51, 0.4);
  return (
    <AbsoluteFill style={{ scale: punch(t, [41.27, 44.54]) }}>
      <Board t={t} focus={2} from={41.28} level={3} />
      <Finding t={t} title="الدليل التالت" titleAt={41.27} notes={[
        { at: 43.51, text: "الكل سهران" },
        { at: 44.54, text: "ويوسف نايم", hot: true },
      ]} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", background: `rgba(0,0,0,${brain * 0.75})`, opacity: brain }}>
        <Draw t={t} a={45.55} d={1.0} w={420} h={420} vb="0 0 24 24" sw={0.7} color={K.tape} paths={["M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 3 3h.5V4z", "M15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-3 3h-.5V4z", "M9.5 9H7.5M14.5 9h2M9.5 14H8M14.5 14h1.5"]} style={{ filter: `drop-shadow(0 0 ${20 + Math.sin(t * 6) * 10}px ${K.tape})` }} />
        <Rtl style={{ fontSize: 66, fontWeight: 700, color: K.white, marginTop: 20, opacity: ease(t, 46.21, 0.3) }}>المخ بيثبّت… وإنت نايم</Rtl>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const Reveal: React.FC = () => {
  const t = useT(S4.reveal[0]);
  const parts = [
    { at: 49.78, text: "أنا ماذاكرتش أكتر منكم…" },
    { at: 51.18, text: "أنا بطّلت أقرا…" },
    { at: 52.08, text: "وبدأت أسأل نفسي." },
  ];
  return (
    <AbsoluteFill style={{ scale: punch(t, [48.32, 52.08], 0.05) }}>
      <Dark t={t} light="#2B2612" />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 160 }}>
        <Rtl style={{ fontSize: 72, fontWeight: 700, color: K.tape, marginBottom: 40, scale: pop(t, 48.32, 10) }}>طب الجملة؟</Rtl>
        <div dir="rtl" style={{ width: 900, background: K.paper, padding: "50px 46px", borderRadius: 8, rotate: "-1.5deg", boxShadow: "0 40px 100px rgba(0,0,0,0.7)" }}>
          {parts.map((p, i) => {
            const peel = ease(t, p.at - 0.05, 0.35);
            return (
              <div key={i} style={{ position: "relative", marginTop: i ? 22 : 0 }}>
                <Rtl style={{ fontSize: 62, fontWeight: 700, color: i === 2 ? K.red : "#1A1712", lineHeight: 1.35 }}>{p.text}</Rtl>
                <div style={{ position: "absolute", inset: "4px -6px", background: "#111", transformOrigin: "left", scale: `${1 - peel} 1` }} />
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const Twist: React.FC = () => {
  const t = useT(S4.twist[0]);
  const glitch = (t > 53.41 && t < 53.7) || (t > 55.62 && t < 55.85) || (t > 57.1 && t < 57.3);
  const vanish = ease(t, 55.62, 1.0);
  const you = t > 57.15 ? pop(t, 57.15, 7) : 0;
  return (
    <AbsoluteFill style={{ translate: glitch ? `${Math.sin(t * 200) * 26}px 0px` : undefined, filter: glitch ? "contrast(1.6) hue-rotate(-30deg)" : undefined }}>
      <Dark t={t} light="#2A0F14" />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 330 }}>
        <Rtl style={{ fontSize: 70, fontWeight: 700, color: K.white, opacity: ease(t, 53.41, 0.2) * (1 - ease(t, 55.5, 0.2)) }}>بس استنى…</Rtl>
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 140 }}>
        <div style={{ position: "relative", opacity: 1 - you, filter: `blur(${vanish * 16}px)`, scale: 1 + vanish * 0.1 }}>
          <div style={{ background: K.paper, padding: "22px 22px 80px", rotate: "-3deg", boxShadow: "0 30px 80px rgba(0,0,0,0.7)", opacity: 1 - vanish * 0.85 }}>
            <div style={{ width: 460, height: 460, background: "#0C0E13", display: "grid", placeItems: "end center", overflow: "hidden" }}>
              <Silhouette size={360} color="#2A2F3B" />
            </div>
            <Rtl style={{ fontSize: 46, fontWeight: 700, color: "#2A251E", marginTop: 16, textAlign: "center" }}>يوسف</Rtl>
          </div>
          <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", fontFamily: TYPE, fontWeight: 700, fontSize: 70, color: K.red, rotate: "-12deg", opacity: ease(t, 56.25, 0.15) }}>
            <span style={{ border: `8px solid ${K.red}`, padding: "4px 30px", background: "rgba(239,232,216,0.85)" }}>مش موجود</span>
          </div>
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 140, opacity: clamp01(you * 2) }}>
        <Rtl style={{ fontSize: 420, fontWeight: 700, color: K.red, scale: interpolate(you, [0, 1], [2.6, 1]), translate: shake(t, 57.17, 30, 0.5), textShadow: `0 0 120px ${K.red}`, lineHeight: 1.25 }}>إنت</Rtl>
        <Rtl style={{ fontSize: 58, fontWeight: 700, color: K.white, marginTop: 50, opacity: ease(t, 57.83, 0.3) }}>ليلة امتحانك الجاي</Rtl>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const Product: React.FC = () => {
  const t = useT(S4.product[0]);
  const steps = [
    { at: 61.37, label: "ارفع محاضراتك وامتحاناتك القديمة", paths: ["M12 16V4", "M7 9l5-5 5 5", "M4 16v4h16v-4"] },
    { at: 62.96, label: "يطلّعلك اللي بيتكرر", paths: ["M4 20V10", "M10 20V4", "M16 20V13", "M2 20h20"] },
    { at: 64.85, label: "ويسألك إنت", paths: ["M9 9a3 3 0 1 1 4 2.8c-.8.3-1 .9-1 1.7V15", "M12 18.5v.5"] },
  ];
  const six = ease(t, 58.54, 0.3);
  return (
    <AbsoluteFill>
      <Dark t={t} light="#1C2240" />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 330 }}>
        <Rtl style={{ display: "flex", alignItems: "center", gap: 30, fontSize: 80, fontWeight: 700, opacity: six }}>
          <span style={{ position: "relative", color: K.dim }}>
            ٦ ساعات
            <span style={{ position: "absolute", left: -6, right: -6, top: "52%", height: 9, background: K.red, transformOrigin: "right", scale: `${ease(t, 59.92, 0.3)} 1` }} />
          </span>
          <span style={{ color: K.tape, opacity: ease(t, 60.2, 0.25), scale: t < 60.2 ? 0.8 : pop(t, 60.2, 10) }}>دقايق</span>
        </Rtl>
        <Rtl style={{ display: "flex", alignItems: "center", gap: 18, marginTop: 30, fontSize: 70, fontWeight: 700, color: K.white, opacity: ease(t, 59.92, 0.3) }}>
          <Logo size={90} /> توقّع
        </Rtl>
      </AbsoluteFill>
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", paddingTop: 300, gap: 34 }}>
        {steps.map((s) => (
          <div key={s.label} dir="rtl" style={{ display: "flex", alignItems: "center", gap: 30, width: 860, opacity: ease(t, s.at - 0.1, 0.25), translate: `${(1 - ease(t, s.at - 0.1, 0.35)) * -80}px 0px` }}>
            <div style={{ width: 130, height: 130, borderRadius: 26, border: `3px solid ${K.tape}`, display: "grid", placeItems: "center", flexShrink: 0 }}>
              <Draw t={t} a={s.at} d={0.5} w={80} h={80} vb="0 0 24 24" sw={1.8} color={K.tape} paths={s.paths} />
            </div>
            <Rtl style={{ fontSize: 54, fontWeight: 700, color: K.white }}>{s.label}</Rtl>
          </div>
        ))}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const Share: React.FC = () => {
  const t = useT(S4.share[0]);
  const fly = ease(t, 66.2, 0.9);
  return (
    <AbsoluteFill>
      <Dark t={t} light="#141A28" y={15} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 140 }}>
        <div style={{ position: "relative", padding: 30, background: "#0D0F14", border: "3px solid #222" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 92px)", gap: 22 }}>
            {Array.from({ length: 36 }).map((_, k) => {
              const friend = k === 15;
              return <div key={k} style={{ width: 92, height: 80, background: friend ? `rgba(255,212,0,${0.6 + 0.3 * Math.sin(t * 8)})` : k % 7 === 3 ? "rgba(255,205,110,0.35)" : "rgba(255,255,255,0.05)", boxShadow: friend ? `0 0 40px ${K.tape}` : "none" }} />;
            })}
          </div>
          <Rtl style={{ position: "absolute", top: -90, left: 0, right: 0, textAlign: "center", fontSize: 54, fontWeight: 700, color: K.tape }}>صاحبك… لسه سهران</Rtl>
          <div style={{ position: "absolute", left: lerp(-200, 380, fly), top: lerp(900, 250, fly), opacity: fly > 0 && fly < 1 ? 1 : 0, rotate: "-35deg" }}>
            <Draw t={t} a={66.1} d={0.2} w={110} h={110} vb="0 0 24 24" sw={1.8} color={K.white} paths={["M21 3L10 14", "M21 3l-7 18-4-7-7-4z"]} />
          </div>
        </div>
        <Rtl style={{ fontSize: 60, fontWeight: 700, color: K.white, marginTop: 50 }}>ابعتهاله دلوقتي ↗</Rtl>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const Next: React.FC = () => {
  const t = useT(S4.next[0]);
  const slide = ease(t, 68.4, 0.5);
  const follow = t > 67.78 ? pop(t, 67.78, 10) : 0;
  const loop = ease(t, VOICE4 + 0.55, 0.6);
  return (
    <AbsoluteFill>
      <Dark t={t} light="#2A1F10" />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 300 }}>
        <Rtl style={{ fontSize: 60, fontWeight: 700, color: "#111", background: K.tape, padding: "10px 40px", borderRadius: 999, scale: follow }}>➕ تابع</Rtl>
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 80 }}>
        <div dir="rtl" style={{ width: 820, background: "#C9A86A", borderRadius: "10px 30px 10px 10px", padding: "40px 44px 60px", translate: `0px ${(1 - slide) * 900}px`, rotate: "2deg", boxShadow: "0 40px 100px rgba(0,0,0,0.7)" }}>
          <div style={{ fontFamily: TYPE, fontWeight: 700, fontSize: 40, color: "#3B2A10" }}>ملفات الامتحان • القضية #٢</div>
          <div style={{ display: "flex", gap: 30, marginTop: 26, alignItems: "center" }}>
            <div style={{ background: K.paper, padding: "14px 14px 40px", rotate: "-4deg" }}>
              <div style={{ width: 220, height: 220, background: "#0C0E13", display: "grid", placeItems: "end center", overflow: "hidden", filter: "blur(4px)" }}>
                <Silhouette size={190} color="#3A3F4D" />
              </div>
            </div>
            <Rtl style={{ fontSize: 50, fontWeight: 700, color: "#1A1208", lineHeight: 1.3 }}>البنت اللي ذاكرت المادة كلها… <span style={{ color: K.red }}>في يوم واحد</span></Rtl>
          </div>
          <div style={{ position: "absolute", left: 40, bottom: -30, fontFamily: TYPE, fontWeight: 700, fontSize: 56, color: K.red, border: `7px solid ${K.red}`, padding: "0 24px", rotate: "-10deg", background: "#C9A86A", opacity: ease(t, 71.16, 0.15) }}>قريبًا</div>
        </div>
      </AbsoluteFill>
      {/* seamless loop: back into the first frame */}
      <AbsoluteFill style={{ opacity: loop }}>
        <Freeze frame={0}><TapeScene /></Freeze>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/* ═══════════════ Composition ═══════════════ */
const S: React.FC<{ at: number; src: string; v: number; dur?: number; loop?: boolean }> = ({ at, src, v, dur, loop }) => (
  <Sequence name={`sfx ${src} ${at}`} from={f(Math.max(0, at))} durationInFrames={dur ? f(dur) : undefined}>
    <Audio src={staticFile(`sfx/${src}`)} volume={v} loop={loop} />
  </Sequence>
);

// Captions are hidden where the same words are already big on screen.
const HIDE = new Set(["«أنا خلصت.»", "تاني يوم…", "الدليل الأول…", "الدليل التاني…", "الدليل التالت…", "طب الجملة؟", "«أنا ماذاكرتش أكتر منكم…", "أنا بطّلت أقرا…", "وبدأت أسأل نفسي.»", "هو إنت.", "دوس لايك…"]);
const CAPS = L4.map((l) => (HIDE.has(l.text) ? { ...l, caption: false } : l));

export const Ep4: React.FC = () => {
  const t = useAbs();
  // tension bed: drone + heartbeat build to the reveal, then drop out for the twist
  const bed = interpolate(t, [0, 30, 48, 53.3, 58.5, 66], [0.5, 0.65, 0.95, 0.9, 0.2, 0.45], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <Sequence name="02:04 + tape" {...scene("tape")}><TapeScene /></Sequence>
      <Sequence name="Yusuf + «أنا خلصت.»" {...scene("yusuf")}><Yusuf /></Sequence>
      <Sequence name="Phone off" {...scene("off")}><Off /></Sequence>
      <Sequence name="Everyone laughed" {...scene("laugh")}><Laugh /></Sequence>
      <Sequence name="Next day + classified sentence" {...scene("nextDay")}><NextDay /></Sequence>
      <Sequence name="Rewind 6 hours" {...scene("rewind")}><Rewind /></Sequence>
      <Sequence name="Evidence 1" {...scene("ev1")}><Ev1 /></Sequence>
      <Sequence name="Evidence 2" {...scene("ev2")}><Ev2 /></Sequence>
      <Sequence name="Like" {...scene("like")}><Like /></Sequence>
      <Sequence name="Evidence 3" {...scene("ev3")}><Ev3 /></Sequence>
      <Sequence name="The sentence" {...scene("reveal")}><Reveal /></Sequence>
      <Sequence name="Twist: it's you" {...scene("twist")}><Twist /></Sequence>
      <Sequence name="Tawaqqa" {...scene("product")}><Product /></Sequence>
      <Sequence name="Share" {...scene("share")}><Share /></Sequence>
      <Sequence name="Case #2 + follow + loop" {...scene("next")}><Next /></Sequence>

      <Hud />
      <Caps lines={CAPS} />
      <Grain />

      {/* the voice starts on frame 0 */}
      <Audio src={staticFile("ep4-voice.mp3")} />

      <Sequence name="sfx drone" from={0} durationInFrames={f(VOICE4 + 1.3)}><Audio src={staticFile("sfx/drone.wav")} loop volume={bed * 0.55} /></Sequence>
      <Sequence name="sfx heart" from={f(16.7)} durationInFrames={f(53.3 - 16.7)}><Audio src={staticFile("sfx/heart.wav")} loop volume={bed * 0.4} /></Sequence>
      <S at={0} src="boom.wav" v={0.85} />
      <S at={0.12} src="whoosh.wav" v={0.4} />
      {[3.34, 3.44, 3.54, 3.64].map((s) => <S key={s} at={s} src="tick.wav" v={0.3} />)}
      <S at={5.55} src="whoosh.wav" v={0.35} />
      <S at={7.15} src="ding.wav" v={0.55} />
      <S at={7.73} src="glitch.wav" v={0.35} />
      {[8.9, 9.02, 9.14, 9.26, 9.38, 9.5, 9.62].map((s) => <S key={s} at={s} src="pop.wav" v={0.25} />)}
      <S at={11.38} src="whoosh.wav" v={0.4} />
      <S at={13.91} src="shutter.wav" v={0.5} />
      <S at={15.15} src="boom.wav" v={0.45} />
      <S at={16.7} src="rewind.wav" v={0.7} />
      <S at={16.9} src="rewind.wav" v={0.5} />
      {[18.99, 28.54, 41.27].map((s) => <S key={s} at={s} src="shutter.wav" v={0.6} />)}
      {[18.99, 28.54, 41.27].map((s) => <S key={`b${s}`} at={s} src="boom.wav" v={0.35} />)}
      <S at={22.76} src="wrong.wav" v={0.3} />
      {[32.06, 32.31, 32.56].map((s) => <S key={s} at={s} src="tick.wav" v={0.35} />)}
      <S at={39.79} src="pop.wav" v={0.7} />
      <S at={39.85} src="chime.wav" v={0.4} />
      <S at={44.54} src="tick.wav" v={0.5} />
      <S at={45.5} src="pad.wav" v={0.25} dur={2.6} />
      <S at={47.6} src="riser.wav" v={0.5} />
      {[49.78, 51.18, 52.08].map((s) => <S key={s} at={s} src="whoosh.wav" v={0.3} />)}
      {[53.41, 55.62, 57.1].map((s) => <S key={s} at={s} src="glitch.wav" v={0.4} />)}
      <S at={57.15} src="boom.wav" v={1} />
      <S at={59.92} src="intro-lock.mp3" v={0.35} />
      {[61.37, 62.96, 64.85].map((s) => <S key={s} at={s} src="ding.wav" v={0.3} />)}
      <S at={66.2} src="whoosh.wav" v={0.5} />
      <S at={67.78} src="pop.wav" v={0.6} />
      <S at={68.4} src="whoosh.wav" v={0.4} />
      <S at={71.16} src="boom.wav" v={0.5} />
    </AbsoluteFill>
  );
};
