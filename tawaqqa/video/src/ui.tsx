import { loadFont } from "@remotion/fonts";
import React from "react";
import { FPS } from "./timeline";
import { AbsoluteFill, Easing, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";

const fontFile = (name: string) => staticFile(`fonts/${name}`);
const ARABIC = "U+0600-06FF, U+0750-077F, U+0870-088E, U+0890-0891, U+0897-08E1, U+08E3-08FF, U+200C-200E, U+2010-2011, U+204F, U+2E41, U+FB50-FDFF, U+FE70-FE74, U+FE76-FEFC";
await Promise.all(
  (["400", "700"] as const).flatMap((w) => [
    loadFont({ family: "Readex", url: fontFile(`readex-pro-latin-${w}-normal.woff2`), weight: w }),
    loadFont({ family: "Readex", url: fontFile(`readex-pro-arabic-${w}-normal.woff2`), weight: w, unicodeRange: ARABIC }),
    loadFont({ family: "Plex", url: fontFile(`ibm-plex-sans-arabic-latin-${w}-normal.woff2`), weight: w }),
    loadFont({ family: "Plex", url: fontFile(`ibm-plex-sans-arabic-arabic-${w}-normal.woff2`), weight: w, unicodeRange: ARABIC }),
  ]),
);

export const C = {
  bg: "#0B0E15",
  bg2: "#121827",
  card: "#171D2B",
  card2: "#1F2738",
  line: "rgba(255,255,255,0.09)",
  ink: "#F1F3F8",
  muted: "#9AA1B2",
  brand: "#3A5BE0",
  brandLight: "#8AA4FF",
  hl: "#FFD23F",
  ok: "#4CC38A",
  bad: "#FF5A52",
};
export const DISPLAY = "Readex, Plex, sans-serif";
export const BODY = "Plex, Readex, sans-serif";

const OUT = Easing.bezier(0.16, 1, 0.3, 1);

/** Absolute time (seconds) inside a scene that starts at `start`. */
export const useT = (start: number) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return start + frame / fps;
};

/** 0→1 between seconds a and a+d, eased. */
export const ease = (t: number, a: number, d = 0.45) =>
  interpolate(t, [a, a + d], [0, 1], { easing: OUT, extrapolateLeft: "clamp", extrapolateRight: "clamp" });

/** Springy 0→1 (with a little overshoot) starting at second a. */
export const pop = (t: number, a: number, damping = 11) =>
  spring({ frame: Math.round((t - a) * FPS), fps: FPS, config: { damping, stiffness: 170, mass: 0.7 } });

/** Decaying shake after an impact at second a. */
export const shake = (t: number, a: number, power = 18, dur = 0.45) => {
  if (t < a || t > a + dur) return "0px 0px";
  const k = 1 - (t - a) / dur;
  return `${Math.sin(t * 95) * power * k}px ${Math.cos(t * 77) * power * 0.6 * k}px`;
};

/** Fade a whole scene in and out at its edges. */
export const SceneFade: React.FC<{ t: number; from: number; to: number; children: React.ReactNode; inD?: number; outD?: number }> = ({ t, from, to, children, inD = 0.25, outD = 0.25 }) => {
  const o = Math.min(ease(t, from, inD), 1 - ease(t, to - outD, outD));
  return <AbsoluteFill style={{ opacity: o }}>{children}</AbsoluteFill>;
};

export const Background: React.FC<{ tint?: string; intensity?: number }> = ({ tint = C.brand, intensity = 1 }) => {
  const frame = useCurrentFrame();
  const a = frame / 90;
  return (
    <AbsoluteFill style={{ background: C.bg, overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          background: `radial-gradient(900px 900px at ${50 + Math.sin(a) * 18}% ${28 + Math.cos(a * 0.8) * 8}%, ${tint}${Math.round(60 * intensity).toString(16).padStart(2, "0")}, transparent 70%),
            radial-gradient(800px 800px at ${30 + Math.cos(a * 0.7) * 20}% ${82 + Math.sin(a * 0.9) * 6}%, ${C.brandLight}22, transparent 70%)`,
        }}
      />
      <AbsoluteFill
        style={{
          backgroundImage: `linear-gradient(${C.line} 1px, transparent 1px), linear-gradient(90deg, ${C.line} 1px, transparent 1px)`,
          backgroundSize: "90px 90px",
          backgroundPosition: `0px ${(frame * 0.6) % 90}px`,
          opacity: 0.35,
          maskImage: "radial-gradient(ellipse at 50% 45%, black 20%, transparent 75%)",
        }}
      />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 50%, transparent 55%, rgba(0,0,0,0.65) 100%)" }} />
    </AbsoluteFill>
  );
};

/** Film grain on top of everything. */
export const Grain: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ pointerEvents: "none", opacity: 0.07, mixBlendMode: "overlay" }}>
      <svg width="100%" height="100%">
        <filter id="g">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={frame % 12} />
        </filter>
        <rect width="100%" height="100%" filter="url(#g)" />
      </svg>
    </AbsoluteFill>
  );
};

export const Rtl: React.FC<{ style?: React.CSSProperties; children: React.ReactNode }> = ({ style, children }) => (
  <div dir="rtl" lang="ar" style={{ fontFamily: DISPLAY, color: C.ink, ...style }}>
    {children}
  </div>
);

export const Center: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", ...style }}>{children}</AbsoluteFill>
);

