import { Audio } from "@remotion/media";
import React from "react";
import { AbsoluteFill, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Captions } from "../Captions";
import { f } from "../timeline";
import { ar, Background, BODY, C, Card, Center, DISPLAY, ease, Grain, Icon, Logo, Marker, pop, Rtl, SceneFade, shake, useT } from "../ui";
import { L6, remainingAt, S6, tiltAt, VOICE6 } from "./timeline";

/*
 * Episode 6 «معاك ٣ ساعات» — the «معاك ٨ ساعات» template on the curiosity-gap engine.
 * Master loop: a covered paper («████») shown from 1.2 s, parked in the corner the whole video, with a lock
 * meter that fills toward «آخر ثانية». Mini-loops: the locked third thing, «التانية هتضايقك», «ومين يقولك؟».
 * Twist at ~68%: «سيب المذاكرة خالص». Payoff: the cover peels off — «اكتب فيها كل حاجة قلقان منها».
 * Last frame = first frame, so the Reel loops.
 */

const useAbs = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return frame / fps;
};
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const INK = "#1A1D27";
const PAPER = "#F4EFE2";
/** A decaying wiggle after second a (degrees). */
const wig = (t: number, a: number, power = 9, dur = 0.7) => (t < a || t > a + dur ? 0 : Math.sin((t - a) * 30) * power * (1 - (t - a) / dur));

/* ═════════════ Shared atmosphere ═════════════ */
const Dust: React.FC<{ t: number; color?: string; n?: number }> = ({ t, color = "#FFFFFF", n = 36 }) => (
  <AbsoluteFill style={{ pointerEvents: "none" }}>
    {Array.from({ length: n }).map((_, i) => {
      const x = (i * 137.5) % 100;
      const y = (((i * 61) % 100) - t * (1.5 + (i % 5) * 0.6) * 3 + 400) % 100;
      const r = 2 + (i % 4);
      return <div key={i} style={{ position: "absolute", left: `${x}%`, top: `${y}%`, width: r, height: r, borderRadius: r, background: color, opacity: 0.08 + 0.18 * Math.abs(Math.sin(t * 0.9 + i)) }} />;
    })}
  </AbsoluteFill>
);

const Vignette: React.FC<{ k?: number }> = ({ k = 0.75 }) => (
  <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 45%, transparent 45%, rgba(0,0,0,${k}) 100%)`, pointerEvents: "none" }} />
);

/** A diagonal light sweep across its parent, starting at second a. */
const Sweep: React.FC<{ t: number; a: number; d?: number }> = ({ t, a, d = 0.8 }) => {
  const k = clamp01((t - a) / d);
  if (k <= 0 || k >= 1) return null;
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", borderRadius: "inherit", pointerEvents: "none" }}>
      <div style={{ position: "absolute", top: "-50%", bottom: "-50%", width: "35%", left: `${lerp(-60, 130, k)}%`, rotate: "20deg", background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.45), transparent)" }} />
    </div>
  );
};

/** Shock ring from the centre of its parent. */
const Ring: React.FC<{ t: number; a: number; color?: string; size?: number }> = ({ t, a, color = C.hl, size = 900 }) => {
  const k = clamp01((t - a) / 0.6);
  if (k <= 0 || k >= 1) return null;
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
      <div style={{ width: size * k, height: size * k, borderRadius: "50%", border: `${10 * (1 - k)}px solid ${color}`, opacity: 1 - k }} />
    </AbsoluteFill>
  );
};

const Chapter: React.FC<{ t: number; from: number; label: string; color?: string }> = ({ t, from, label, color = C.hl }) => (
  <AbsoluteFill style={{ alignItems: "center", paddingTop: 430 }}>
    <div style={{ position: "relative", scale: pop(t, from, 10) }}>
      <Rtl style={{ position: "relative", overflow: "hidden", fontSize: 62, fontWeight: 700, color: C.bg, background: color, padding: "10px 46px", borderRadius: 999, boxShadow: `0 16px 50px ${color}66` }}>
        {label}
        <Sweep t={t} a={from + 0.15} />
      </Rtl>
    </div>
  </AbsoluteFill>
);

/* ═════════════ The covered paper (the master loop) ═════════════ */
const WORRIES = ["خايف أنسى القوانين", "لو أول سؤال صعب؟", "الوقت مش هيكفي", "قلبي بيدق جامد"];

const Paper: React.FC<{ t: number; reveal: number; glow?: number }> = ({ t, reveal, glow = 0 }) => (
  <div style={{ position: "relative", width: 520, height: 680, background: PAPER, borderRadius: 18, padding: "54px 46px", boxSizing: "border-box", boxShadow: `0 40px 90px rgba(0,0,0,.55), 0 0 ${60 * glow}px ${C.hl}${glow ? "AA" : "00"}`, overflow: "hidden" }}>
    {/* faint ruled lines */}
    {Array.from({ length: 11 }).map((_, i) => <div key={i} style={{ position: "absolute", left: 30, right: 30, top: 120 + i * 50, height: 2, background: "#D9D2C0" }} />)}
    <div style={{ position: "absolute", top: 0, bottom: 0, right: 64, width: 3, background: "#E8A3A3" }} />
    <div dir="rtl" style={{ position: "relative", fontFamily: DISPLAY, color: INK }}>
      {[{ txt: "اللي قلقان منه:", size: 44, c: C.bad }, ...WORRIES.map((w) => ({ txt: w, size: 38, c: INK }))].map((l, i) => {
        const wipe = clamp01(reveal * 2.2 - i * 0.28);
        return (
          <div key={i} style={{ position: "relative", height: 100, display: "flex", alignItems: "center" }}>
            <span style={{ fontSize: l.size, fontWeight: 700, color: l.c, rotate: `${(i % 2 ? -1 : 1) * 1.2}deg`, opacity: wipe > 0 ? 1 : 0 }}>{i ? "• " : ""}{l.txt}</span>
            {/* the redaction bar: wipes away right → left on reveal */}
            <div style={{ position: "absolute", right: 0, top: 22, height: 56, width: `${[92, 86, 78, 70, 82][i]}%`, borderRadius: 8, transformOrigin: "left center", scale: `${1 - wipe} 1`, background: `linear-gradient(100deg, #111 0%, #111 ${30 + ((t * 60 + i * 20) % 100)}%, #2a2a2a ${36 + ((t * 60 + i * 20) % 100)}%, #111 ${44 + ((t * 60 + i * 20) % 100)}%)` }} />
          </div>
        );
      })}
    </div>
    <div style={{ position: "absolute", bottom: 26, left: 40, fontSize: 28, color: "#9A9282", fontFamily: BODY }}>قبل اللجنة</div>
  </div>
);

