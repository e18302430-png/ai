import { Audio } from "@remotion/media";
import React from "react";
import { AbsoluteFill, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Captions } from "../Captions";
import { f } from "../timeline";
import { ar, BODY, C, DISPLAY, ease, Grain, Icon, Logo, pop, Rtl, SceneFade, shake, useT } from "../ui";
import { L12, S12, SURFACE, VOICE12 } from "./timeline";

/*
 * Episode 12 «إنت بتغرق!» — one cinematic metaphor from first frame to last: the student is drowning in
 * the syllabus (400 pages, 15 PDFs, "study everything"), and توقّع is the lifebuoy. The voice is a normal,
 * clear voice from the first word (Ibrahim: no low voice); the water is only a bed under it. Mother loop:
 * «حاجة واحدة بس ممكن تطلّعك» — closed at the surface: stop swimming in everything, hold on to what gets
 * asked. The gasp at the surface is the emotional peak, and the logo appears only there. No grade promise,
 * no leak: the papers are the student's own uploads. The last frame cuts back to the first so the Reel loops.
 */

const useAbs = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return frame / fps;
};
const GOLD = "#FFC857";
const PAPER = "#EEF2F5";
const INK = "#14202E";
const rnd = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/* ═════════════ the water (one continuous layer under every scene until the surface) ═════════════ */
const depthAt = (t: number) => interpolate(t, [0, 5.8, 13.9, 30.6, 37, 48.7, SURFACE], [0.45, 0.62, 0.78, 0.95, 0.7, 0.5, 0.05], clamp);
const mix = (a: number[], b: number[], k: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(",")})`;

const Water: React.FC = () => {
  const t = useAbs();
  const d = depthAt(t);
  const hope = ease(t, 30.6, 1.2) * (1 - ease(t, 48, 1)) * 0.6 + ease(t, 49.5, 3.5);
  const top = mix([40, 120, 170], [6, 26, 48], d);
  const bot = mix([6, 30, 52], [1, 4, 10], d);
  return (
    <AbsoluteFill style={{ background: `linear-gradient(180deg, ${top}, ${bot})`, overflow: "hidden" }}>
      {/* light shafts from the surface */}
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} style={{
          position: "absolute", top: -300, left: 80 + i * 210 + Math.sin(t * 0.35 + i) * 40, width: 120 + rnd(i) * 140, height: 2400,
          background: `linear-gradient(180deg, rgba(190,235,255,${0.22 * (1 - d) + 0.1 + hope * 0.25}), transparent 70%)`,
          rotate: `${-14 + i * 6 + Math.sin(t * 0.5 + i * 2) * 3}deg`, filter: "blur(28px)", transformOrigin: "top center",
        }} />
      ))}
      {/* the light we swim to (gold, grows with hope) */}
      <AbsoluteFill style={{ background: `radial-gradient(900px 520px at 50% -6%, rgba(255,214,140,${0.55 * hope}), transparent 70%)` }} />
      {/* caustic shimmer at the top */}
      <AbsoluteFill style={{ opacity: 0.18 * (1 - d) + 0.06, background: `repeating-radial-gradient(circle at ${50 + Math.sin(t) * 6}% -20%, rgba(255,255,255,.5) 0 2px, transparent 3px 46px)`, maskImage: "linear-gradient(180deg, black, transparent 35%)" }} />
      {/* floating particles */}
      {Array.from({ length: 46 }, (_, i) => {
        const y = (((rnd(i + 9) * 1920 - t * (14 + rnd(i) * 30)) % 1920) + 1920) % 1920;
        return <div key={i} style={{ position: "absolute", left: rnd(i + 3) * 1080, top: y, width: 3 + rnd(i + 5) * 5, height: 3 + rnd(i + 5) * 5, borderRadius: 9, background: "rgba(200,235,255,.35)", filter: "blur(1px)" }} />;
      })}
      {/* rising bubbles */}
      {Array.from({ length: 18 }, (_, i) => {
        const sp = 160 + rnd(i + 40) * 260;
        const y = 1960 - (((t + rnd(i + 20) * 10) * sp) % 2200);
        const x = rnd(i + 30) * 1080 + Math.sin(t * 2 + i) * 14;
        const r = 8 + rnd(i + 50) * 22;
        return <div key={i} style={{ position: "absolute", left: x, top: y, width: r, height: r, borderRadius: "50%", border: "2px solid rgba(220,245,255,.55)", background: "radial-gradient(circle at 35% 30%, rgba(255,255,255,.55), transparent 45%)" }} />;
      })}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 50%, transparent 45%, rgba(0,0,0,.6) 100%)" }} />
    </AbsoluteFill>
  );
};

/** Pages of the syllabus drifting in the water (first half: the weight you're drowning in). */
const Pages: React.FC = () => {
  const t = useAbs();
  const o = (1 - ease(t, 30.4, 0.6)) * 0.85;
  if (o <= 0.01) return null;
  return (
    <AbsoluteFill style={{ opacity: o }}>
      {Array.from({ length: 9 }, (_, i) => {
        const x = rnd(i + 70) * 940 - 60;
        const y = ((rnd(i + 80) * 1900 + t * (18 + rnd(i) * 22)) % 2100) - 200;
        return (
          <div key={i} style={{ position: "absolute", left: x, top: y, width: 210, height: 280, background: PAPER, opacity: 0.16 + rnd(i + 2) * 0.14, borderRadius: 8, rotate: `${Math.sin(t * 0.6 + i) * 25 + i * 30}deg`, filter: "blur(1.5px)", padding: 22, boxSizing: "border-box" }}>
            {[80, 92, 70, 88, 60, 84].map((w, k) => <div key={k} style={{ height: 10, width: `${w}%`, background: "#9AA6B4", borderRadius: 5, marginBottom: 18, marginInlineStart: "auto" }} />)}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

/* ═════════════ shared bits ═════════════ */
const Big: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <Rtl style={{ fontSize: 120, fontWeight: 700, textAlign: "center", lineHeight: 1.15, textShadow: "0 10px 50px rgba(0,0,0,.75)", ...style }}>{children}</Rtl>
);
const Chip: React.FC<{ children: React.ReactNode; color?: string; style?: React.CSSProperties }> = ({ children, color = C.ink, style }) => (
  <Rtl style={{ display: "inline-flex", alignItems: "center", gap: 18, padding: "22px 40px", borderRadius: 999, background: "rgba(6,14,26,.62)", border: `2px solid ${color}55`, backdropFilter: "blur(10px)", fontSize: 58, fontWeight: 700, color, boxShadow: "0 24px 60px rgba(0,0,0,.45)", ...style }}>{children}</Rtl>
);
const Sheet: React.FC<{ title: string; mark?: number; w?: number; tilt?: number; children?: React.ReactNode }> = ({ title, mark = 0, w = 300, tilt = 0, children }) => (
  <div style={{ width: w, height: w * 1.32, background: PAPER, borderRadius: 14, padding: w * 0.09, boxSizing: "border-box", rotate: `${tilt}deg`, boxShadow: "0 30px 70px rgba(0,0,0,.55)", fontFamily: BODY, position: "relative" }}>
    <Rtl style={{ color: INK, fontSize: w * 0.12, fontWeight: 700, marginBottom: w * 0.06 }}>{title}</Rtl>
    {[90, 76, 84, 64, 88, 70].map((wd, k) => (
      <div key={k} style={{ position: "relative", height: w * 0.035, width: `${wd}%`, background: k === 2 ? "#5A6B7E" : "#C3CBD4", borderRadius: 6, marginBottom: w * 0.07, marginInlineStart: "auto" }}>
        {k === 2 && mark > 0 && (
          <svg style={{ position: "absolute", inset: `-${w * 0.07}px -${w * 0.06}px`, overflow: "visible" }} width="112%" height={w * 0.18}>
            <ellipse cx="50%" cy="50%" rx="52%" ry="48%" fill="none" stroke={C.bad} strokeWidth={6} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - mark} />
          </svg>
        )}
      </div>
    ))}
    {children}
  </div>
);
const Stamp: React.FC<{ t: number; at: number; children: React.ReactNode; color?: string; size?: number; rot?: number }> = ({ t, at, children, color = C.bad, size = 78, rot = -8 }) => (
  <Rtl style={{ display: "inline-block", padding: "10px 34px", border: `7px solid ${color}`, color, borderRadius: 18, fontSize: size, fontWeight: 700, rotate: `${rot}deg`, opacity: t >= at ? 1 : 0, scale: t >= at ? interpolate(pop(t, at, 9), [0, 1], [2.4, 1]) : 0, translate: shake(t, at + 0.08, 12, 0.3), background: "rgba(0,0,0,.25)" }}>{children}</Rtl>
);
const Phone: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <div style={{ width: 640, height: 1060, borderRadius: 70, background: "#0C111B", border: "10px solid #1E2636", boxShadow: "0 50px 120px rgba(0,0,0,.6), 0 0 80px rgba(255,200,87,.18)", padding: 40, boxSizing: "border-box", overflow: "hidden", ...style }}>{children}</div>
);
const Ring: React.FC<{ size: number }> = ({ size }) => (
  <div style={{ width: size, height: size, borderRadius: "50%", background: `conic-gradient(${["#F2F2F2", "#E5262B"].flatMap((c) => [c, c]).map((c, i) => `${c} ${i * 25}% ${(i + 1) * 25}%`).join(",")})`, display: "grid", placeItems: "center", boxShadow: "0 30px 80px rgba(0,0,0,.5)", rotate: "45deg" }}>
    <div style={{ width: size * 0.56, height: size * 0.56, borderRadius: "50%", background: "#0B1626", display: "grid", placeItems: "center", rotate: "-45deg", boxShadow: "inset 0 0 30px rgba(0,0,0,.6)" }}>
      <Logo size={size * 0.38} />
    </div>
  </div>
);

/* ═════════════ 1. HOOK: you're drowning ═════════════ */
const Hook: React.FC = () => {
  const [s, e] = S12.hook;
  const t = useT(s);
  const up = ease(t, 1.0, 0.45);
  const stats: [number, React.ReactNode, string][] = [
    [1.1, <>📚 {ar(400)} صفحة</>, C.ink],
    [2.47, <>📄 {ar(15)} PDF · جروب الدفعة</>, "#7EE2A8"],
    [4.69, <>⏰ الامتحان {ar(9)} الصبح</>, C.bad],
  ];
  return (
    <SceneFade t={t} from={s} to={e} inD={0.01}>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: interpolate(up, [0, 1], [700, 300]) }}>
        <Big style={{ fontSize: interpolate(up, [0, 1], [150, 130]), whiteSpace: "nowrap", scale: interpolate(t, [0, 0.25], [1.25, 1], clamp), translate: shake(t, 0.02, 16, 0.4), textShadow: "0 0 60px rgba(120,200,255,.55), 0 12px 50px #000" }}>إنت بتغرق!</Big>
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 640, gap: 34 }}>
        {stats.map(([at, label, color], i) => (
          <div key={i} style={{ opacity: ease(t, at, 0.2), scale: t >= at ? pop(t, at, 10) : 0, translate: `${Math.sin(t * 1.4 + i) * 8}px ${Math.cos(t * 1.1 + i) * 6}px` }}>
            <Chip color={color}>{label}</Chip>
          </div>
        ))}
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 2. MOTHER LOOP: one thing can get you out — locked till the end ═════════════ */
const Loop: React.FC = () => {
  const [s, e] = S12.loop;
  const t = useT(s);
  const glow = 0.5 + 0.5 * Math.sin(t * 4);
  return (
    <SceneFade t={t} from={s} to={e}>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 330, gap: 60 }}>
        <Big style={{ fontSize: 100, opacity: ease(t, 5.97, 0.3) }}>حاجة <span style={{ color: GOLD }}>واحدة</span> بس…</Big>
        <div style={{ scale: pop(t, 6.3, 10), width: 760, padding: "60px 50px", borderRadius: 46, background: "rgba(10,20,34,.7)", border: `3px solid ${GOLD}`, boxShadow: `0 0 ${60 + glow * 60}px ${GOLD}55`, display: "flex", flexDirection: "column", alignItems: "center", gap: 30 }}>
          <Icon name="lock" size={130} color={GOLD} />
          <div style={{ display: "grid", gap: 18, width: "100%" }}>
            {[92, 70].map((w, i) => <div key={i} style={{ height: 50, width: `${w}%`, marginInline: "auto", background: "#C9D3DE", borderRadius: 10, opacity: 0.9 + 0.1 * Math.sin(t * 8 + i) }} />)}
          </div>
          <Rtl style={{ fontSize: 56, fontWeight: 700, color: GOLD, opacity: ease(t, 7.57, 0.3) }}>ممكن تطلّعك 🛟</Rtl>
        </div>
        <Rtl style={{ fontSize: 50, fontWeight: 700, color: "#BFD6EA", opacity: ease(t, 8.64, 0.3) }}>🔒 في آخر الفيديو</Rtl>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 3. THE LIE: «ذاكر كله» ═════════════ */
const Lie: React.FC = () => {
  const [s, e] = S12.lie;
  const t = useT(s);
  const sink = ease(t, 12.26, 1.2);
  const msgs: [number, string][] = [[9.95, "ذاكر كله 📚"], [10.55, "مفيش حاجة مش مهمة"], [11.15, "كله هييجي!! 🔥"]];
  return (
    <SceneFade t={t} from={s} to={e}>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 300, gap: 34 }}>
        {msgs.map(([at, m], i) => (
          <div key={i} style={{ alignSelf: i % 2 ? "flex-start" : "flex-end", marginInline: 90, opacity: ease(t, at, 0.2) * (1 - sink * 0.6), scale: t >= at ? pop(t, at, 11) : 0, translate: `0px ${sink * (380 + i * 140)}px`, rotate: `${sink * (i - 1) * 12}deg` }}>
            <Rtl style={{ background: "#1F6E4C", color: "#EFFFF6", fontSize: 62, fontWeight: 700, padding: "26px 40px", borderRadius: 34, boxShadow: "0 20px 50px rgba(0,0,0,.4)" }}>{m}</Rtl>
          </div>
        ))}
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 260 }}>
        <Big style={{ fontSize: 104, opacity: ease(t, 12.3, 0.3), scale: pop(t, 12.3, 10) }}>وده اللي <span style={{ color: C.bad }}>بيغرّقك</span></Big>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 4. 400 pages → 20 questions ═════════════ */
const Shrink: React.FC = () => {
  const [s, e] = S12.shrink;
  const t = useT(s);
  const k = ease(t, 15.83, 0.6);
  return (
    <SceneFade t={t} from={s} to={e}>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 280 }}>
        <Big style={{ fontSize: 96 }}>
          <span style={{ opacity: 1 - k, textDecoration: k > 0.2 ? "line-through" : "none", textDecorationColor: C.bad }}>{ar(400)} صفحة</span>
        </Big>
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 120 }}>
        <div style={{ position: "relative", width: 620, height: 780 }}>
          {Array.from({ length: 12 }, (_, i) => (
            <div key={i} style={{ position: "absolute", left: 60 + (i - 6) * 10 * (1 - k), top: 40 + i * 14 * (1 - k), width: 500, height: 660, background: PAPER, borderRadius: 12, opacity: i === 11 ? 1 : (1 - k) * 0.95, rotate: `${(rnd(i) - 0.5) * 16 * (1 - k)}deg`, boxShadow: "0 16px 40px rgba(0,0,0,.4)" }} />
          ))}
          <div style={{ position: "absolute", left: 60, top: 40 + 11 * 14 * (1 - k), width: 500, height: 660, padding: 50, boxSizing: "border-box", opacity: k }}>
            <Rtl style={{ color: INK, fontSize: 52, fontWeight: 700 }}>ورقة الامتحان</Rtl>
            <div style={{ height: 4, background: "#C3CBD4", margin: "24px 0" }} />
            <Rtl style={{ color: INK, fontSize: 150, fontWeight: 700, textAlign: "center", scale: pop(t, 16.0, 8) }}>{ar(20)}</Rtl>
            <Rtl style={{ color: "#3B6E9C", fontSize: 70, fontWeight: 700, textAlign: "center" }}>سؤال</Rtl>
          </div>
        </div>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 5. the doctor comes back to the same ideas ═════════════ */
const Repeat: React.FC = () => {
  const [s, e] = S12.repeat;
  const t = useT(s);
  const years = [2022, 2023, 2024];
  return (
    <SceneFade t={t} from={s} to={e}>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 290 }}>
        <Big style={{ fontSize: 92 }}>نفس <span style={{ color: GOLD }}>الأفكار</span> كل سنة</Big>
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 140 }}>
        <div style={{ display: "flex", gap: 24 }}>
          {years.map((y, i) => (
            <div key={y} style={{ opacity: ease(t, 17.8 + i * 0.22, 0.25), translate: `0px ${(1 - ease(t, 17.8 + i * 0.22, 0.4)) * 200 + Math.sin(t * 1.3 + i) * 10}px` }}>
              <Sheet title={ar(y)} w={300} tilt={(i - 1) * 5} mark={ease(t, 18.6 + i * 0.4, 0.45)} />
            </div>
          ))}
        </div>
        <div style={{ marginTop: 50 }}><Stamp t={t} at={19.8} size={70}>↻ اتكرر</Stamp></div>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 6. SHARE: your friend is drowning too ═════════════ */
const Share: React.FC = () => {
  const [s, e] = S12.share;
  const t = useT(s);
  const fly = ease(t, 22.61, 0.5);
  return (
    <SceneFade t={t} from={s} to={e}>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 320, gap: 60 }}>
        <Big style={{ fontSize: 88 }}>صاحبك <span style={{ color: "#7EC8FF" }}>بيغرق معاك؟</span></Big>
        <div style={{ scale: pop(t, 21.0, 10) * (1 + 0.04 * Math.sin(t * 8)), width: 260, height: 260, borderRadius: "50%", background: "#25D366", display: "grid", placeItems: "center", boxShadow: "0 0 70px #25D36688" }}>
          <Icon name="send" size={140} color="#fff" />
        </div>
        <div style={{ opacity: fly, translate: `${(1 - fly) * 300}px ${(1 - fly) * 120}px` }}>
          <Rtl style={{ background: "#1F6E4C", color: "#EFFFF6", fontSize: 56, fontWeight: 700, padding: "24px 38px", borderRadius: 32 }}>بص ده قبل ما تغرق 👀</Rtl>
        </div>
        <Stamp t={t} at={23.36} color={GOLD} size={72}>فورًا</Stamp>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 7. who tells you which 20? ═════════════ */
const Who: React.FC = () => {
  const [s, e] = S12.who;
  const t = useT(s);
  return (
    <SceneFade t={t} from={s} to={e}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 200 }}>
        <Rtl style={{ fontSize: 520, fontWeight: 700, color: GOLD, lineHeight: 1, scale: pop(t, 24.2, 9), textShadow: `0 0 80px ${GOLD}77`, rotate: `${Math.sin(t * 2) * 4}deg` }}>؟</Rtl>
        <Big style={{ fontSize: 100, opacity: ease(t, 25.19, 0.25), scale: pop(t, 25.19, 10) }}>أنهي {ar(20)}؟</Big>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 8. not the tutor, not the group, not «FINAL 2» ═════════════ */
const NotThem: React.FC = () => {
  const [s, e] = S12.notThem;
  const t = useT(s);
  const items: [number, string][] = [[26.22, "👨‍🏫 المستر"], [27.07, "💬 جروب الدفعة"], [28.17, "📄 ملخص FINAL 2.pdf"]];
  const sink = ease(t, 30.1, 0.5);
  return (
    <SceneFade t={t} from={s} to={e}>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 380, gap: 56 }}>
        {items.map(([at, label], i) => {
          const x = t >= at + 0.45;
          return (
            <div key={i} style={{ position: "relative", opacity: ease(t, at, 0.2) * (x ? 0.55 : 1) * (1 - sink), scale: t >= at ? pop(t, at, 11) : 0, translate: `0px ${sink * 500}px` }}>
              <Chip style={{ fontSize: 66, padding: "28px 52px", color: x ? "#9AA6B4" : C.ink }}>{label}</Chip>
              {x && <div style={{ position: "absolute", left: 30, right: 30, top: "50%", height: 9, borderRadius: 5, background: C.bad, transformOrigin: "right", scale: `${ease(t, at + 0.45, 0.25)} 1` }} />}
              {x && <div style={{ position: "absolute", left: -120, top: "50%", translate: "0 -50%", scale: interpolate(pop(t, at + 0.45, 8), [0, 1], [2, 1]) }}><Icon name="x" size={100} color={C.bad} /></div>}
            </div>
          );
        })}
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 9. your own papers ═════════════ */
const Yours: React.FC = () => {
  const [s, e] = S12.yours;
  const t = useT(s);
  const rise = ease(t, 30.65, 1.1);
  return (
    <SceneFade t={t} from={s} to={e} inD={0.15}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 120 }}>
        <div style={{ translate: `0px ${(1 - rise) * 260}px`, filter: `drop-shadow(0 0 ${50 * rise}px ${GOLD})` }}>
          <Sheet title="ورقك إنت" w={420} mark={ease(t, 31.0, 0.5)} />
        </div>
        <Big style={{ marginTop: 50, color: GOLD, opacity: ease(t, 30.7, 0.25), scale: pop(t, 30.7, 10) }}>ورقك إنت.</Big>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 10. upload them to توقّع ═════════════ */
const Upload: React.FC = () => {
  const [s, e] = S12.upload;
  const t = useT(s);
  const files: [number, string][] = [[31.95, "📄 امتحانات السنين اللي فاتت"], [33.5, "📘 الملزمة"], [34.25, "🎙️ كلام الدكتور في المحاضرة"]];
  const go = ease(t, 35.8, 0.4);
  return (
    <SceneFade t={t} from={s} to={e}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 160 }}>
        <Phone style={{ scale: interpolate(ease(t, 31.85, 0.5), [0, 1], [0.85, 1]) }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18, marginTop: 30 }}>
            <Logo size={150} />
            <Rtl style={{ fontSize: 64, fontWeight: 700 }}>توقّع</Rtl>
          </div>
          <div style={{ display: "grid", gap: 26, marginTop: 60 }}>
            {files.map(([at, label], i) => {
              const k = ease(t, at, 0.45);
              return (
                <div key={i} style={{ opacity: k, translate: `0px ${(1 - k) * 420}px` }}>
                  <Rtl style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#151C2B", border: "2px solid #2A3550", borderRadius: 26, padding: "24px 28px", fontSize: 40, fontWeight: 700 }}>
                    <span>{label}</span>
                    {t > at + 0.5 && <span style={{ color: C.ok, scale: pop(t, at + 0.5, 10) }}>✓</span>}
                  </Rtl>
                </div>
              );
            })}
          </div>
          <div style={{ marginTop: 50, scale: t >= 35.8 ? pop(t, 35.8, 9) : 0.9, opacity: 0.4 + go * 0.6 }}>
            <Rtl style={{ background: `linear-gradient(90deg, ${GOLD}, #FF9F43)`, color: "#1B1206", textAlign: "center", fontSize: 50, fontWeight: 700, padding: "30px 0", borderRadius: 30, boxShadow: `0 0 ${50 * go}px ${GOLD}` }}>ارفعهم على توقّع ⬆️</Rtl>
          </div>
        </Phone>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 11. in minutes: topics, what the doctor repeated, tonight's plan ═════════════ */
const Results: React.FC = () => {
  const [s, e] = S12.results;
  const t = useT(s);
  const topics: [string, number][] = [["الفكرة الأولى", 0.92], ["الفكرة التانية", 0.78], ["الفكرة التالتة", 0.61]];
  const plan = [`${ar(9)}م · أهم موضوع`, `${ar(10)}م · اللي الدكتور كرّره`, `${ar(11)}م · اختبر نفسك`];
  return (
    <SceneFade t={t} from={s} to={e}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 160 }}>
        <Phone>
          <Rtl style={{ fontSize: 54, fontWeight: 700, color: GOLD, opacity: ease(t, 37.3, 0.25) }}>⚡ في دقايق</Rtl>
          <div style={{ display: "grid", gap: 20, marginTop: 30 }}>
            {topics.map(([n, p], i) => (
              <div key={i} style={{ opacity: ease(t, 38.2 + i * 0.25, 0.25) }}>
                <Rtl style={{ fontSize: 36, fontWeight: 700, marginBottom: 10 }}>{n}</Rtl>
                <div dir="rtl" style={{ height: 22, borderRadius: 11, background: "#1E2738" }}>
                  <div style={{ height: "100%", width: `${p * 100 * ease(t, 38.3 + i * 0.25, 0.6)}%`, borderRadius: 11, background: i === 0 ? C.bad : i === 1 ? GOLD : C.brandLight }} />
                </div>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 30, opacity: ease(t, 39.2, 0.2), scale: t >= 39.2 ? pop(t, 39.2, 10) : 0 }}>
            <Rtl style={{ background: "#3A1A12", border: `2px solid ${C.bad}`, color: "#FFD9D2", fontSize: 34, fontWeight: 700, padding: "18px 22px", borderRadius: 20 }}>⚠️ الدكتور سأل فيها قبل كده (×{ar(3)})</Rtl>
          </div>
          <div style={{ display: "grid", gap: 14, marginTop: 30 }}>
            {plan.map((p, i) => (
              <Rtl key={i} style={{ fontSize: 36, fontWeight: 700, background: "#151C2B", borderRadius: 18, padding: "16px 22px", opacity: ease(t, 40.45 + i * 0.3, 0.25), translate: `${(1 - ease(t, 40.45 + i * 0.3, 0.35)) * -80}px 0px` }}>🕘 {p}</Rtl>
            ))}
          </div>
        </Phone>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 12. explains on the board, tests you, until you really get it ═════════════ */
const Board: React.FC = () => {
  const [s, e] = S12.board;
  const t = useT(s);
  const quiz = ease(t, 43.56, 0.3);
  const ok = t >= 44.55;
  return (
    <SceneFade t={t} from={s} to={e}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 160 }}>
        <div style={{ width: 900, borderRadius: 40, background: "#0F1A17", border: "8px solid #3B2A1A", boxShadow: "0 40px 100px rgba(0,0,0,.6)", padding: 50, boxSizing: "border-box" }}>
          <Rtl style={{ fontSize: 46, fontWeight: 700, color: GOLD }}>📋 السبورة الذكية</Rtl>
          <div style={{ display: "grid", gap: 22, marginTop: 30, opacity: 1 - quiz * 0.75 }}>
            {["١. الفكرة في سطر", "٢. ليه بتحصل", "٣. مثال محلول"].map((l, i) => {
              const k = ease(t, 42.25 + i * 0.35, 0.4);
              return <Rtl key={i} style={{ fontSize: 50, fontWeight: 700, color: "#E9F2EC", clipPath: `inset(0 0 0 ${(1 - k) * 100}%)` }}>{l}</Rtl>;
            })}
          </div>
          <div style={{ marginTop: 30, opacity: quiz, translate: `0px ${(1 - quiz) * 40}px` }}>
            <Rtl style={{ fontSize: 44, fontWeight: 700, color: "#fff", marginBottom: 18 }}>🎯 اختبر نفسك</Rtl>
            {["أ) …", "ب) …", "ج) …"].map((o, i) => (
              <Rtl key={i} style={{ fontSize: 42, fontWeight: 700, padding: "16px 24px", borderRadius: 18, marginBottom: 12, background: ok && i === 1 ? "#14432D" : "#16221E", border: `2px solid ${ok && i === 1 ? C.ok : "#2A3A33"}`, color: ok && i === 1 ? "#BFF5D6" : "#C8D6CF" }}>{o} {ok && i === 1 ? "✓" : ""}</Rtl>
            ))}
          </div>
        </div>
        <Big style={{ fontSize: 80, marginTop: 40, color: C.ok, opacity: ease(t, 44.6, 0.25), scale: t >= 44.6 ? pop(t, 44.6, 10) : 0 }}>فاهم بجد ✓</Big>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 13. comment: the day of your exam ═════════════ */
const Comment: React.FC = () => {
  const [s, e] = S12.comment;
  const t = useT(s);
  const cursor = Math.floor(t * 2.5) % 2 === 0;
  return (
    <SceneFade t={t} from={s} to={e}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 260, gap: 50 }}>
        <Big style={{ fontSize: 110, scale: pop(t, 46.25, 10) }}>امتحانك إمتى؟</Big>
        <Rtl style={{ fontSize: 90, fontWeight: 700, padding: "30px 70px", borderRadius: 34, border: `4px dashed ${GOLD}`, background: "rgba(6,14,26,.6)", opacity: ease(t, 47.25, 0.25) }}>
          يوم <span style={{ color: GOLD }}>____</span><span style={{ opacity: cursor ? 1 : 0 }}>|</span>
        </Rtl>
        <Rtl style={{ fontSize: 50, fontWeight: 700, color: "#BFD6EA", opacity: ease(t, 47.4, 0.25) }}>💬 اكتب اليوم بس في الكومنت</Rtl>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 14. the one thing: stop swimming in everything — hold on ═════════════ */
const Grab: React.FC = () => {
  const [s, e] = S12.grab;
  const t = useT(s);
  const down = ease(t, 48.9, 1.6);
  const pull = ease(t, 52.45, 1.1);
  return (
    <SceneFade t={t} from={s} to={e} outD={0.05}>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 270 }}>
        <Big style={{ fontSize: 86, opacity: ease(t, 48.85, 0.3) * (1 - ease(t, 50.3, 0.3)) }}>الحاجة <span style={{ color: GOLD }}>الوحيدة</span> اللي تطلّعك؟</Big>
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 270 }}>
        <Big style={{ fontSize: 80, opacity: ease(t, 50.4, 0.3) * (1 - ease(t, 52.4, 0.2)) }}>تبطّل تعوم في <span style={{ color: C.bad }}>كل حاجة</span>…</Big>
      </AbsoluteFill>

      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 260 }}>
        <div style={{ translate: `${Math.sin(t * 1.6) * 14}px ${interpolate(down, [0, 1], [-1300, 0]) - pull * 700}px`, rotate: `${Math.sin(t * 1.2) * 6}deg`, filter: `drop-shadow(0 0 ${40 + 40 * Math.sin(t * 3)}px ${GOLD}88)` }}>
          <Ring size={460} />
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 1180 }}>
        <Big style={{ fontSize: 86, opacity: ease(t, 52.45, 0.25), scale: t >= 52.45 ? pop(t, 52.45, 10) : 0, color: GOLD }}>وتمسك في اللي بيتسأل.</Big>
      </AbsoluteFill>
      {/* rush of bubbles while we're pulled up */}
      <AbsoluteFill style={{ opacity: pull }}>
        {Array.from({ length: 30 }, (_, i) => {
          const y = 2000 - ((t - 52.45) * (900 + rnd(i) * 900) + rnd(i + 3) * 400);
          return <div key={i} style={{ position: "absolute", left: rnd(i + 7) * 1080, top: y, width: 14 + rnd(i + 1) * 30, height: 14 + rnd(i + 1) * 30, borderRadius: "50%", border: "3px solid rgba(230,248,255,.7)" }} />;
        })}
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 15. THE SURFACE: air, dawn, توقّع ═════════════ */
const Surface: React.FC = () => {
  const [s, e] = S12.surface;
  const t = useT(s);
  const k = ease(t, SURFACE, 0.6);
  return (
    <SceneFade t={t} from={s} to={e} inD={0.01} outD={0.01}>
      <AbsoluteFill style={{ background: "linear-gradient(180deg, #FFB36B 0%, #FF8A65 32%, #7A5C8F 62%, #1C3557 100%)" }} />
      <AbsoluteFill style={{ background: `radial-gradient(520px 520px at 50% 64%, rgba(255,236,170,${0.9 * k}), transparent 70%)` }} />
      {/* the water line */}
      <AbsoluteFill style={{ top: 1180, background: "linear-gradient(180deg, rgba(40,90,140,.85), #0B1E33)", borderTop: "4px solid rgba(255,255,255,.55)" }}>
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} style={{ position: "absolute", left: 540 - (120 + ((t * 120 + i * 90) % 600)) , top: 10 + i * 4, width: 2 * (120 + ((t * 120 + i * 90) % 600)), height: 30, borderRadius: "50%", border: "2px solid rgba(255,255,255,.35)", opacity: 1 - (((t * 120 + i * 90) % 600) / 600) }} />
        ))}
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 960 }}>
        <div style={{ translate: `0px ${Math.sin(t * 2) * 10}px`, rotate: `${Math.sin(t * 1.3) * 4}deg` }}><Ring size={400} /></div>
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 230, gap: 26 }}>
        <Rtl style={{ fontSize: 190, fontWeight: 700, color: "#fff", textShadow: "0 10px 60px rgba(120,40,0,.6)", scale: t >= 53.88 ? pop(t, 53.88, 9) : 0 }}>توقّع</Rtl>
        <Rtl style={{ fontSize: 76, fontWeight: 700, color: "#2B1608", opacity: ease(t, 54.69, 0.3), translate: `0px ${(1 - ease(t, 54.69, 0.4)) * 30}px` }}>طوق نجاتك الليلة دي 🛟</Rtl>
        <Rtl style={{ marginTop: 20, fontSize: 56, fontWeight: 700, color: "#fff", background: "rgba(20,10,4,.55)", padding: "18px 44px", borderRadius: 999, opacity: ease(t, 56.15, 0.25), scale: t >= 56.15 ? pop(t, 56.15, 10) : 0 }}>اللينك في البايو ↗</Rtl>
      </AbsoluteFill>
      {/* the gasp: white flash as we break the surface */}
      <AbsoluteFill style={{ background: "#fff", opacity: interpolate(t, [SURFACE, SURFACE + 0.06, SURFACE + 0.5], [0, 0.9, 0], clamp) }} />
    </SceneFade>
  );
};