export const Card: React.FC<{ style?: React.CSSProperties; children: React.ReactNode }> = ({ style, children }) => (
  <div
    dir="rtl"
    style={{
      background: `linear-gradient(180deg, ${C.card2}, ${C.card})`,
      border: `2px solid ${C.line}`,
      borderRadius: 40,
      boxShadow: "0 40px 90px rgba(0,0,0,0.45)",
      fontFamily: BODY,
      color: C.ink,
      ...style,
    }}
  >
    {children}
  </div>
);

/** Yellow highlighter swipe behind text, drawn from right to left. */
export const Marker: React.FC<{ p: number; children: React.ReactNode; color?: string }> = ({ p, children, color = C.hl }) => (
  <span style={{ position: "relative", display: "inline-block", padding: "0 10px" }}>
    <span
      style={{
        position: "absolute",
        insetInlineStart: 0,
        top: "4%",
        height: "92%",
        width: `${p * 100}%`,
        background: color,
        opacity: 1,
        borderRadius: 14,
        zIndex: 0,
      }}
    />
    <span style={{ position: "relative", zIndex: 1 }}>{children}</span>
  </span>
);

export const Logo: React.FC<{ size: number; style?: React.CSSProperties }> = ({ size, style }) => (
  <Img src={staticFile("brand/logo.svg")} style={{ width: size, height: size, ...style }} />
);

/** Simple line icons (no emoji font needed). */
export const Icon: React.FC<{ name: "pdf" | "camera" | "mic" | "headphones" | "check" | "moon" | "lock" | "mask" | "repeat" | "alarm" | "send" | "bus" | "x" | "book" | "brain" | "bed"; size?: number; color?: string }> = ({ name, size = 64, color = C.ink }) => {
  const s = { fill: "none", stroke: color, strokeWidth: 2.2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const paths: Record<string, React.ReactNode> = {
    pdf: (<><path {...s} d="M6 2h9l5 5v15H6z" /><path {...s} d="M15 2v5h5" /><path {...s} d="M9 14h6M9 17.5h4" /></>),
    camera: (<><path {...s} d="M3 8h4l2-3h6l2 3h4v12H3z" /><circle {...s} cx="12" cy="13.5" r="3.8" /></>),
    mic: (<><rect {...s} x="9" y="2.5" width="6" height="12" rx="3" /><path {...s} d="M5 11a7 7 0 0 0 14 0M12 18v3.5M8.5 21.5h7" /></>),
    headphones: (<><path {...s} d="M3.5 15v-3a8.5 8.5 0 0 1 17 0v3" /><rect {...s} x="2.5" y="14" width="5" height="7" rx="2" /><rect {...s} x="16.5" y="14" width="5" height="7" rx="2" /></>),
    check: <path {...s} strokeWidth={3} d="M4.5 12.5l5 5L19.5 7" />,
    moon: <path {...s} d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z" />,
    lock: (<><rect {...s} x="5" y="10.5" width="14" height="10" rx="2.5" /><path {...s} d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /></>),
    mask: (<><path {...s} d="M3 8c3-1.5 6-1.5 9 0 3-1.5 6-1.5 9 0 0 6-3 9-6 9-1.5 0-2.2-1.2-3-2.5-.8 1.3-1.5 2.5-3 2.5-3 0-6-3-6-9z" /><path {...s} d="M7 11.5h2.5M14.5 11.5H17" /></>),
    repeat: (<><path {...s} d="M17 2.5l3 3-3 3" /><path {...s} d="M4 11.5v-2a4 4 0 0 1 4-4h12" /><path {...s} d="M7 21.5l-3-3 3-3" /><path {...s} d="M20 12.5v2a4 4 0 0 1-4 4H4" /></>),
    alarm: (<><circle {...s} cx="12" cy="13" r="7.5" /><path {...s} d="M12 9v4l2.5 2.5M3.5 5.5l3-2.5M20.5 5.5l-3-2.5" /></>),
    send: <path {...s} d="M21 3L10 14M21 3l-7 18-4-7-7-4z" />,
    x: <path {...s} strokeWidth={3} d="M6 6l12 12M18 6L6 18" />,
    book: (<><path {...s} d="M4 4.5h6a2 2 0 0 1 2 2V20a2 2 0 0 0-2-2H4z" /><path {...s} d="M20 4.5h-6a2 2 0 0 0-2 2V20a2 2 0 0 1 2-2h6z" /></>),
    brain: (<><path {...s} d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 3 3h.5V4z" /><path {...s} d="M15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-3 3h-.5V4z" /><path {...s} d="M9.5 9H7.5M14.5 9h2M9.5 14H8M14.5 14h1.5" /></>),
    bed: (<><path {...s} d="M3 18V7M3 13h18v5M21 18v-3" /><path {...s} d="M7 13v-2.5a1.5 1.5 0 0 1 1.5-1.5H11v4" /></>),
    bus: (<><rect {...s} x="4" y="3" width="16" height="15" rx="3" /><path {...s} d="M4 11h16M8 21v-3M16 21v-3" /><circle cx="8" cy="14.5" r="1.2" fill={color} /><circle cx="16" cy="14.5" r="1.2" fill={color} /></>),
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      {paths[name]}
    </svg>
  );
};

/** Arabic-Indic digits. */
export const ar = (n: number | string) => String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