const PaperLayer: React.FC = () => {
  const t = useAbs();
  if (t < 1.17 || t > 53.3) return null;
  const tilt = tiltAt(t);
  const th = (tilt * Math.PI) / 180;
  const hook = { x: 0, y: -60, s: 0.82, r: -3 };
  const pan = { x: 210 * Math.cos(th), y: 270 + 210 * Math.sin(th) - 170 - 12, s: 0.5, r: tilt };
  const corner = { x: -400, y: -560, s: 0.3, r: -8 };
  const center = { x: 0, y: 40, s: 1.12, r: -2 };
  const p1 = ease(t, 2.15, 0.6);
  const p2 = ease(t, 5.55, 0.8);
  const p3 = ease(t, 45.55, 0.95);
  const mix = (k: "x" | "y" | "s" | "r") => lerp(lerp(lerp(hook[k], pan[k], p1), corner[k], p2), center[k], p3);
  const born = pop(t, 1.17, 12);
  const out = ease(t, 52.95, 0.3);
  const inCorner = p2 * (1 - p3);
  const pulse = 0.5 + 0.5 * Math.sin(t * 5);
  const wiggle = wig(t, 14.15) + wig(t, 17.76, 12) + wig(t, 38.87) + wig(t, 45.53, 6);
  const reveal = ease(t, 50.98, 1.5);
  const shimmer = t > 47.07 && t < 50.98 ? 0.6 + 0.4 * Math.sin(t * 9) : 0;
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", pointerEvents: "none", opacity: 1 - out }}>
      <div style={{ translate: `${mix("x")}px ${mix("y") + Math.sin(t * 2) * 6 * inCorner}px`, scale: mix("s") * born * (1 + out * 0.3), rotate: `${mix("r") + wiggle}deg` }}>
        <div style={{ position: "relative" }}>
          <Paper t={t} reveal={reveal} glow={Math.max(inCorner * (0.4 + 0.6 * pulse), shimmer, ease(t, 50.98, 0.3) * (1 - ease(t, 52, 0.8)))} />
          {/* «؟» badge while it waits in the corner */}
          <div style={{ position: "absolute", top: -70, left: -70, width: 170, height: 170, borderRadius: 85, background: C.hl, color: C.bg, display: "grid", placeItems: "center", fontSize: 120, fontWeight: 700, fontFamily: DISPLAY, opacity: inCorner, scale: 1 + pulse * 0.08 }}>؟</div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

/* ═════════════ HUD: the 3-hour countdown + the lock meter ═════════════ */
const Digits: React.FC<{ s: number; size: number; color: string }> = ({ s, size, color }) => {
  const v = Math.max(0, Math.floor(s));
  const txt = `${Math.floor(v / 3600)}:${String(Math.floor((v % 3600) / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`;
  return (
    <div dir="ltr" style={{ display: "flex", fontFamily: DISPLAY, fontWeight: 700, fontSize: size, color, lineHeight: 1 }}>
      {[...txt].map((ch, i) => (
        <span key={i} style={{ display: "inline-block", width: ch === ":" ? size * 0.32 : size * 0.6, textAlign: "center" }}>{ch}</span>
      ))}
    </div>
  );
};

const Hud: React.FC = () => {
  const t = useAbs();
  if (t > 53.4) return null;
  const toTop = ease(t, 6.9, 0.55);
  const red = t >= 49.29 ? 0.5 + 0.5 * Math.sin(t * 11) : 0;
  const redBig = ease(t, 49.29, 0.35);
  const gone = ease(t, 53.0, 0.35);
  const slam = ease(t, 0, 0.2);
  const y = interpolate(toTop, [0, 1], [-560, -700]) + redBig * 40;
  const size = interpolate(toTop, [0, 1], [170, 112]) + redBig * 40;
  const color = red ? `rgb(255,${Math.round(90 + 120 * (1 - red))},${Math.round(82 + 120 * (1 - red))})` : C.ink;
  // fast-forward blur while an hour «flies»
  const flying = [[15.92, 27.19], [27.19, 40.79], [40.79, 49.29]].some(([a, b]) => t > a + 0.2 && t < a + 1.4 && t < b) ? 1 : 0;
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: 1 - gone, filter: `blur(${gone * 14}px)` }}>
      <div style={{ translate: `0px ${y}px`, scale: interpolate(slam, [0, 1], [2.2, 1]) * (1 + red * 0.04), textShadow: `0 0 ${40 + red * 70}px ${red ? C.bad : C.brandLight}77` }}>
        <div style={{ translate: shake(t, 0.05, 22), filter: flying ? "blur(1.2px)" : "none" }}>
          <Digits s={remainingAt(t)} size={size} color={color} />
        </div>
      </div>
    </AbsoluteFill>
  );
};

/** The open loop made visible: a meter under the clock that fills toward a lock («آخر ثانية»). */
const LockMeter: React.FC = () => {
  const t = useAbs();
  if (t < 7.4 || t > 53.2) return null;
  const a = pop(t, 7.45, 13);
  const fill = clamp01((t - 7.4) / (50.98 - 7.4));
  const open = ease(t, 50.98, 0.4);
  const out = ease(t, 52.9, 0.3);
  const pulse = 0.5 + 0.5 * Math.sin(t * 6);
  return (
    <AbsoluteFill style={{ alignItems: "center", paddingTop: 352, opacity: (1 - out) * Math.min(1, a) }}>
      <div dir="ltr" style={{ position: "relative", width: 560, height: 40, display: "flex", alignItems: "center", scale: `${a} 1` }}>
        <div style={{ position: "absolute", left: 50, right: 0, height: 12, borderRadius: 6, background: "rgba(255,255,255,0.12)", overflow: "hidden" }}>
          <div style={{ position: "absolute", right: 0, top: 0, bottom: 0, width: `${fill * 100}%`, background: `linear-gradient(270deg, ${C.brandLight}, ${C.hl})` }} />
        </div>
        <div style={{ position: "absolute", right: `${fill * (560 - 50)}px`, width: 22, height: 22, borderRadius: 11, background: C.hl, boxShadow: `0 0 18px ${C.hl}`, translate: "11px 0px" }} />
        <div style={{ position: "absolute", left: 0, width: 44, height: 44, borderRadius: 22, display: "grid", placeItems: "center", background: open ? C.ok : C.card2, border: `2px solid ${C.hl}`, boxShadow: `0 0 ${12 + pulse * 14}px ${C.hl}99`, scale: 1 + pop(t, 50.98, 8) * 0.2 * (t > 50.98 ? 1 : 0) }}>
          {open > 0.5 ? <Icon name="check" size={28} color={C.bg} /> : <Icon name="lock" size={26} color={C.hl} />}
        </div>
      </div>
    </AbsoluteFill>
  );
};