/** Last half second: back under the water with the hook, so the Reel loops into its first frame. */
const LoopBack: React.FC = () => {
  const t = useAbs();
  if (t < VOICE12 + 1.15) return null;
  return (
    <AbsoluteFill>
      <Water />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 700 }}>
        <Big style={{ fontSize: 150, whiteSpace: "nowrap", textShadow: "0 0 60px rgba(120,200,255,.55), 0 12px 50px #000" }}>إنت بتغرق!</Big>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const scene = (k: keyof typeof S12) => ({ from: f(S12[k][0]), durationInFrames: f(S12[k][1]) - f(S12[k][0]) });
const sfx = (sec: number) => f(Math.max(0, sec));
const K = (name: string) => staticFile(`sfx/kit/${name}.mp3`);

export const Ep12: React.FC = () => {
  const t = useAbs();
  // The water is a bed UNDER the voice (never on it): quiet, gone at the surface.
  const under = (t < SURFACE ? 0.32 : 0) * ease(t, 0, 0.01);
  const tension = interpolate(t, [0, 20, 30.6], [0.28, 0.36, 0], clamp);
  const hopeBed = interpolate(t, [30.6, 48.7, SURFACE, VOICE12 + 1.6], [0.12, 0.22, 0.4, 0.3], clamp);
  return (
    <AbsoluteFill style={{ background: "#020A14", fontFamily: DISPLAY }}>
      {t < SURFACE + 0.4 && <Water />}
      {t < 31 && <Pages />}
      <Sequence name="Hook: you're drowning" {...scene("hook")}><Hook /></Sequence>
      <Sequence name="Loop: one thing" {...scene("loop")}><Loop /></Sequence>
      <Sequence name="The lie: study everything" {...scene("lie")}><Lie /></Sequence>
      <Sequence name="400 pages → 20 questions" {...scene("shrink")}><Shrink /></Sequence>
      <Sequence name="Same ideas every year" {...scene("repeat")}><Repeat /></Sequence>
      <Sequence name="Share" {...scene("share")}><Share /></Sequence>
      <Sequence name="Which 20?" {...scene("who")}><Who /></Sequence>
      <Sequence name="Not them" {...scene("notThem")}><NotThem /></Sequence>
      <Sequence name="Your papers" {...scene("yours")}><Yours /></Sequence>
      <Sequence name="Upload to Tawaqqa" {...scene("upload")}><Upload /></Sequence>
      <Sequence name="Results in minutes" {...scene("results")}><Results /></Sequence>
      <Sequence name="Board + quiz" {...scene("board")}><Board /></Sequence>
      <Sequence name="Comment" {...scene("comment")}><Comment /></Sequence>
      <Sequence name="Grab the lifebuoy" {...scene("grab")}><Grab /></Sequence>
      <Sequence name="Surface: Tawaqqa" {...scene("surface")}><Surface /></Sequence>
      <LoopBack />

      <Captions lines={L12} />
      <Grain />

      <Audio src={staticFile("ep12-voice.mp3")} />

      <Sequence name="bed underwater" from={0} durationInFrames={sfx(SURFACE)}><Audio src={staticFile("sfx/underwater.wav")} loop volume={under} /></Sequence>
      <Sequence name="bed heartbeat" from={0} durationInFrames={sfx(30.6)}><Audio src={staticFile("sfx/heart.wav")} loop volume={tension} /></Sequence>
      <Sequence name="bed hope" from={sfx(30.6)}><Audio src={staticFile("sfx/pad.wav")} loop volume={hopeBed} /></Sequence>

      <Sequence name="sfx slam hook" from={0}><Audio src={K("cinematic-slam-big")} volume={0.7} /></Sequence>
      <Sequence name="sfx bubbles" from={sfx(0.25)}><Audio src={staticFile("sfx/bubbles.wav")} volume={0.45} /></Sequence>
      <Sequence name="sfx 400" from={sfx(1.1)}><Audio src={K("impact-medium-hard")} volume={0.5} /></Sequence>
      {[2.5, 2.8, 3.1].map((x) => <Sequence key={x} name={`sfx pdf ${x}`} from={sfx(x)}><Audio src={K("pop-small-bubble")} volume={0.45} /></Sequence>)}
      <Sequence name="sfx 9 AM" from={sfx(4.69)}><Audio src={K("impact-deep-hard")} volume={0.55} /></Sequence>
      <Sequence name="sfx lock" from={sfx(6.3)}><Audio src={K("zip-in-medium")} volume={0.5} /></Sequence>
      {[9.95, 10.55, 11.15].map((x) => <Sequence key={x} name={`sfx msg ${x}`} from={sfx(x)}><Audio src={K("pop-small-bubble")} volume={0.45} /></Sequence>)}
      <Sequence name="sfx sink" from={sfx(12.26)}><Audio src={K("whoosh-slow-hard")} volume={0.45} /></Sequence>
      <Sequence name="sfx pages" from={sfx(14.0)}><Audio src={K("swish-medium")} volume={0.45} /></Sequence>
      <Sequence name="sfx 20" from={sfx(15.83)}><Audio src={K("impact-heavy-hard")} volume={0.6} /></Sequence>
      {[18.6, 19.0, 19.4].map((x) => <Sequence key={x} name={`sfx circle ${x}`} from={sfx(x)}><Audio src={K("swish-soft")} volume={0.4} /></Sequence>)}
      <Sequence name="sfx stamp repeat" from={sfx(19.8)}><Audio src={K("impact-medium-firm")} volume={0.55} /></Sequence>
      <Sequence name="sfx share" from={sfx(21.0)}><Audio src={K("pop-medium-in")} volume={0.55} /></Sequence>
      <Sequence name="sfx send" from={sfx(22.61)}><Audio src={K("swish-hard")} volume={0.45} /></Sequence>
      <Sequence name="sfx فورا" from={sfx(23.36)}><Audio src={K("impact-light-firm")} volume={0.55} /></Sequence>
      <Sequence name="sfx ?" from={sfx(24.2)}><Audio src={K("impact-deep-firm")} volume={0.55} /></Sequence>
      {[26.67, 27.52, 28.62].map((x) => <Sequence key={x} name={`sfx X ${x}`} from={sfx(x)}><Audio src={staticFile("sfx/wrong.wav")} volume={0.4} /></Sequence>)}
      <Sequence name="sfx riser yours" from={sfx(28.7)}><Audio src={K("riser-2s-soft")} volume={0.45} /></Sequence>
      <Sequence name="sfx yours" from={sfx(30.7)}><Audio src={K("sting-airy-short")} volume={0.5} /></Sequence>
      <Sequence name="sfx app" from={sfx(31.9)}><Audio src={K("sting-tech-short")} volume={0.45} /></Sequence>
      {[32.0, 33.55, 34.3].map((x) => <Sequence key={x} name={`sfx file ${x}`} from={sfx(x)}><Audio src={K("pop-small-in")} volume={0.45} /></Sequence>)}
      <Sequence name="sfx upload" from={sfx(35.8)}><Audio src={K("notification-success-ding-ding")} volume={0.45} /></Sequence>
      <Sequence name="sfx results" from={sfx(38.25)}><Audio src={K("notification-success-sparkle")} volume={0.4} /></Sequence>
      <Sequence name="sfx doctor" from={sfx(39.2)}><Audio src={K("pop-medium-in")} volume={0.45} /></Sequence>
      <Sequence name="sfx plan" from={sfx(40.45)}><Audio src={K("swish-medium")} volume={0.4} /></Sequence>
      <Sequence name="sfx chalk" from={sfx(42.25)} durationInFrames={sfx(1.2)}><Audio src={K("keyboard-typing-quick-medium")} volume={0.35} /></Sequence>
      <Sequence name="sfx correct" from={sfx(44.55)}><Audio src={K("notification-success-pluck")} volume={0.45} /></Sequence>
      <Sequence name="sfx comment" from={sfx(46.25)}><Audio src={K("pop-large-in")} volume={0.5} /></Sequence>
      <Sequence name="sfx ring down" from={sfx(48.9)}><Audio src={K("whoosh-slow-medium")} volume={0.4} /></Sequence>
      <Sequence name="sfx riser surface" from={sfx(SURFACE - 4)}><Audio src={K("riser-4s-strong")} volume={0.45} /></Sequence>
      <Sequence name="sfx pull" from={sfx(52.45)}><Audio src={staticFile("sfx/bubbles.wav")} volume={0.5} /></Sequence>
      <Sequence name="sfx splash" from={sfx(SURFACE)}><Audio src={staticFile("sfx/splash.wav")} volume={0.55} /></Sequence>
      <Sequence name="sfx gasp" from={sfx(SURFACE + 0.04)}><Audio src={staticFile("sfx/gasp.wav")} volume={0.45} /></Sequence>
      <Sequence name="sfx logo" from={sfx(53.88)}><Audio src={K("sting-warm-long")} volume={0.55} /></Sequence>
      <Sequence name="sfx link" from={sfx(56.15)}><Audio src={K("pop-medium-in")} volume={0.45} /></Sequence>
      <Sequence name="sfx slam loop" from={sfx(VOICE12 + 1.15)}><Audio src={K("cinematic-slam-big")} volume={0.5} /></Sequence>
    </AbsoluteFill>
  );
};