/* ═════════════ 1. HOOK: «اقفل الكتاب.» → the paper outweighs 3 hours ═════════════ */
const HookLook: React.FC<{ t: number }> = ({ t }) => {
  const pulse = 0.5 + 0.5 * Math.sin(t * 7.4);
  return (
    <>
      <AbsoluteFill style={{ background: "#06070B" }} />
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 46%, ${C.bad}${Math.round(30 + pulse * 40).toString(16)}, transparent 60%)` }} />
    </>
  );
};

/** An open book whose right page swings shut (close = 0 → open, 1 → shut). */
const Book: React.FC<{ close: number; scale?: number }> = ({ close, scale = 1 }) => {
  const page = (front: boolean): React.CSSProperties => ({ position: "absolute", inset: 0, borderRadius: 10, backfaceVisibility: "hidden", background: front ? "#ECE6D6" : `linear-gradient(135deg, ${C.brand}, #22307A)`, transform: front ? "none" : "rotateY(180deg)", padding: 30, boxSizing: "border-box" });
  const lines = (n: number) => Array.from({ length: n }).map((_, i) => <div key={i} style={{ height: 10, borderRadius: 5, background: "#CFC7B2", marginBottom: 22, width: `${90 - (i % 3) * 14}%` }} />);
  return (
    <div style={{ display: "flex", perspective: 1600, scale }}>
      <div style={{ position: "relative", width: 300, height: 400, background: "#E4DDCB", borderRadius: "10px 0 0 10px", padding: 30, boxSizing: "border-box", boxShadow: "0 30px 60px rgba(0,0,0,.5)" }}>{lines(9)}</div>
      <div style={{ position: "relative", width: 300, height: 400, transformStyle: "preserve-3d", transformOrigin: "left center", transform: `rotateY(${-178 * close}deg)` }}>
        <div style={page(true)}>{lines(9)}</div>
        <div style={page(false)}>
          <div style={{ position: "absolute", inset: 24, border: "3px solid rgba(255,255,255,.35)", borderRadius: 8 }} />
        </div>
      </div>
    </div>
  );
};

const Balance: React.FC<{ t: number }> = ({ t }) => {
  const tilt = tiltAt(t);
  const th = (tilt * Math.PI) / 180;
  const a = ease(t, 2.15, 0.5);
  const bx = -210 * Math.cos(th);
  const by = 270 - 210 * Math.sin(th);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: a }}>
      {/* pivot */}
      <div style={{ position: "absolute", translate: "0px 330px", width: 0, height: 0, borderLeft: "50px solid transparent", borderRight: "50px solid transparent", borderBottom: `110px solid ${C.card2}` }} />
      <div style={{ position: "absolute", translate: "0px 270px", width: 560, height: 14, borderRadius: 7, background: `linear-gradient(90deg, ${C.muted}, ${C.ink}, ${C.muted})`, rotate: `${tilt}deg` }} />
      <div style={{ position: "absolute", translate: "0px 270px", width: 30, height: 30, borderRadius: 15, background: C.hl }} />
      {/* 3 hours of books on the left pan */}
      <div style={{ position: "absolute", translate: `${bx}px ${by - 120}px`, display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
        {[C.bad, "#2C7A63", C.brand].map((c, i) => (
          <div key={i} style={{ width: 230 - i * 14, height: 52, borderRadius: 8, background: c, boxShadow: "inset 0 -8px 0 rgba(0,0,0,.25)", rotate: `${(i - 1) * 3}deg` }} />
        ))}
        <Rtl style={{ marginTop: 14, fontSize: 40, fontWeight: 700, color: C.muted, whiteSpace: "nowrap" }}>٣ ساعات مذاكرة</Rtl>
      </div>
      <Rtl style={{ position: "absolute", translate: `${210 * Math.cos(th)}px ${270 + 210 * Math.sin(th) + 60}px`, fontSize: 40, fontWeight: 700, color: C.hl, whiteSpace: "nowrap", opacity: ease(t, 3.8, 0.3) }}>ورقة واحدة</Rtl>
    </AbsoluteFill>
  );
};

const Hook: React.FC = () => {
  const [s, e] = S6.hook;
  const t = useT(s);
  const close = ease(t, 0.08, 0.38);
  const bookOut = ease(t, 0.95, 0.35);
  const lastSec = ease(t, 6.63, 0.3);
  return (
    <SceneFade t={t} from={s} to={e} inD={0.01}>
      <HookLook t={t} />
      <Dust t={t} color={C.bad} n={24} />
      <Center style={{ opacity: 1 - bookOut, scale: 1 - bookOut * 0.3, filter: `blur(${bookOut * 12}px)` }}>
        <div style={{ translate: shake(t, 0.46, 26) }}><Book close={close} scale={1 - close * 0.1} /></div>
        <Rtl style={{ marginTop: 60, fontSize: 120, fontWeight: 700, opacity: ease(t, 0.2, 0.2), scale: interpolate(pop(t, 0.2, 9), [0, 1], [1.5, 1]) }}>اقفل الكتاب.</Rtl>
      </Center>
      <Ring t={t} a={0.46} color={C.bad} />
      <div style={{ opacity: 1 - ease(t, 5.4, 0.35) }}><Balance t={t} /></div>
      {/* «في آخر ثانية» — the lock the meter will chase */}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 260, opacity: ease(t, 5.45, 0.3) }}>
        <Rtl style={{ fontSize: 74, fontWeight: 700, textAlign: "center", lineHeight: 1.35 }}>
          هتعرف فيها إيه…
          <br />
          <span style={{ color: C.hl, opacity: lastSec }}>في آخر ثانية</span>
        </Rtl>
        <div style={{ marginTop: 40, width: 170, height: 170, borderRadius: 85, display: "grid", placeItems: "center", background: C.card2, border: `4px solid ${C.hl}`, boxShadow: `0 0 70px ${C.hl}88`, scale: pop(t, 6.63, 9), opacity: t > 6.63 ? 1 : 0 }}>
          <Icon name="lock" size={96} color={C.hl} />
        </div>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 2. TRAP: a new lesson now scrambles what you studied ═════════════ */
const NODES: [number, number][] = [[0, -170], [150, -80], [140, 100], [0, 180], [-140, 100], [-150, -80], [0, 0]];
const Trap: React.FC = () => {
  const [s, e] = S6.trap;
  const t = useT(s);
  const hit = 10.19;
  const chaos = ease(t, hit, 0.5);
  const bookIn = ease(t, 8.56, 0.5);
  const into = ease(t, 9.6, 0.55);
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background tint="#7A2230" intensity={0.8} />
      <Dust t={t} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 470 }}>
        <Rtl style={{ fontSize: 58, fontWeight: 700, color: C.bg, background: C.hl, padding: "8px 38px", borderRadius: 999, scale: pop(t, 7.68, 10) }}>بس الأول ✋</Rtl>
        <div style={{ position: "relative", width: 560, height: 560, marginTop: 50, translate: shake(t, hit, 20, 0.6) }}>
          <svg width={560} height={560} viewBox="-280 -280 560 560" style={{ position: "absolute" }}>
            {NODES.map((a, i) => NODES.slice(i + 1).map((b, j) => {
              const ok = (i + j) % 2 === 0;
              if (!ok && chaos < 0.05) return null;
              const jx = chaos * Math.sin(t * 23 + i * 3 + j) * 60;
              const jy = chaos * Math.cos(t * 19 + i + j * 5) * 60;
              return <line key={`${i}-${j}`} x1={a[0]} y1={a[1]} x2={b[0] + jx} y2={b[1] + jy} stroke={chaos > 0.3 ? C.bad : C.ok} strokeWidth={ok ? 5 : 3} opacity={ok ? 0.85 : chaos * 0.8} />;
            }))}
            {NODES.map((n, i) => <circle key={i} cx={n[0] + chaos * Math.sin(t * 17 + i) * 18} cy={n[1] + chaos * Math.cos(t * 13 + i) * 18} r={18} fill={chaos > 0.3 ? C.bad : C.ok} />)}
          </svg>
          <Center style={{ opacity: 0.25 }}><Icon name="brain" size={420} color={C.ink} /></Center>
          {/* the new lesson flies in */}
          <div style={{ position: "absolute", left: "50%", top: "50%", translate: `${lerp(520, -60, bookIn) * (1 - into)}px ${-60 + into * 40}px`, scale: lerp(1, 0.1, into), opacity: 1 - ease(t, hit, 0.2), rotate: `${(1 - bookIn) * 25}deg` }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14, background: C.card2, border: `3px solid ${C.bad}`, borderRadius: 26, padding: "18px 28px", translate: "-50% -50%", whiteSpace: "nowrap" }} dir="rtl">
              <Icon name="book" size={60} color={C.bad} />
              <span style={{ fontSize: 44, fontWeight: 700 }}>درس جديد</span>
            </div>
          </div>
        </div>
        <Rtl style={{ marginTop: 20, fontSize: 64, fontWeight: 700, color: "#fff", background: C.bad, padding: "14px 44px", borderRadius: 999, rotate: "-3deg", scale: pop(t, hit + 0.3, 9), opacity: t > hit + 0.3 ? 1 : 0 }}>بتلخبط اللي ذاكرته</Rtl>
      </AbsoluteFill>
      <AbsoluteFill style={{ background: C.bad, opacity: (1 - ease(t, hit, 0.25)) * (t > hit ? 0.35 : 0), mixBlendMode: "screen" }} />
    </SceneFade>
  );
};

/* ═════════════ 3. PROMISE: 3 hours, 3 things, the third is locked ═════════════ */
const ThreeCards: React.FC<{ t: number; at: number; lockedGlow: number; unlock?: number; size?: number }> = ({ t, at, lockedGlow, unlock = 0, size = 1 }) => (
  <div dir="rtl" style={{ display: "flex", gap: 30 * size, perspective: 1200 }}>
    {[0, 1, 2].map((i) => {
      const a = pop(t, at + i * 0.22, 12);
      const third = i === 2;
      return (
        <div key={i} style={{ position: "relative", width: 270 * size, height: 380 * size, borderRadius: 32 * size, background: third ? `linear-gradient(160deg, #3A2F0B, ${C.card})` : C.card2, border: `${3 * size}px solid ${third ? C.hl : C.line}`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14 * size, transform: `rotateY(${(1 - a) * 90}deg) translateY(${(1 - a) * 80}px)`, boxShadow: third ? `0 0 ${40 + lockedGlow * 60}px ${C.hl}${Math.round(40 + lockedGlow * 120).toString(16)}` : "0 20px 50px rgba(0,0,0,.4)", overflow: "hidden" }}>
          <div style={{ fontSize: 150 * size, fontWeight: 700, fontFamily: DISPLAY, color: third ? C.hl : C.brandLight, lineHeight: 1, filter: third ? `blur(${(1 - unlock) * 14}px)` : "none" }}>{ar(i + 1)}</div>
          {third && unlock < 0.5 && (
            <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>
              <div style={{ translate: `0px ${-unlock * 120}px`, rotate: `${unlock * -30}deg` }}><Icon name="lock" size={130 * size} color={C.hl} /></div>
            </div>
          )}
          <div style={{ fontSize: 34 * size, fontWeight: 700, color: third ? C.hl : C.muted, fontFamily: BODY }}>{third ? (unlock > 0.5 ? "آخر ساعة" : "محدش بيقولها") : `الساعة ${ar(i + 1)}`}</div>
          <Sweep t={t} a={at + 0.9 + i * 0.12} />
        </div>
      );
    })}
  </div>
);

const Promise_: React.FC = () => {
  const [s, e] = S6.promise;
  const t = useT(s);
  return (
    <SceneFade t={t} from={s} to={e} outD={0.15}>
      <Background intensity={0.8} />
      <Dust t={t} color={C.hl} n={20} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 560 }}>
        <Rtl style={{ fontSize: 92, fontWeight: 700, display: "flex", gap: 30 }}>
          <span style={{ opacity: ease(t, 11.96, 0.25), scale: pop(t, 11.96, 10) }}>٣ ساعات.</span>
          <span style={{ color: C.hl, opacity: ease(t, 13.05, 0.25), scale: pop(t, 13.05, 10) }}>٣ حاجات.</span>
        </Rtl>
        <div style={{ marginTop: 60, translate: shake(t, 14.15, 10) }}>
          <ThreeCards t={t} at={13.05} lockedGlow={ease(t, 14.15, 0.3) * (0.6 + 0.4 * Math.sin(t * 8))} />
        </div>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 4. HOUR 1: a blank paper — titles from memory, open only where you stop ═════════════ */
const TITLES = ["الخلية", "الانقسام", "", "الإنزيمات", "الوراثة"];
const One: React.FC = () => {
  const [s, e] = S6.one;
  const t = useT(s);
  const stuck = 20.5;
  const open = 21.44;
  const typeK = (i: number) => clamp01((t - 18.45 - (i > 2 ? i - 0.6 : i) * 0.38) / 0.35);
  return (
    <SceneFade t={t} from={s} to={e} outD={0.15}>
      <Background />
      <Dust t={t} />
      <Chapter t={t} from={15.92} label="الساعة الأولى" />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 590 }}>
        <div style={{ position: "relative", width: 700, height: 760, background: PAPER, borderRadius: 22, padding: "50px 56px", boxSizing: "border-box", rotate: "-1.5deg", scale: pop(t, 16.85, 12), boxShadow: "0 40px 90px rgba(0,0,0,.55)" }}>
          <div style={{ position: "absolute", top: -26, left: 30, fontSize: 34, fontWeight: 700, color: C.bg, background: C.hl, padding: "6px 22px", borderRadius: 999, rotate: "-6deg", scale: pop(t, 17.76, 8), opacity: t > 17.76 ? 1 : 0 }} dir="rtl">ورقة تانية ✋</div>
          <Rtl style={{ color: INK, fontSize: 40, fontWeight: 700, marginBottom: 20, opacity: ease(t, 18.39, 0.3), display: "flex", alignItems: "center", gap: 12 }}>
            <Icon name="brain" size={50} color={C.brand} /> من دماغك… بدون كتاب
          </Rtl>
          {TITLES.map((title, i) => {
            const k = typeK(i);
            const gap = i === 2;
            const shown = gap ? "" : title.slice(0, Math.round(k * title.length));
            const hl = gap ? ease(t, stuck, 0.35) : 0;
            return (
              <div key={i} dir="rtl" style={{ position: "relative", height: 104, display: "flex", alignItems: "center", gap: 18, borderBottom: "2px solid #D9D2C0", opacity: k > 0 || (gap && t > 19.1) ? 1 : 0 }}>
                <span style={{ fontSize: 40, fontWeight: 700, color: C.brand, fontFamily: DISPLAY }}>محاضرة {ar(i + 1)}:</span>
                <span style={{ fontSize: 44, fontWeight: 700, color: INK, fontFamily: DISPLAY }}>{shown}</span>
                {gap && t > 19.2 && <span style={{ fontSize: 56, fontWeight: 700, color: C.bad, opacity: t < stuck ? Math.floor(t * 3) % 2 : 1, translate: shake(t, stuck, 8) }}>؟؟</span>}
                {gap && <div style={{ position: "absolute", inset: "6px -18px", border: `5px solid ${C.bad}`, borderRadius: 50, opacity: hl, scale: lerp(1.15, 1, hl), rotate: "-1deg" }} />}
                {gap && (
                  <div style={{ position: "absolute", left: -10, display: "flex", alignItems: "center", gap: 10, background: C.ok, color: C.bg, fontSize: 32, fontWeight: 700, padding: "8px 20px", borderRadius: 999, scale: pop(t, open, 9), opacity: t > open ? 1 : 0 }}>
                    <Icon name="book" size={38} color={C.bg} /> افتح ده بس
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 5. «دي أسهل واحدة. التانية… هتضايقك» + the share ask ═════════════ */
const Share: React.FC = () => {
  const [s, e] = S6.share;
  const t = useT(s);
  const ask = 24.69;
  const sent = 26.3;
  const fly = ease(t, sent, 0.5);
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background tint="#2C3A7A" intensity={0.8} />
      <Dust t={t} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 600, opacity: 1 - ease(t, ask - 0.1, 0.3) }}>
        <div dir="rtl" style={{ display: "flex", gap: 40 }}>
          <div style={{ width: 300, height: 300, borderRadius: 40, background: `${C.ok}22`, border: `4px solid ${C.ok}`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, scale: pop(t, 22.45, 10) }}>
            <Icon name="check" size={110} color={C.ok} />
            <div style={{ fontSize: 40, fontWeight: 700 }}>الأسهل</div>
          </div>
          <div style={{ width: 300, height: 300, borderRadius: 40, background: `${C.bad}1f`, border: `4px solid ${C.bad}`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, scale: pop(t, 22.84, 10), translate: shake(t, 23.89, 16, 0.8) }}>
            <div style={{ fontSize: 120, lineHeight: 1 }}>😬</div>
            <div style={{ fontSize: 40, fontWeight: 700, color: C.bad, opacity: ease(t, 23.89, 0.2) }}>هتضايقك</div>
          </div>
        </div>
      </AbsoluteFill>
      {/* the share: a chat to the friend with an exam in the morning */}
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 560, opacity: ease(t, ask, 0.3) }}>
        <Card style={{ width: 860, padding: "28px 32px", boxSizing: "border-box", scale: pop(t, ask, 12) }}>
          <div dir="rtl" style={{ display: "flex", alignItems: "center", gap: 20, paddingBottom: 20, borderBottom: `2px solid ${C.line}` }}>
            <div style={{ width: 90, height: 90, borderRadius: 45, background: C.brand, display: "grid", placeItems: "center", fontSize: 50 }}>🧑‍🎓</div>
            <div>
              <div style={{ fontSize: 44, fontWeight: 700 }}>صاحبك</div>
              <div style={{ fontSize: 32, color: C.hl, display: "flex", alignItems: "center", gap: 8 }}><Icon name="alarm" size={34} color={C.hl} /> امتحانه الصبح</div>
            </div>
          </div>
          <div style={{ height: 230, position: "relative" }}>
            <div dir="rtl" style={{ position: "absolute", left: 0, bottom: 20, maxWidth: 560, background: C.brand, padding: "18px 26px", borderRadius: 28, borderEndStartRadius: 6, fontSize: 38, fontWeight: 700, translate: `${(1 - fly) * 0}px ${(1 - fly) * 160}px`, opacity: fly, scale: lerp(0.6, 1, fly) }}>
              🎥 شوف ده قبل ما تذاكر حاجة جديدة!
            </div>
          </div>
          <div dir="rtl" style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <div style={{ flex: 1, fontSize: 34, color: C.muted, background: C.card, borderRadius: 999, padding: "16px 28px" }}>اكتب رسالة…</div>
            <div style={{ width: 92, height: 92, borderRadius: 46, background: C.hl, display: "grid", placeItems: "center", scale: 1 + (t > sent - 0.3 && t < sent ? 0.15 : 0) + Math.max(0, Math.sin((t - ask) * 6)) * 0.06 }}>
              <Icon name="send" size={48} color={C.bg} />
            </div>
          </div>
        </Card>
        <Rtl style={{ marginTop: 34, fontSize: 46, fontWeight: 700, color: C.hl, opacity: ease(t, 25.59, 0.3) }}>قبل ما يعمل الغلطة الجاية</Rtl>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 6. HOUR 2: «ممنوع تقرا.» → «حِل.» 3 repeated questions ═════════════ */
const Two: React.FC = () => {
  const [s, e] = S6.two;
  const t = useT(s);
  const ban = 28.63;
  const solve = 29.82;
  const banOut = ease(t, solve - 0.05, 0.25);
  return (
    <SceneFade t={t} from={s} to={e} outD={0.15}>
      <Background tint={t < solve ? "#7A2230" : "#2C7A63"} intensity={0.8} />
      <Dust t={t} />
      <Chapter t={t} from={27.19} label="الساعة التانية" />
      {/* the ban */}
      <Center style={{ paddingTop: 140, opacity: ease(t, ban, 0.15) * (1 - banOut), scale: 1 + banOut * 0.4 }}>
        <div style={{ position: "relative", translate: shake(t, ban, 24) }}>
          <Book close={0} scale={0.9} />
          <div style={{ position: "absolute", inset: -60, borderRadius: "50%", border: `26px solid ${C.bad}`, scale: interpolate(pop(t, ban, 9), [0, 1], [2, 1]) }}>
            <div style={{ position: "absolute", top: "50%", left: -10, right: -10, height: 26, background: C.bad, rotate: "-40deg", translate: "0px -13px" }} />
          </div>
        </div>
        <Rtl style={{ marginTop: 80, fontSize: 130, fontWeight: 700, color: C.bad, scale: interpolate(pop(t, ban, 9), [0, 1], [1.8, 1]), textShadow: `0 0 60px ${C.bad}88` }}>ممنوع تقرا.</Rtl>
      </Center>
      <Ring t={t} a={ban} color={C.bad} size={1300} />
      {/* solve */}
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 570, opacity: ease(t, solve, 0.2) }}>
        <Rtl style={{ fontSize: 170, fontWeight: 700, color: C.ok, lineHeight: 1, scale: interpolate(pop(t, solve, 8), [0, 1], [2.4, 1]), textShadow: `0 0 70px ${C.ok}88` }}>حِل.</Rtl>
        <div style={{ display: "grid", gap: 22, marginTop: 44, width: 900 }}>
          {[0, 1, 2].map((i) => {
            const a = ease(t, 30.96 + i * 0.25, 0.35);
            const rep = ease(t, 31.9 + i * 0.35, 0.3);
            const done = ease(t, 33.2 + i * 0.3, 0.3);
            return (
              <div key={i} dir="rtl" style={{ position: "relative", overflow: "hidden", height: 130, display: "flex", alignItems: "center", gap: 22, padding: "0 30px", borderRadius: 30, background: C.card, border: `3px solid ${done > 0.5 ? C.ok : C.line}`, opacity: a, translate: `${(1 - a) * 80}px 0px` }}>
                <div style={{ width: 80, height: 80, borderRadius: 22, background: done > 0.5 ? C.ok : C.brand, display: "grid", placeItems: "center", fontSize: 40, fontWeight: 700, flex: "none", color: done > 0.5 ? C.bg : C.ink }}>{done > 0.5 ? "✓" : `س${ar(i + 1)}`}</div>
                <div style={{ flex: 1, display: "grid", gap: 14 }}>
                  <div style={{ height: 14, borderRadius: 7, background: "rgba(255,255,255,.22)", width: `${88 - i * 12}%` }} />
                  <div style={{ height: 14, borderRadius: 7, background: "rgba(255,255,255,.12)", width: `${60 + i * 8}%` }} />
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, background: C.hl, color: C.bg, fontSize: 30, fontWeight: 700, padding: "8px 18px", borderRadius: 999, scale: rep, opacity: rep }}>
                  <Icon name="repeat" size={32} color={C.bg} /> اتكرر
                </div>
                <Sweep t={t} a={33.2 + i * 0.3} />
              </div>
            );
          })}
        </div>
        <Rtl style={{ marginTop: 28, fontSize: 36, color: C.muted, opacity: ease(t, 32.3, 0.3) }}>من امتحانات السنين اللي فاتت</Rtl>
      </AbsoluteFill>
      <AbsoluteFill style={{ background: "#fff", opacity: (1 - ease(t, solve, 0.2)) * (t > solve ? 0.5 : 0) }} />
    </SceneFade>
  );
};

/* ═════════════ 7. «ومين يقولك أنهي اللي اتكرر؟» → Tawaqqa ═════════════ */
const Taw: React.FC = () => {
  const [s, e] = S6.taw;
  const t = useT(s);
  const logo = 36.43;
  const files = 37.05;
  const q = ease(t, 35.0, 0.3) * (1 - ease(t, logo - 0.1, 0.25));
  return (
    <SceneFade t={t} from={s} to={e} outD={0.15}>
      <Background intensity={1.1} />
      <Dust t={t} color={C.brandLight} />
      <Center style={{ opacity: q, scale: lerp(0.8, 1, q) }}>
        <div style={{ fontSize: 400, fontWeight: 700, fontFamily: DISPLAY, color: C.hl, lineHeight: 1, rotate: `${Math.sin(t * 3) * 6}deg`, textShadow: `0 0 90px ${C.hl}88` }}>؟</div>
        <Rtl style={{ fontSize: 66, fontWeight: 700, marginTop: 20 }}>مين يقولك أنهي اتكرر؟</Rtl>
      </Center>
      <Center style={{ opacity: ease(t, logo, 0.2) }}>
        <div style={{ position: "relative", width: 700, height: 700, display: "grid", placeItems: "center" }}>
          {[0, 1, 2].map((k) => (
            <div key={k} style={{ position: "absolute", width: 360 + k * 130, height: 360 + k * 130, borderRadius: "50%", border: `3px solid ${C.brandLight}`, opacity: 0.35 - k * 0.1, scale: 1 + Math.sin(t * 3 - k) * 0.03, rotate: `${t * (20 + k * 10)}deg`, borderStyle: k === 1 ? "dashed" : "solid" }} />
          ))}
          <Logo size={300} style={{ scale: pop(t, logo, 9), filter: `drop-shadow(0 0 50px ${C.brandLight})` }} />
          {/* past exams fly into the logo */}
          {[0, 1, 2, 3, 4].map((i) => {
            const k = ease(t, files + i * 0.18, 0.55);
            const ang = (i / 5) * Math.PI * 2 + 0.4;
            return (
              <div key={i} style={{ position: "absolute", translate: `${Math.cos(ang) * 520 * (1 - k)}px ${Math.sin(ang) * 520 * (1 - k)}px`, scale: lerp(1, 0.2, k), opacity: t > files + i * 0.18 ? 1 - k * 0.9 : 0, rotate: `${(1 - k) * 40}deg` }}>
                <div style={{ width: 110, height: 140, background: PAPER, borderRadius: 10, padding: 14, boxSizing: "border-box", boxShadow: "0 10px 30px rgba(0,0,0,.5)" }}>
                  {[0, 1, 2, 3].map((r) => <div key={r} style={{ height: 8, borderRadius: 4, background: r === 1 ? C.hl : "#CFC7B2", marginBottom: 16, width: `${90 - r * 12}%` }} />)}
                </div>
              </div>
            );
          })}
        </div>
        <Rtl style={{ fontSize: 110, fontWeight: 700, marginTop: -40, opacity: ease(t, logo + 0.2, 0.3) }}>توقّع</Rtl>
        <Rtl style={{ marginTop: 10, fontSize: 42, fontWeight: 700, color: C.hl, opacity: ease(t, 37.6, 0.3) }}>من الامتحانات اللي إنت بترفعها</Rtl>
      </Center>
      <Ring t={t} a={logo} color={C.brandLight} size={1100} />
    </SceneFade>
  );
};

/* ═════════════ 8. HOUR 3 — the TWIST: «سيب المذاكرة خالص» ═════════════ */
const Three: React.FC = () => {
  const [s, e] = S6.three;
  const t = useT(s);
  const unlock = ease(t, 40.79, 0.45);
  const twist = 41.96;
  const tw = ease(t, twist, 0.15);
  const flash = t > twist ? 1 - ease(t, twist, 0.35) : 0;
  const glitch = t > twist && t < twist + 0.5 ? Math.sin(t * 90) * 14 * (1 - (t - twist) / 0.5) : 0;
  const after = ease(t, 43.2, 0.3);
  const care: { e: string; txt: string; at: number }[] = [
    { e: "🍽️", txt: "كُل", at: 43.3 },
    { e: "💧", txt: "اشرب مية", at: 43.77 },
    { e: "🚶", txt: "امشي ٥ دقايق", at: 44.49 },
  ];
  return (
    <SceneFade t={t} from={s} to={e} inD={0.15} outD={0.2}>
      <Background tint={t < twist ? "#4A3A0A" : "#2C7A63"} intensity={0.9} />
      <Dust t={t} color={C.hl} n={26} />
      {t > 40.7 && <Chapter t={t} from={40.79} label="الساعة التالتة" />}
      {/* the locked third card opens */}
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 640, opacity: 1 - tw }}>
        <div style={{ translate: shake(t, 38.87, 14), scale: 1.05 }}>
          <ThreeCards t={t} at={38.0} lockedGlow={0.6 + 0.4 * Math.sin(t * 9)} unlock={unlock} size={1} />
        </div>
      </AbsoluteFill>
      {/* twist */}
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 600, opacity: tw * (1 - after) }}>
        <div style={{ position: "relative" }}>
          {[C.bad, "#3FD0FF", C.ink].map((c, i) => (
            <Rtl key={i} style={{ position: i === 2 ? "relative" : "absolute", inset: 0, fontSize: 150, fontWeight: 700, textAlign: "center", lineHeight: 1.15, color: c, translate: `${i === 2 ? 0 : (i ? -1 : 1) * glitch}px 0px`, mixBlendMode: i === 2 ? "normal" : "screen", opacity: i === 2 ? 1 : 0.8, scale: interpolate(pop(t, twist, 8), [0, 1], [1.6, 1]) }}>
              سيب<br />المذاكرة<br /><span style={{ color: i === 2 ? C.hl : c }}>خالص.</span>
            </Rtl>
          ))}
        </div>
        {/* books blown away */}
        {[0, 1, 2, 3].map((i) => {
          const k = ease(t, twist + 0.05, 0.9);
          return (
            <div key={i} style={{ position: "absolute", top: 1100, left: 540, translate: `${(i - 1.5) * 260 * k}px ${-k * (500 + i * 120)}px`, rotate: `${k * (i % 2 ? 260 : -200)}deg`, opacity: 1 - k }}>
              <Icon name="book" size={130} color={C.muted} />
            </div>
          );
        })}
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 600, opacity: after }}>
        <Rtl style={{ fontSize: 60, fontWeight: 700, color: C.hl, marginBottom: 30 }}>بدل المذاكرة:</Rtl>
        <div style={{ display: "grid", gap: 26, width: 860 }}>
          {care.map((c) => (
            <div key={c.txt} dir="rtl" style={{ position: "relative", overflow: "hidden", height: 150, display: "flex", alignItems: "center", gap: 30, padding: "0 40px", borderRadius: 36, background: C.card, border: `3px solid ${C.ok}`, scale: pop(t, c.at, 11), opacity: t > c.at ? 1 : 0 }}>
              <div style={{ fontSize: 90, lineHeight: 1 }}>{c.e}</div>
              <div style={{ fontSize: 66, fontWeight: 700 }}>{c.txt}</div>
              <Sweep t={t} a={c.at + 0.1} d={0.6} />
            </div>
          ))}
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{ background: "#fff", opacity: flash * 0.85 }} />
    </SceneFade>
  );
};

/* ═════════════ 9. THE PAYOFF: back to the paper — write down what worries you ═════════════ */
const PaperScene: React.FC = () => {
  const [s, e] = S6.paper;
  const t = useT(s);
  const reveal = 50.98;
  const spot = ease(t, 45.6, 0.8);
  const r = ease(t, reveal, 0.4);
  return (
    <SceneFade t={t} from={s} to={e} inD={0.3} outD={0.2}>
      <AbsoluteFill style={{ background: "#05060A" }} />
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 52%, ${r ? `${C.hl}44` : "rgba(255,255,255,.14)"}, transparent ${lerp(20, 55, spot)}%)` }} />
      {/* god rays */}
      <AbsoluteFill style={{ opacity: spot * 0.5 + r * 0.4 }}>
        {Array.from({ length: 10 }).map((_, i) => (
          <div key={i} style={{ position: "absolute", left: "50%", top: "52%", width: 2000, height: 70, transformOrigin: "0% 50%", rotate: `${i * 36 + t * 8}deg`, background: `linear-gradient(90deg, ${C.hl}33, transparent 70%)` }} />
        ))}
      </AbsoluteFill>
      <Dust t={t} color={C.hl} n={40} />
      {/* question marks orbit the covered paper until the reveal */}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: ease(t, 47.07, 0.4) * (1 - r) }}>
        {Array.from({ length: 8 }).map((_, i) => {
          const a = (i / 8) * Math.PI * 2 + t * 0.9;
          return <div key={i} style={{ position: "absolute", translate: `${Math.cos(a) * 470}px ${40 + Math.sin(a) * 520}px`, fontSize: 70 + (i % 3) * 20, fontWeight: 700, color: C.hl, opacity: 0.5 + 0.5 * Math.sin(t * 4 + i), fontFamily: DISPLAY }}>؟</div>;
        })}
      </AbsoluteFill>
      <Ring t={t} a={reveal} size={1500} />
      <AbsoluteFill style={{ background: "#fff", opacity: (1 - ease(t, reveal, 0.4)) * (t > reveal ? 0.6 : 0) }} />
    </SceneFade>
  );
};

/* ═════════════ 10. The proof (real study) ═════════════ */
const Science: React.FC = () => {
  const [s, e] = S6.science;
  const t = useT(s);
  return (
    <SceneFade t={t} from={s} to={e} outD={0.15}>
      <Background intensity={0.8} />
      <Dust t={t} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 520 }}>
        <div style={{ position: "relative", overflow: "hidden", width: 820, background: PAPER, borderRadius: 26, padding: "44px 50px", boxSizing: "border-box", rotate: "-2deg", scale: pop(t, 53.06, 12), boxShadow: "0 40px 90px rgba(0,0,0,.55)" }}>
          <div style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontSize: 110, fontWeight: 700, color: "#B3122E", letterSpacing: -2 }}>Science</div>
          <div style={{ fontFamily: BODY, fontSize: 30, color: "#5B6070", direction: "ltr" }}>Ramirez &amp; Beilock · 2011</div>
          <div style={{ height: 3, background: "#D6D0C0", margin: "26px 0" }} />
          <Rtl style={{ color: INK, fontSize: 44, fontWeight: 700, lineHeight: 1.45, opacity: ease(t, 54.64, 0.3) }}>
            طلاب <Marker p={ease(t, 54.8, 0.5)}><span>كتبوا قلقهم</span></Marker> قبل الامتحان بدقايق…
          </Rtl>
          <Sweep t={t} a={53.4} d={0.9} />
        </div>
        <Rtl style={{ marginTop: 60, display: "flex", alignItems: "center", gap: 22, background: C.ok, color: C.bg, fontSize: 62, fontWeight: 700, padding: "18px 46px", borderRadius: 999, scale: pop(t, 55.82, 9), opacity: t > 55.82 ? 1 : 0 }}>
          <span style={{ fontSize: 70 }}>⬆</span> أداؤهم كان أحسن
        </Rtl>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 11. The plan to save + comment question → loop ═════════════ */
const PLAN: { h: string; t: string; e: string }[] = [
  { h: "الساعة ١", t: "ورقة فاضية: العناوين من دماغك", e: "📝" },
  { h: "الساعة ٢", t: "حِل ٣ أسئلة من اللي بيتكرروا", e: "🔁" },
  { h: "الساعة ٣", t: "سيب المذاكرة: كُل، اشرب، امشي", e: "🚶" },
  { h: "آخر عشر دقايق", t: "اكتب قلقك على ورقة", e: "🔓" },
];
const Plan: React.FC = () => {
  const [s, e] = S6.plan;
  const t = useT(s);
  const ask = 58.95;
  const q = ease(t, ask, 0.3);
  const loop = ease(t, VOICE6 + 1.25, 0.3);
  const answer = "٩ الصبح";
  const typed = Math.round(interpolate(t, [60.1, 60.9], [0, answer.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  return (
    <SceneFade t={t} from={s} to={e + 1} inD={0.2}>
      <Background intensity={1.1} />
      <Dust t={t} color={C.hl} n={20} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 300, opacity: 1 - loop }}>
        <div style={{ scale: lerp(1, 0.86, q), translate: `0px ${-q * 40}px` }}>
          <div style={{ position: "relative", overflow: "hidden", width: 940, background: C.card, border: `3px solid ${C.hl}`, borderRadius: 40, padding: "30px 36px", boxSizing: "border-box", scale: pop(t, 57.0, 12), boxShadow: `0 30px 80px ${C.hl}33` }}>
            <Rtl style={{ fontSize: 54, fontWeight: 700, color: C.hl, marginBottom: 14 }}>🔖 آخر ٣ ساعات قبل الامتحان</Rtl>
            {PLAN.map((p, i) => {
              const a = ease(t, 57.2 + i * 0.16, 0.3);
              const last = i === PLAN.length - 1;
              return (
                <div key={p.h} dir="rtl" style={{ display: "flex", alignItems: "center", gap: 18, padding: "18px 0", borderTop: `2px solid ${C.line}`, opacity: a, translate: `${(1 - a) * 60}px 0px` }}>
                  <div style={{ fontSize: 50 }}>{p.e}</div>
                  <div style={{ width: 210, flex: "none", fontSize: 32, fontWeight: 700, color: last ? C.hl : C.brandLight, fontFamily: DISPLAY }}>{p.h}</div>
                  <div style={{ flex: 1, fontSize: 36, fontWeight: 700, color: last ? C.hl : C.ink }}>{p.t}</div>
                </div>
              );
            })}
            <Sweep t={t} a={57.9} d={0.9} />
          </div>
          <div style={{ display: "flex", justifyContent: "center", marginTop: 24 }}>
            <Rtl style={{ fontSize: 50, fontWeight: 700, color: C.bg, background: C.hl, padding: "12px 40px", borderRadius: 999, rotate: "-3deg", scale: pop(t, 58.27, 9), opacity: t > 58.27 ? 1 : 0 }}>احفظها 🔖</Rtl>
          </div>
        </div>
        {/* the one-word comment question */}
        <div style={{ marginTop: 40, display: "flex", flexDirection: "column", alignItems: "center", gap: 22, opacity: q, scale: pop(t, ask, 11) }}>
          <Rtl style={{ fontSize: 70, fontWeight: 700 }}>امتحانك الساعة كام؟</Rtl>
          <div dir="rtl" style={{ width: 760, display: "flex", alignItems: "center", gap: 18, background: C.card2, border: `3px solid ${C.brandLight}`, borderRadius: 999, padding: "16px 20px 16px 30px", boxSizing: "border-box" }}>
            <div style={{ fontSize: 44 }}>💬</div>
            <div style={{ flex: 1, fontSize: 46, fontFamily: BODY, fontWeight: 700 }}>
              {typed ? answer.slice(0, typed) : <span style={{ color: C.muted, fontWeight: 400 }}>اكتب الساعة بس…</span>}
              <span style={{ opacity: Math.floor(t * 3) % 2 }}>▍</span>
            </div>
            <div style={{ width: 80, height: 80, borderRadius: 40, background: typed >= answer.length ? C.hl : C.brand, display: "grid", placeItems: "center" }}>
              <Icon name="send" size={42} color={typed >= answer.length ? C.bg : C.ink} />
            </div>
          </div>
        </div>
      </AbsoluteFill>
      {/* the last frames match the first, so the Reel loops */}
      <AbsoluteFill style={{ opacity: loop }}>
        <HookLook t={0} />
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
          <div style={{ translate: "0px -560px" }}><Digits s={3 * 3600} size={170} color={C.ink} /></div>
        </AbsoluteFill>
        <Center><Book close={0} /></Center>
      </AbsoluteFill>
    </SceneFade>
  );
};

const scene = (k: keyof typeof S6) => ({ from: f(S6[k][0]), durationInFrames: f(S6[k][1]) - f(S6[k][0]) });
const sfx = (sec: number) => f(Math.max(0, sec));

export const Ep6: React.FC = () => {
  const t = useAbs();
  // Tension bed: heartbeat + clock climb to the twist, drop for the care beat, peak again before the reveal.
  const bed = interpolate(t, [0, 30, 41.9, 42.2, 45.5, 50.9, 51.1], [0.35, 0.55, 0.9, 0.15, 0.4, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <Sequence name="Hook" {...scene("hook")}><Hook /></Sequence>
      <Sequence name="Trap" {...scene("trap")}><Trap /></Sequence>
      <Sequence name="Promise" {...scene("promise")}><Promise_ /></Sequence>
      <Sequence name="Hour 1" {...scene("one")}><One /></Sequence>
      <Sequence name="Share" {...scene("share")}><Share /></Sequence>
      <Sequence name="Hour 2" {...scene("two")}><Two /></Sequence>
      <Sequence name="Tawaqqa" {...scene("taw")}><Taw /></Sequence>
      <Sequence name="Hour 3 twist" {...scene("three")}><Three /></Sequence>
      <Sequence name="Paper payoff" {...scene("paper")}><PaperScene /></Sequence>
      <Sequence name="Science" {...scene("science")}><Science /></Sequence>
      <Sequence name="Plan + comment" {...scene("plan")}><Plan /></Sequence>

      <PaperLayer />
      <Hud />
      <LockMeter />
      <Captions lines={L6} />
      <Vignette k={0.55} />
      <Grain />

      <Audio src={staticFile("ep6-voice.mp3")} />

      <Sequence name="sfx heartbeat" from={0} durationInFrames={sfx(51.2)}><Audio src={staticFile("sfx/heart.wav")} loop volume={bed * 0.8} /></Sequence>
      <Sequence name="sfx clock" from={0} durationInFrames={sfx(51.2)}><Audio src={staticFile("sfx/clock.wav")} loop volume={bed * 0.4} /></Sequence>
      <Sequence name="sfx book slam" from={sfx(0.42)}><Audio src={staticFile("sfx/boom.wav")} volume={0.9} /></Sequence>
      <Sequence name="sfx paper" from={sfx(1.17)}><Audio src={staticFile("sfx/whoosh.wav")} volume={0.55} /></Sequence>
      <Sequence name="sfx tip" from={sfx(3.3)}><Audio src={staticFile("sfx/alert.wav")} volume={0.35} /></Sequence>
      <Sequence name="sfx lock" from={sfx(6.63)}><Audio src={staticFile("sfx/ding.wav")} volume={0.4} /></Sequence>
      <Sequence name="sfx glitch" from={sfx(10.19)}><Audio src={staticFile("sfx/glitch.wav")} volume={0.5} /></Sequence>
      {[11.96, 13.05, 13.27, 13.49].map((s) => (
        <Sequence key={s} name={`sfx pop ${s}`} from={sfx(s)}><Audio src={staticFile("sfx/pop.wav")} volume={0.4} /></Sequence>
      ))}
      <Sequence name="sfx locked" from={sfx(14.15)}><Audio src={staticFile("sfx/wrong.wav")} volume={0.3} /></Sequence>
      {[15.9, 27.17, 40.77].map((s) => (
        <Sequence key={s} name={`sfx rewind ${s}`} from={sfx(s)}><Audio src={staticFile("sfx/rewind.wav")} volume={0.45} /></Sequence>
      ))}
      <Sequence name="sfx paper2" from={sfx(17.76)}><Audio src={staticFile("sfx/pop.wav")} volume={0.5} /></Sequence>
      {[18.5, 18.9, 19.3, 19.95, 20.35].map((s) => (
        <Sequence key={s} name={`sfx type ${s}`} from={sfx(s)}><Audio src={staticFile("sfx/tick.wav")} volume={0.35} /></Sequence>
      ))}
      <Sequence name="sfx stuck" from={sfx(20.5)}><Audio src={staticFile("sfx/wrong.wav")} volume={0.4} /></Sequence>
      <Sequence name="sfx open" from={sfx(21.44)}><Audio src={staticFile("sfx/ding.wav")} volume={0.4} /></Sequence>
      <Sequence name="sfx annoy" from={sfx(23.89)}><Audio src={staticFile("sfx/busy.wav")} volume={0.3} /></Sequence>
      <Sequence name="sfx send" from={sfx(26.3)}><Audio src={staticFile("sfx/whoosh.wav")} volume={0.5} /></Sequence>
      <Sequence name="sfx ban" from={sfx(28.63)}><Audio src={staticFile("sfx/boom.wav")} volume={0.6} /></Sequence>
      <Sequence name="sfx solve" from={sfx(29.82)}><Audio src={staticFile("sfx/shutter.wav")} volume={0.5} /></Sequence>
      {[33.2, 33.5, 33.8].map((s) => (
        <Sequence key={s} name={`sfx done ${s}`} from={sfx(s)}><Audio src={staticFile("sfx/ding.wav")} volume={0.3} /></Sequence>
      ))}
      <Sequence name="sfx logo" from={sfx(36.43)}><Audio src={staticFile("sfx/intro-lock.mp3")} volume={0.4} /></Sequence>
      <Sequence name="sfx unlock" from={sfx(40.79)}><Audio src={staticFile("sfx/chime.wav")} volume={0.4} /></Sequence>
      <Sequence name="sfx twist" from={sfx(41.96)}><Audio src={staticFile("sfx/glitch.wav")} volume={0.6} /></Sequence>
      <Sequence name="sfx twist boom" from={sfx(41.96)}><Audio src={staticFile("sfx/boom.wav")} volume={0.6} /></Sequence>
      {[43.3, 43.77, 44.49].map((s) => (
        <Sequence key={s} name={`sfx care ${s}`} from={sfx(s)}><Audio src={staticFile("sfx/pop.wav")} volume={0.45} /></Sequence>
      ))}
      <Sequence name="sfx drone" from={sfx(45.5)} durationInFrames={sfx(5.5)}><Audio src={staticFile("sfx/drone.wav")} volume={0.35} /></Sequence>
      <Sequence name="sfx riser" from={sfx(48.9)}><Audio src={staticFile("sfx/riser.wav")} volume={0.6} /></Sequence>
      <Sequence name="sfx alarm" from={sfx(49.29)}><Audio src={staticFile("sfx/alert.wav")} volume={0.4} /></Sequence>
      <Sequence name="sfx reveal" from={sfx(50.98)}><Audio src={staticFile("sfx/chime.wav")} volume={0.6} /></Sequence>
      <Sequence name="sfx pad" from={sfx(50.98)} durationInFrames={sfx(6)}><Audio src={staticFile("sfx/pad.wav")} volume={0.25} /></Sequence>
      <Sequence name="sfx proof" from={sfx(55.82)}><Audio src={staticFile("sfx/ding.wav")} volume={0.45} /></Sequence>
      <Sequence name="sfx save" from={sfx(58.27)}><Audio src={staticFile("sfx/pop.wav")} volume={0.5} /></Sequence>
      <Sequence name="sfx ask" from={sfx(58.95)}><Audio src={staticFile("sfx/pop.wav")} volume={0.45} /></Sequence>
      {[60.15, 60.4, 60.65, 60.85].map((s) => (
        <Sequence key={s} name={`sfx key ${s}`} from={sfx(s)}><Audio src={staticFile("sfx/tick.wav")} volume={0.4} /></Sequence>
      ))}
    </AbsoluteFill>
  );
};
