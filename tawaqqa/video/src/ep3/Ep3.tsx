import { Audio } from "@remotion/media";
import React from "react";
import { AbsoluteFill, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Captions } from "../Captions";
import { f } from "../timeline";
import { ar, BODY, C, Card, Center, DISPLAY, ease, Grain, Logo, Marker, pop, Rtl, SceneFade, shake, useT } from "../ui";
import { ENV3 } from "./env";
import { CALL_END, L3, S3, TOTAL3 } from "./timeline";

const GREEN = "#2BD46B";
const useAbs = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return frame / fps;
};
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const env = (t: number) => ENV3[Math.max(0, Math.min(ENV3.length - 1, Math.round(t * 30)))] ?? 0;
const scene = (k: keyof typeof S3) => ({ from: f(S3[k][0]), durationInFrames: f(S3[k][1]) - f(S3[k][0]) });

/* ═════════════ Shared pieces ═════════════ */
const CallBg: React.FC<{ t: number; tint?: string }> = ({ t, tint = "#173B2A" }) => (
  <AbsoluteFill style={{ background: `radial-gradient(1100px 1300px at 50% ${30 + Math.sin(t * 0.8) * 4}%, ${tint}, #05070B 72%)` }} />
);

/** The caller: avatar with a ring of bars that moves with her real voice. */
const Caller: React.FC<{ t: number; size?: number; ringing?: boolean }> = ({ t, size = 300, ringing }) => {
  const e = env(t);
  return (
    <div style={{ position: "relative", width: size, height: size }}>
      {ringing &&
        [0, 1, 2].map((i) => {
          const p = ((t * 0.9 + i / 3) % 1);
          return <div key={i} style={{ position: "absolute", inset: 0, borderRadius: "50%", border: `4px solid ${GREEN}`, scale: 1 + p * 0.9, opacity: (1 - p) * 0.7 }} />;
        })}
      {!ringing &&
        Array.from({ length: 48 }).map((_, i) => {
          const a = (i / 48) * Math.PI * 2;
          const wob = 0.55 + 0.45 * Math.sin(i * 1.7 + t * 9);
          const len = 14 + e * 90 * wob;
          return (
            <div
              key={i}
              style={{ position: "absolute", left: size / 2 - 4, top: size / 2 - 4, width: 8, height: len, borderRadius: 4, background: GREEN, opacity: 0.85, transformOrigin: "4px 4px", rotate: `${(a * 180) / Math.PI + 180}deg`, translate: `0px 0px`, transform: `translateY(${size / 2 + 12}px)` }}
            />
          );
        })}
      <div style={{ position: "absolute", inset: 0, borderRadius: "50%", background: "linear-gradient(160deg,#3B4A63,#1A2130)", display: "grid", placeItems: "center", fontSize: size * 0.48, boxShadow: `0 0 ${40 + e * 80}px ${GREEN}55`, border: "6px solid rgba(255,255,255,0.12)" }}>👩‍🎓</div>
    </div>
  );
};

/** Big spoken words, shown on screen when the line is the point of the shot. */
const Hero: React.FC<{ t: number; at: number; children: React.ReactNode; color?: string; size?: number; top?: number; out?: number }> = ({ t, at, children, color = C.ink, size = 120, top = 310, out }) => {
  if (t < at - 0.02) return null;
  const s = pop(t, at, 9);
  const o = out ? 1 - ease(t, out, 0.2) : 1;
  return (
    <AbsoluteFill style={{ alignItems: "center", paddingTop: top, opacity: o }}>
      <Rtl style={{ fontSize: size, fontWeight: 700, color, scale: interpolate(s, [0, 1], [1.2, 1]), textAlign: "center", lineHeight: 1.15, textShadow: "0 10px 40px rgba(0,0,0,0.6)", padding: "0 50px" }}>{children}</Rtl>
    </AbsoluteFill>
  );
};

const Chip: React.FC<{ t: number; at: number; children: React.ReactNode; bg?: string; color?: string; top?: number }> = ({ t, at, children, bg = C.hl, color = C.bg, top = 330 }) => (
  <AbsoluteFill style={{ alignItems: "center", paddingTop: top }}>
    <Rtl style={{ fontSize: 58, fontWeight: 700, color, background: bg, padding: "12px 42px", borderRadius: 999, scale: t < at ? 0 : pop(t, at, 10), boxShadow: `0 16px 50px ${bg}55` }}>{children}</Rtl>
  </AbsoluteFill>
);

/* ═════════════ HUD: phone status bar + the one-minute call countdown ═════════════ */
const Hud: React.FC = () => {
  const t = useAbs();
  if (t >= CALL_END) return null;
  const dropping = t > 46.9;
  const bars = dropping ? Math.max(0, 4 - Math.floor((t - 46.9) / 1.1)) : 4;
  // «عندي دقيقة واحدة» → 1:00 that hits 0:00 exactly when the call drops.
  const left = t < 2.09 ? 60 : Math.max(0, 60 * (1 - (t - 2.09) / (CALL_END - 2.09)));
  const pillIn = ease(t, 2.09, 0.35);
  const urgent = left < 12 || (t > 27.4 && t < 30.15);
  const blink = urgent ? 0.5 + 0.5 * Math.sin(t * 14) : 0;
  const lockIn = ease(t, 2.7, 0.4);
  const lockFill = clamp01((t - 2.7) / (47.75 - 2.7));
  const lockPulse = [4.0, 13.7, 30.2, 46.6].some((a) => t > a && t < a + 0.6) ? Math.sin(((t * 10) % 6.28)) * 0.5 + 0.5 : 0;
  const mm = `0${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, "0")}`;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div dir="ltr" style={{ position: "absolute", top: 40, left: 60, right: 60, display: "flex", justifyContent: "space-between", alignItems: "center", fontFamily: DISPLAY, fontWeight: 700, fontSize: 40, color: C.ink }}>
        <span>11:42</span>
        <span style={{ display: "flex", gap: 22, alignItems: "flex-end" }}>
          <span style={{ display: "flex", gap: 6, alignItems: "flex-end" }}>
            {[0, 1, 2, 3].map((i) => <span key={i} style={{ width: 10, height: 12 + i * 9, borderRadius: 3, background: i < bars ? C.ink : "rgba(255,255,255,0.22)" }} />)}
            {bars === 0 && <span style={{ color: C.bad, fontSize: 34, marginLeft: 6 }}>✕</span>}
          </span>
          <span style={{ width: 66, height: 32, borderRadius: 9, border: "3px solid rgba(255,255,255,0.8)", padding: 3, display: "flex" }}>
            <span style={{ width: "22%", background: C.bad, borderRadius: 4 }} />
          </span>
        </span>
      </div>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 118, opacity: pillIn }}>
        <div dir="ltr" style={{ display: "flex", alignItems: "center", gap: 18, padding: "12px 34px", borderRadius: 999, background: urgent ? `rgba(255,90,82,${0.25 + blink * 0.35})` : "rgba(43,212,107,0.18)", border: `3px solid ${urgent ? C.bad : GREEN}`, fontFamily: DISPLAY, fontWeight: 700, fontSize: 46, color: C.ink, scale: interpolate(pillIn, [0, 1], [0.6, 1]) }}>
          <span style={{ width: 20, height: 20, borderRadius: "50%", background: urgent ? C.bad : GREEN, opacity: 0.4 + 0.6 * Math.abs(Math.sin(t * 4)) }} />
          <span style={{ letterSpacing: 2 }}>{mm}</span>
          <span dir="rtl" style={{ fontSize: 34, color: C.muted }}>باقي من المكالمة</span>
        </div>
      </AbsoluteFill>
      {/* open loop: the locked second question fills up until it opens near the end */}
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 210, opacity: lockIn * (1 - ease(t, 47.75, 0.25)) }}>
        <div dir="rtl" style={{ display: "flex", alignItems: "center", gap: 14, fontFamily: DISPLAY, fontWeight: 700, fontSize: 35, color: C.hl, scale: interpolate(lockIn, [0, 1], [0.7, 1]) * (1 + lockPulse * 0.08) }}>
          <span style={{ fontSize: 34, rotate: `${Math.sin(t * 20) * lockPulse * 14}deg` }}>🔒</span>
          <span>السؤال التاني</span>
          <span style={{ width: 230, height: 14, borderRadius: 7, background: "rgba(255,255,255,0.14)", overflow: "hidden" }}>
            <span style={{ display: "block", height: "100%", width: `${lockFill * 100}%`, background: `linear-gradient(90deg, ${C.hl}, #FF9F1C)`, borderRadius: 7, boxShadow: `0 0 16px ${C.hl}` }} />
          </span>
          <span style={{ color: C.muted, fontSize: 30 }}>بيتفتح في الآخر</span>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/* ═════════════ Scenes ═════════════ */
const Ring: React.FC = () => {
  const t = useT(S3.ring[0]);
  // A thumb heads for the red button, freezes at «ماتقفلش!», then slides the call open.
  const toRed = ease(t, 0, 0.35);
  const toGreen = ease(t, 1.1, 0.5);
  const press = t > 1.7 ? ease(t, 1.7, 0.25) : 0;
  const x = interpolate(toGreen, [0, 1], [interpolate(toRed, [0, 1], [120, 235]), -235]);
  const y = interpolate(toRed, [0, 1], [150, 40]) + press * 18;
  return (
    <AbsoluteFill>
      <CallBg t={t} />
      <Hero t={t} at={0} color={C.bad} size={150} top={150}>ماتقفلش!</Hero>
      <Center style={{ marginTop: -120 }}>
        <div style={{ translate: shake(t, 0.05, 14, 0.5) }}>
          <Caller t={t} ringing />
        </div>
        <Rtl style={{ fontSize: 70, fontWeight: 700, marginTop: 70 }}>زميلتك من الدفعة</Rtl>
        <Rtl style={{ fontSize: 42, color: C.muted, marginTop: 10 }}>📍 قدّام لجنة الامتحان · مكالمة واردة</Rtl>
      </Center>
      <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 300 }}>
        <div style={{ position: "relative", display: "flex", gap: 300 }}>
          <div style={{ width: 170, height: 170, borderRadius: "50%", background: GREEN, display: "grid", placeItems: "center", fontSize: 84, scale: 1 + press * 0.15 + Math.sin(t * 10) * 0.03, boxShadow: `0 0 ${50 + press * 80}px ${GREEN}` }}>📞</div>
          <div style={{ width: 170, height: 170, borderRadius: "50%", background: C.bad, display: "grid", placeItems: "center", fontSize: 84, rotate: "135deg", opacity: 1 - toGreen * 0.5 }}>📞</div>
          <div style={{ position: "absolute", left: "50%", top: 60, fontSize: 130, translate: `${x - 65}px ${y}px`, filter: "drop-shadow(0 20px 30px rgba(0,0,0,0.6))" }}>👆</div>
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{ background: GREEN, opacity: t > 1.85 ? 0.35 * (1 - ease(t, 1.85, 0.2)) : 0 }} />
    </AbsoluteFill>
  );
};

const InCall: React.FC<{ t: number; zoom?: number; children?: React.ReactNode }> = ({ t, zoom = 1, children }) => (
  <AbsoluteFill>
    <CallBg t={t} />
    <Center style={{ marginTop: -180, scale: zoom }}>
      <Caller t={t} size={320} />
      <Rtl style={{ fontSize: 66, fontWeight: 700, marginTop: 110 }}>زميلتك من الدفعة</Rtl>
    </Center>
    {children}
  </AbsoluteFill>
);

const Call: React.FC = () => {
  const t = useT(S3.call[0]);
  return (
    <SceneFade t={t} from={S3.call[0]} to={S3.call[1]} inD={0.12}>
      <InCall t={t} zoom={interpolate(t, [2.05, 6.15], [1, 1.08])}>
        <Chip t={t} at={2.09} top={300}>⏳ عندي دقيقة واحدة</Chip>
        <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 520 }}>
          <Rtl style={{ fontSize: 50, color: C.muted, opacity: ease(t, 3.35) }}>🏃‍♀️ لسه خارجة من الامتحان</Rtl>
        </AbsoluteFill>
      </InCall>
    </SceneFade>
  );
};

const Crossed: React.FC = () => {
  const t = useT(S3.crossed[0]);
  const strike = ease(t, 6.9, 0.55);
  const stamp = t > 7.6 ? pop(t, 7.6, 8) : 0;
  const rows = ["الفصل ١ ✓", "الفصل ٢ ✓", "الفصل ٣ ✓", "الفصل ٤ — الجزء الأخير", "الفصل ٥ ✓"];
  return (
    <SceneFade t={t} from={S3.crossed[0]} to={S3.crossed[1]} outD={0.05}>
      <AbsoluteFill style={{ background: "radial-gradient(1000px 1200px at 50% 40%, #2A2340, #07080C 75%)" }} />
      <Center style={{ marginTop: -60 }}>
        <div dir="rtl" style={{ width: 820, background: "#F4EEDD", borderRadius: 26, padding: "50px 60px", rotate: `${-3 + Math.sin(t * 1.5) * 0.6}deg`, boxShadow: "0 40px 100px rgba(0,0,0,0.6)", backgroundImage: "repeating-linear-gradient(transparent 0 108px, #C9D6EA 108px 111px)", fontFamily: BODY, scale: interpolate(ease(t, 6.15, 0.4), [0, 1], [0.85, 1]), translate: shake(t, 8.6, 10) }}>
          <div style={{ fontSize: 46, fontWeight: 700, color: "#3A3550", marginBottom: 20 }}>📒 هذاكر إيه؟</div>
          {rows.map((r, i) => (
            <div key={i} style={{ position: "relative", fontSize: 54, fontWeight: 700, color: i === 3 ? "#1A1D27" : "#5B6275", height: 111, display: "flex", alignItems: "center" }}>
              {r}
              {i === 3 && (
                <>
                  <svg width="700" height="111" style={{ position: "absolute", insetInlineStart: -20, top: 0 }}>
                    <path d="M690 60 C 520 40, 300 80, 20 50" stroke={C.bad} strokeWidth="12" fill="none" strokeLinecap="round" strokeDasharray="760" strokeDashoffset={760 * (1 - strike)} />
                    <path d="M690 40 C 480 75, 260 30, 30 70" stroke={C.bad} strokeWidth="9" fill="none" strokeLinecap="round" strokeDasharray="760" strokeDashoffset={760 * (1 - ease(t, 7.15, 0.45))} />
                  </svg>
                  <div style={{ position: "absolute", insetInlineEnd: -40, top: -30, fontSize: 52, color: C.bad, border: `6px solid ${C.bad}`, borderRadius: 18, padding: "4px 22px", rotate: "-12deg", scale: interpolate(stamp, [0, 1], [2.5, 1]), opacity: clamp01(stamp * 2), background: "#F4EEDDcc" }}>مش مهم 🙄</div>
                </>
              )}
            </div>
          ))}
        </div>
      </Center>
    </SceneFade>
  );
};

const Came: React.FC = () => {
  const t = useT(S3.came[0]);
  const s = pop(t, 9.25, 7);
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 45%, ${C.bad}55, transparent 60%)`, opacity: ease(t, 9.25, 0.1) }} />
      <Center style={{ translate: shake(t, 9.27, 34, 0.5) }}>
        <Rtl style={{ fontSize: 420, fontWeight: 700, color: C.bad, scale: interpolate(s, [0, 1], [3, 1]), textShadow: `0 0 120px ${C.bad}` }}>جه.</Rtl>
      </Center>
    </AbsoluteFill>
  );
};

const Paper: React.FC<{ t: number; at: number; label: string; rot: number; x: number; hot: boolean }> = ({ t, at, label, rot, x, hot }) => {
  const p = ease(t, at, 0.5);
  return (
    <div dir="rtl" style={{ position: "absolute", left: 540 - 300 + x, top: 470, width: 600, height: 780, background: "#FBFAF6", borderRadius: 22, padding: "40px 44px", rotate: `${rot}deg`, translate: `${(1 - p) * 900}px 0px`, opacity: p, boxShadow: "0 30px 80px rgba(0,0,0,0.55)", fontFamily: BODY }}>
      <div style={{ fontSize: 40, fontWeight: 700, color: "#1A1D27", textAlign: "center" }}>{label}</div>
      <div style={{ height: 3, background: "#DDD", margin: "22px 0" }} />
      {[0, 1, 2, 3, 4, 5, 6, 7].map((r) => {
        const isHot = r === 3;
        return (
          <div key={r} style={{ position: "relative", height: 22, borderRadius: 11, background: isHot ? "#1A1D27" : "#D7D3C8", marginTop: 46, width: `${92 - (r % 3) * 14}%`, filter: isHot ? "none" : "blur(1.5px)" }}>
            {isHot && hot && <div style={{ position: "absolute", inset: -22, border: `6px solid ${C.bad}`, borderRadius: 16, boxShadow: `0 0 30px ${C.bad}` }} />}
          </div>
        );
      })}
    </div>
  );
};

const Papers: React.FC = () => {
  const t = useT(S3.papers[0]);
  const hot = t > 10.6;
  const laser = ease(t, 14.4, 0.6);
  const crowd = ease(t, 15.15, 0.35);
  return (
    <SceneFade t={t} from={S3.papers[0]} to={S3.papers[1]} inD={0.05}>
      <AbsoluteFill style={{ background: "radial-gradient(1100px 1300px at 50% 40%, #2B1418, #07080C 75%)" }} />
      <AbsoluteFill style={{ opacity: 1 - crowd * 0.85, filter: `blur(${crowd * 6}px)` }}>
        <Paper t={t} at={13.73} label="امتحان من سنتين" rot={-9} x={-140} hot={hot} />
        <Paper t={t} at={11.0} label="امتحان السنة اللي فاتت" rot={6} x={130} hot={hot} />
        <Paper t={t} at={9.87} label="امتحانك النهارده" rot={-1} x={0} hot={hot} />
        <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
          <path d="M180 760 L 560 780 L 900 740" stroke={C.bad} strokeWidth="8" fill="none" strokeDasharray="900" strokeDashoffset={900 * (1 - laser)} style={{ filter: `drop-shadow(0 0 14px ${C.bad})` }} />
        </svg>
        <Chip t={t} at={14.5} bg={C.bad} color={C.ink} top={300}>🔁 نفس السؤال… ٣ مرات</Chip>
      </AbsoluteFill>
      {/* «والكل كان عارف… إلا إحنا» */}
      <Center style={{ opacity: crowd }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 120px)", gap: 26 }}>
          {Array.from({ length: 30 }).map((_, i) => {
            const me = i === 20;
            const on = t > 15.4 + i * 0.035;
            return (
              <div key={i} style={{ width: 120, height: 120, borderRadius: "50%", display: "grid", placeItems: "center", fontSize: me ? 46 : 60, fontWeight: 700, fontFamily: DISPLAY, color: C.ink, background: me ? (t > 16.55 ? C.bad : "#2A3142") : on ? GREEN : "#2A3142", scale: me && t > 16.55 ? 1.25 + Math.sin(t * 10) * 0.05 : on ? pop(t, 15.4 + i * 0.035, 12) : 0.85, boxShadow: me && t > 16.55 ? `0 0 50px ${C.bad}` : "none" }}>
                {me ? (t > 16.55 ? "إنت" : "") : on ? "✓" : ""}
              </div>
            );
          })}
        </div>
      </Center>
    </SceneFade>
  );
};

const Pattern: React.FC = () => {
  const t = useT(S3.pattern[0]);
  const gridOut = ease(t, 21.6, 0.4);
  const groups = [0, 1, 2, 0, 3, 1, 0, 2, 3, 1, 2, 0, 1, 3, 0, 2];
  const COL = [C.hl, "#6FA8FF", "#FF7AC6", "#4CC38A"];
  const lit = ease(t, 19.9, 0.6);
  return (
    <SceneFade t={t} from={S3.pattern[0]} to={S3.pattern[1]}>
      <AbsoluteFill style={{ background: "radial-gradient(1100px 1300px at 50% 40%, #142040, #07080C 75%)" }} />
      <AbsoluteFill style={{ opacity: 1 - gridOut }}>
        <Hero t={t} at={17.95} size={84} top={300}>الدكتور مش بيخترع 🧠</Hero>
        <Center style={{ marginTop: 120 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 200px)", gap: 24 }}>
            {groups.map((g, i) => (
              <div key={i} dir="rtl" style={{ height: 150, borderRadius: 22, background: lit > 0 ? `${COL[g]}${Math.round(30 + lit * 60).toString(16)}` : "#1F2738", border: `4px solid ${lit > 0 ? COL[g] : "rgba(255,255,255,0.1)"}`, display: "grid", placeItems: "center", fontFamily: DISPLAY, fontWeight: 700, fontSize: 40, color: C.ink, scale: pop(t, 18.1 + i * 0.06, 12) }}>
                {`${ar(2018 + (i % 8))}`}
              </div>
            ))}
          </div>
          <Rtl style={{ fontSize: 64, fontWeight: 700, marginTop: 60, opacity: lit }}>
            <Marker p={ease(t, 20.3, 0.5)}><span style={{ color: C.bg }}>نفس الأفكار</span></Marker> بتلف وترجع
          </Rtl>
        </Center>
      </AbsoluteFill>
      <AbsoluteFill style={{ opacity: gridOut }}>
        <Center style={{ marginTop: -60 }}>
          <div dir="rtl" style={{ display: "flex", gap: 40 }}>
            {[
              { at: 21.9, e: "😎", t: "قفل الامتحان", c: GREEN, mark: "✓" },
              { at: 24.43, e: "😵‍💫", t: "اتلخبط", c: C.bad, mark: "✗" },
            ].map((s) => (
              <Card key={s.t} style={{ width: 400, height: 540, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", border: `5px solid ${s.c}`, scale: t < s.at ? 0 : pop(t, s.at, 11) }}>
                <div style={{ fontSize: 170 }}>{s.e}</div>
                <div style={{ fontSize: 58, fontWeight: 700, marginTop: 20, fontFamily: DISPLAY }}>{s.t}</div>
                <div style={{ fontSize: 110, color: s.c, fontWeight: 700 }}>{s.mark}</div>
              </Card>
            ))}
          </div>
          <Rtl style={{ fontSize: 64, fontWeight: 700, marginTop: 60, scale: t < 25.6 ? 0 : pop(t, 25.6, 10) }}>
            الفرق؟ 👁️ <Marker p={ease(t, 26.3, 0.4)}><span style={{ color: C.bg }}>شاف النمط بدري</span></Marker>
          </Rtl>
        </Center>
      </AbsoluteFill>
    </SceneFade>
  );
};

const Listen: React.FC = () => {
  const t = useT(S3.listen[0]);
  return (
    <SceneFade t={t} from={S3.listen[0]} to={S3.listen[1]} outD={0.12}>
      <InCall t={t} zoom={interpolate(t, [27.4, 30.15], [1.05, 1.3])}>
        <AbsoluteFill style={{ boxShadow: `inset 0 0 ${200 + Math.sin(t * 9) * 60}px ${C.bad}88` }} />
        <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 470 }}>
          <Rtl style={{ display: "flex", gap: 30, fontSize: 70, fontWeight: 700 }}>
            <span style={{ color: GREEN, scale: t < 28.6 ? 0 : pop(t, 28.6) }}>إنت عندك وقت.</span>
            <span style={{ color: C.bad, scale: t < 29.3 ? 0 : pop(t, 29.3) }}>أنا لأ.</span>
          </Rtl>
        </AbsoluteFill>
      </InCall>
    </SceneFade>
  );
};

const App_: React.FC = () => {
  const t = useT(S3.app[0]);
  const files = ["📄 امتحان السنة اللي فاتت", "📄 امتحان من سنتين", "📄 امتحان من ٣ سنين", "📚 محاضراتك"];
  const scan = t > 32.5 && t < 33.4;
  const ranks = [
    { n: "سؤال المقارنة", k: 4 },
    { n: "رسم + شرح", k: 3 },
    { n: "المسألة الطويلة", k: 3 },
    { n: "التعريفات", k: 2 },
  ];
  const showRanks = t > 33.3;
  return (
    <SceneFade t={t} from={S3.app[0]} to={S3.app[1]} outD={0.1}>
      <AbsoluteFill style={{ background: "radial-gradient(1100px 1300px at 50% 35%, #1B2A6B, #07080C 75%)" }} />
      <Center style={{ marginTop: -40 }}>
        <div style={{ width: 860, minHeight: 1040, borderRadius: 60, background: "#0E1320", border: "4px solid rgba(255,255,255,0.14)", boxShadow: "0 50px 120px rgba(0,0,0,0.6)", padding: 46, position: "relative", overflow: "hidden", scale: interpolate(ease(t, 30.15, 0.45), [0, 1], [0.8, 1]) }}>
          <Rtl style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 52, fontWeight: 700 }}>
            <Logo size={74} /> توقّع
          </Rtl>
          {!showRanks &&
            files.map((name, i) => {
              const at = 30.5 + i * 0.45;
              const p = ease(t, at, 0.4);
              return (
                <Rtl key={name} style={{ marginTop: 26, fontSize: 46, fontWeight: 700, background: "#1A2236", borderRadius: 24, padding: "26px 34px", translate: `0px ${(1 - p) * -260}px`, opacity: p, display: "flex", justifyContent: "space-between" }}>
                  <span>{name}</span>
                  <span style={{ color: GREEN }}>{t > at + 0.5 ? "✓" : "…"}</span>
                </Rtl>
              );
            })}
          {scan && <div style={{ position: "absolute", left: 0, right: 0, top: interpolate(t, [32.5, 33.4], [150, 1000]), height: 8, background: C.hl, boxShadow: `0 0 50px 20px ${C.hl}66` }} />}
          {showRanks && (
            <>
              <Rtl style={{ fontSize: 44, color: C.muted, marginTop: 30 }}>🔁 اللي بيتكرر — مترتب:</Rtl>
              {ranks.map((r, i) => {
                const at = 33.4 + i * 0.35;
                const w = ease(t, at, 0.6);
                return (
                  <div key={r.n} dir="rtl" style={{ marginTop: 30, opacity: ease(t, at, 0.2) }}>
                    <Rtl style={{ display: "flex", justifyContent: "space-between", fontSize: 46, fontWeight: 700 }}>
                      <span>{ar(i + 1)}. {r.n}</span>
                      <span style={{ color: C.hl }}>×{ar(r.k)}</span>
                    </Rtl>
                    <div style={{ height: 26, borderRadius: 13, background: "#1A2236", marginTop: 12 }}>
                      <div style={{ height: "100%", width: `${(r.k / 4) * 100 * w}%`, borderRadius: 13, background: i === 0 ? C.hl : C.brandLight }} />
                    </div>
                  </div>
                );
              })}
              <Rtl style={{ marginTop: 44, fontSize: 48, fontWeight: 700, background: GREEN, color: C.bg, borderRadius: 26, padding: "26px 30px", textAlign: "center", scale: t < 35.45 ? 0 : pop(t, 35.45, 10) }}>📝 امتحان تجريبي بنفس أسلوبه</Rtl>
            </>
          )}
        </div>
      </Center>
    </SceneFade>
  );
};

const DontCross: React.FC = () => {
  const t = useT(S3.dontCross[0]);
  return (
    <SceneFade t={t} from={S3.dontCross[0]} to={S3.dontCross[1]} inD={0.05}>
      <AbsoluteFill style={{ background: "radial-gradient(1000px 1200px at 50% 45%, #3A1418, #07080C 75%)" }} />
      <Center style={{ marginTop: -120 }}>
        <div style={{ fontSize: 260, scale: pop(t, 36.6, 8), translate: shake(t, 36.65, 16) }}>✋</div>
        <Rtl style={{ fontSize: 110, fontWeight: 700, marginTop: 10, scale: pop(t, 36.7, 9) }}>ماتشطبش حاجة</Rtl>
        <Rtl style={{ fontSize: 66, fontWeight: 700, marginTop: 50, color: C.hl, opacity: ease(t, 37.4) }}>قبل ما تعرف اتكررت كام مرة</Rtl>
        <Rtl style={{ fontSize: 170, fontWeight: 700, color: C.hl, marginTop: 10, scale: t < 37.9 ? 0 : pop(t, 37.9, 8) }}>×{ar(Math.min(3, Math.max(1, Math.floor((t - 37.6) / 0.15))))}</Rtl>
      </Center>
    </SceneFade>
  );
};

const Like: React.FC = () => {
  const t = useT(S3.like[0]);
  const press = t > 40.13 ? pop(t, 40.13, 7) : 0;
  const liked = t > 40.13;
  return (
    <SceneFade t={t} from={S3.like[0]} to={S3.like[1]}>
      <AbsoluteFill style={{ background: "radial-gradient(1000px 1200px at 50% 45%, #13305A, #07080C 75%)" }} />
      <Hero t={t} at={38.74} size={76} top={310}>لو المكالمة دي فادتك…</Hero>
      <Center style={{ marginTop: 40 }}>
        <div style={{ position: "relative", width: 420, height: 420 }}>
          {liked &&
            Array.from({ length: 14 }).map((_, i) => {
              const a = (i / 14) * Math.PI * 2;
              const p = ease(t, 40.15 + (i % 3) * 0.05, 1.1);
              return <div key={i} style={{ position: "absolute", left: 170, top: 170, fontSize: 70, translate: `${Math.cos(a) * 330 * p}px ${Math.sin(a) * 330 * p - p * 80}px`, opacity: 1 - p, scale: 0.6 + p }}>{i % 2 ? "💙" : "❤️"}</div>;
            })}
          <div style={{ position: "absolute", inset: 0, borderRadius: "50%", background: liked ? C.brand : "#1F2738", border: `8px solid ${liked ? C.brandLight : "rgba(255,255,255,0.2)"}`, display: "grid", placeItems: "center", fontSize: 220, scale: (t < 38.9 ? 0 : pop(t, 38.9, 10)) * (1 + press * 0.12 - (t > 40.0 && t < 40.13 ? 0.1 : 0)), boxShadow: liked ? `0 0 120px ${C.brand}` : "none" }}>👍</div>
        </div>
        <Rtl style={{ fontSize: 96, fontWeight: 700, marginTop: 60, color: liked ? C.brandLight : C.ink }}>اديني لايك</Rtl>
        
        <Rtl style={{ fontSize: 52, marginTop: 34, opacity: ease(t, 41.1), color: C.muted }}>
          عشان أعرف إنها وصلت <span style={{ color: "#53BDEB", fontWeight: 700 }}>✓✓</span>
        </Rtl>
        <Rtl style={{ fontSize: 46, fontWeight: 700, marginTop: 26, color: C.hl, opacity: ease(t, 41.5), scale: t < 41.5 ? 0.8 : pop(t, 41.5, 12) }}>👍 كل لايك بيقرّب المكالمة الجاية 📞</Rtl>
      </Center>
    </SceneFade>
  );
};

const Share: React.FC = () => {
  const t = useT(S3.share[0]);
  const names = ["أحمد", "منة", "يوسف", "مريم", "كريم", "سلمى"];
  const pick = 2;
  const chosen = t > 43.98;
  const sent = t > 45.0;
  return (
    <SceneFade t={t} from={S3.share[0]} to={S3.share[1]}>
      <AbsoluteFill style={{ background: "radial-gradient(1000px 1200px at 50% 45%, #10382A, #07080C 75%)" }} />
      <Hero t={t} at={42.31} size={82} top={300}>📤 ابعتها لحد من دفعتك</Hero>
      <Center style={{ marginTop: 60 }}>
        <Card style={{ width: 830, padding: "44px 40px", scale: interpolate(ease(t, 42.35, 0.45), [0, 1], [0.85, 1]), opacity: ease(t, 42.35, 0.3) }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 34 }}>
            {names.map((n, i) => {
              const me = i === pick;
              const dim = chosen && !me;
              return (
                <div key={n} style={{ display: "flex", flexDirection: "column", alignItems: "center", opacity: dim ? 0.25 : 1, scale: me && chosen ? 1.12 : 1 }}>
                  <div style={{ position: "relative", width: 170, height: 170, borderRadius: "50%", background: ["#7C5CFF", "#FF7AC6", "#2BD46B", "#FFB020", "#3A9BFF", "#FF5A52"][i], display: "grid", placeItems: "center", fontSize: 76, fontWeight: 700, fontFamily: DISPLAY, color: "#fff" }}>
                    {n[0]}
                    {me && chosen && <div style={{ position: "absolute", bottom: -6, right: -6, width: 70, height: 70, borderRadius: "50%", background: GREEN, border: `6px solid ${C.card}`, display: "grid", placeItems: "center", fontSize: 40, scale: pop(t, 43.98, 9) }}>✓</div>}
                  </div>
                  <div style={{ fontSize: 44, fontWeight: 700, marginTop: 14 }}>{n}</div>
                </div>
              );
            })}
          </div>
          <div style={{ marginTop: 40, textAlign: "center", fontSize: 54, fontWeight: 700, fontFamily: DISPLAY, background: sent ? GREEN : C.brand, color: sent ? C.bg : C.ink, borderRadius: 24, padding: "22px 0", opacity: chosen ? 1 : 0.4 }}>{sent ? "اتبعتت ✓" : "إرسال ☝️ لواحد بس"}</div>
        </Card>
        <Rtl style={{ fontSize: 56, fontWeight: 700, marginTop: 44, color: C.hl, opacity: ease(t, 45.2), textAlign: "center", padding: "0 60px" }}>يمكن هو كمان شطب نفس الجزء ✏️</Rtl>
      </Center>
    </SceneFade>
  );
};

/** RGB-split + jitter on the call screen while the line breaks up. */
const Drop: React.FC = () => {
  const t = useT(S3.drop[0]);
  const glitchy = (t > 47.0 && t < 47.35) || (t > 47.7 && t < 47.9) || (t > 49.2 && t < 49.45) || (t > 50.2 && t < 50.4) || t > 52.0;
  const jx = glitchy ? Math.sin(t * 180) * 30 : 0;
  const lens = 1 - ease(t, 48.0, 0.4) * (1 - ease(t, 50.6, 0.3));
  const follow = t > 50.77;
  const followed = t > 51.39;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ translate: `${jx}px 0px`, filter: glitchy ? "saturate(2) hue-rotate(40deg)" : "none" }}>
        <InCall t={t} zoom={1}>
          {glitchy && <AbsoluteFill style={{ background: `repeating-linear-gradient(0deg, rgba(255,0,80,0.18) 0 6px, transparent 6px 22px)`, translate: `0px ${(t * 900) % 22}px` }} />}
        </InCall>
      </AbsoluteFill>
      <Chip t={t} at={47.01} bg={C.bad} color={C.ink} top={300}>📶 الشبكة بتقطع…</Chip>
      {/* the teaser: the second question, still locked */}
      <AbsoluteFill style={{ opacity: 1 - lens, background: "rgba(5,7,11,0.82)" }}>
        <Center>
          <div dir="rtl" style={{ width: 760, background: "#FBFAF6", borderRadius: 26, padding: 50, rotate: "-2deg", fontFamily: BODY, translate: `${jx * 0.5}px 0px` }}>
            <div style={{ fontSize: 56, fontWeight: 700, color: "#1A1D27" }}>السؤال التاني</div>
            {[0, 1, 2, 3].map((r) => <div key={r} style={{ height: 24, borderRadius: 12, background: "#C9C4B6", marginTop: 40, width: `${90 - r * 12}%`, filter: "blur(7px)" }} />)}
            <div style={{ fontSize: 130, textAlign: "center", marginTop: 20 }}>🔒</div>
          </div>
          <Rtl style={{ fontSize: 60, fontWeight: 700, color: C.hl, marginTop: 40 }}>لسه في حاجة لازم تعرفها…</Rtl>
        </Center>
      </AbsoluteFill>
      <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 430, opacity: follow ? 1 : 0 }}>
        <Rtl style={{ fontSize: 64, fontWeight: 700, padding: "26px 70px", borderRadius: 999, background: followed ? "#2A3142" : C.bad, color: C.ink, scale: follow ? pop(t, 50.77, 8) * (1 + (followed ? 0 : Math.sin(t * 16) * 0.04)) : 0, boxShadow: followed ? "none" : `0 0 60px ${C.bad}` }}>
          {followed ? "✓ متابِع — هكلمك تاني" : "➕ تابعني"}
        </Rtl>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const LoopIn: React.FC = () => {
  const frame = useCurrentFrame();
  const o = interpolate(frame, [0, f(0.7) - 1], [0, 1], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ opacity: o }}>
      <Sequence from={-frame}><Ring /></Sequence>
    </AbsoluteFill>
  );
};

const Ended: React.FC = () => {
  const t = useT(S3.ended[0]);
  const end = ease(t, 53.3, 0.4);
  const gone = ease(t, 54.15, 0.15);
  return (
    <AbsoluteFill style={{ background: "#000", opacity: 1 - gone }}>
      <Center style={{ opacity: 1 - end }}>
        <div style={{ width: 200, height: 200, borderRadius: "50%", background: C.bad, display: "grid", placeItems: "center", fontSize: 100, rotate: "135deg" }}>📞</div>
        <Rtl style={{ fontSize: 80, fontWeight: 700, marginTop: 50 }}>انتهت المكالمة</Rtl>
        <div dir="ltr" style={{ fontFamily: DISPLAY, fontSize: 56, color: C.muted, marginTop: 14 }}>00:00</div>
      </Center>
      <Center style={{ opacity: end }}>
        <Logo size={150} />
        <Rtl style={{ fontSize: 66, fontWeight: 700, marginTop: 30, textAlign: "center", lineHeight: 1.4 }}>
          📞 المكالمة الجاية…<br />
          <span style={{ color: C.hl }}>عن السؤال التاني</span>
        </Rtl>
        <Rtl style={{ fontSize: 52, color: C.muted, marginTop: 24 }}>تابع عشان متفوتكش 🔔</Rtl>
        <Rtl style={{ fontSize: 50, fontWeight: 700, marginTop: 30, display: "flex", gap: 24 }}><span style={{ background: "#FF3B6B", padding: "10px 30px", borderRadius: 999, scale: pop(t, 53.6, 10) }}>❤️ لايك</span><span style={{ background: C.brand, padding: "10px 30px", borderRadius: 999, scale: pop(t, 53.8, 10) }}>➕ تابع</span></Rtl>
      </Center>
    </AbsoluteFill>
  );
};


/* ═════════════ Retention layer: re-hooks, like rail, whip cuts, seamless loop ═════════════ */
/** Short stickers that re-open the loop every ~10 s and ask for the like at the relatable moment. */
const STICKERS: { a: number; d: number; text: string; bg: string; color: string; rot: number }[] = [
  { a: 4.0, d: 1.8, text: "🔒 آخر المكالمة فيها أهم حاجة… ماتمشيش", bg: C.hl, color: C.bg, rot: -3 },
  { a: 13.7, d: 1.4, text: "⚠️ استنى… الأهم لسه جاي", bg: C.bad, color: C.ink, rot: 3 },
  { a: 16.6, d: 1.3, text: "❤️ حصلك قبل كده؟ دوس لايك", bg: "#FF3B6B", color: C.ink, rot: -3 },
  { a: 26.4, d: 1.0, text: "👇 الحل في الـ ٥ ثواني الجايين", bg: C.hl, color: C.bg, rot: 2 },
  { a: 46.6, d: 1.2, text: "🔓 السؤال التاني بيتفتح…", bg: C.hl, color: C.bg, rot: -2 },
];
const Stickers: React.FC = () => {
  const t = useAbs();
  const s = STICKERS.find((x) => t >= x.a && t < x.a + x.d);
  if (!s) return null;
  const p = pop(t, s.a, 9);
  const out = ease(t, s.a + s.d - 0.18, 0.18);
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 380 }}>
      <Rtl style={{ fontSize: 50, fontWeight: 700, color: s.color, background: s.bg, padding: "16px 40px", borderRadius: 22, rotate: `${s.rot + Math.sin(t * 7) * 1.2}deg`, scale: interpolate(p, [0, 1], [1.8, 1]) * (1 - out), opacity: clamp01(p * 3) * (1 - out), boxShadow: `0 20px 60px ${s.bg}66, 0 0 0 6px rgba(0,0,0,0.25)`, textAlign: "center" }}>{s.text}</Rtl>
    </AbsoluteFill>
  );
};

/** TikTok-style action rail; each button wakes up when the story asks for it. */
const Rail: React.FC = () => {
  const t = useAbs();
  if (t < 2.7 || t >= CALL_END) return null;
  const inn = ease(t, 2.7, 0.4);
  const liked = t > 40.13;
  const followed = t > 51.39;
  const beat = (a: number, d = 1.4) => (t > a && t < a + d ? 0.5 + 0.5 * Math.sin((t - a) * 14) : 0);
  const items = [
    { k: "like", icon: liked ? "❤️" : "🤍", label: "لايك", glow: Math.max(beat(16.6), beat(38.75, 1.4)), on: liked, at: 40.13 },
    { k: "share", icon: "↗️", label: "شير", glow: beat(42.3, 1.7), on: t > 45.0, at: 45.0 },
    { k: "follow", icon: followed ? "✅" : "➕", label: "تابع", glow: beat(50.7, 0.7), on: followed, at: 51.39 },
  ];
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div style={{ position: "absolute", right: 14, top: 1080, display: "flex", flexDirection: "column", gap: 30, opacity: inn, translate: `${(1 - inn) * 140}px 0px` }}>
        {items.map((it) => (
          <div key={it.k} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
            <div style={{ width: 82, height: 82, borderRadius: "50%", background: it.on ? "rgba(255,59,107,0.25)" : "rgba(10,12,18,0.55)", border: `3px solid ${it.glow ? "#FF3B6B" : "rgba(255,255,255,0.25)"}`, display: "grid", placeItems: "center", fontSize: 42, scale: 1 + it.glow * 0.25 + (t > it.at && t < it.at + 0.5 ? (1 - (t - it.at) / 0.5) * 0.4 : 0), boxShadow: it.glow ? `0 0 ${30 + it.glow * 40}px #FF3B6B` : "none", backdropFilter: "blur(6px)" }}>{it.icon}</div>
            <div dir="rtl" style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 24, color: C.ink, textShadow: "0 2px 8px #000" }}>{it.label}</div>
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

/** Whip-zoom + flash + RGB split at every scene cut. */
const CUTS = Object.values(S3).map((w) => w[0]).filter((x) => x > 0.5 && x < 53);
const Whip: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const t = useAbs();
  const k = Math.max(0, ...CUTS.map((c) => 1 - Math.abs(t - c) / 0.13));
  return (
    <AbsoluteFill style={{ scale: 1 + k * 0.09, filter: k > 0.01 ? `blur(${k * 7}px) saturate(${1 + k})` : undefined }}>
      {children}
      {k > 0.01 && (
        <>
          <AbsoluteFill style={{ background: "#fff", opacity: k * 0.12, mixBlendMode: "overlay" }} />
          <AbsoluteFill style={{ boxShadow: `inset ${k * 30}px 0 0 rgba(255,0,80,0.35), inset ${-k * 30}px 0 0 rgba(0,200,255,0.35)` }} />
        </>
      )}
    </AbsoluteFill>
  );
};

/** Soft moving light leak so no frame is ever static. */
const Leak: React.FC = () => {
  const t = useAbs();
  return <AbsoluteFill style={{ pointerEvents: "none", mixBlendMode: "screen", opacity: 0.18, background: `radial-gradient(700px 500px at ${50 + Math.sin(t * 0.7) * 45}% ${20 + Math.cos(t * 0.5) * 15}%, #FFB86B, transparent 70%)` }} />;
};

/* ═════════════ Composition ═════════════ */
const sfx = (sec: number) => f(Math.max(0, sec));
const S: React.FC<{ at: number; src: string; v: number; dur?: number; loop?: boolean }> = ({ at, src, v, dur, loop }) => (
  <Sequence name={`sfx ${src} ${at}`} from={sfx(at)} durationInFrames={dur ? sfx(dur) : undefined}>
    <Audio src={staticFile(`sfx/${src}`)} volume={v} loop={loop} />
  </Sequence>
);

// Captions are hidden where the same words are already big on screen.
const CAPS = L3.map((l) => (["ماتشطبش حاجة…", "اديني لايك… عشان أعرف إنها وصلت.", "تابعني…", "هكلمك تاني—", "الشبكة بتقطع…", "ولو المكالمة دي فادتك…", "وابعتها لحد من دفعتك…"].includes(l.text) ? { ...l, caption: false } : l));

export const Ep3: React.FC = () => (
  <AbsoluteFill style={{ background: "#000" }}>
    <Whip>
    <Sequence name="Ring + «ماتقفلش!»" {...scene("ring")}><Ring /></Sequence>
    <Sequence name="One minute" {...scene("call")}><Call /></Sequence>
    <Sequence name="The crossed-out part" {...scene("crossed")}><Crossed /></Sequence>
    <Sequence name="«جه.»" {...scene("came")}><Came /></Sequence>
    <Sequence name="Same question 3 years" {...scene("papers")}><Papers /></Sequence>
    <Sequence name="The pattern" {...scene("pattern")}><Pattern /></Sequence>
    <Sequence name="Listen" {...scene("listen")}><Listen /></Sequence>
    <Sequence name="Tawaqqa demo" {...scene("app")}><App_ /></Sequence>
    <Sequence name="Don't cross anything" {...scene("dontCross")}><DontCross /></Sequence>
    <Sequence name="Like" {...scene("like")}><Like /></Sequence>
    <Sequence name="Share to one" {...scene("share")}><Share /></Sequence>
    <Sequence name="Signal drops + follow" {...scene("drop")}><Drop /></Sequence>
    <Sequence name="Call ended" {...scene("ended")}><Ended /></Sequence>
    {/* seamless loop: the phone rings again, landing on the exact first frame */}
    <Sequence name="Loop back to ring" from={TOTAL3 - f(0.7)}><LoopIn /></Sequence>
    </Whip>
    <Leak />
    <Rail />
    <Stickers />

    <Hud />
    <Captions lines={CAPS} />
    <Grain />

    {/* the voice starts on frame 0: no lead-in */}
    <Audio src={staticFile("ep3-voice-raw.mp3")} />

    <S at={0} src="ring.wav" v={0.22} dur={1.9} />
    <S at={0} src="boom.wav" v={0.55} />
    <S at={1.75} src="pop.wav" v={0.6} />
    <S at={2.05} src="whoosh.wav" v={0.4} />
    <S at={6.1} src="whoosh.wav" v={0.45} />
    <S at={6.9} src="wrong.wav" v={0.3} />
    <S at={7.6} src="pop.wav" v={0.5} />
    <S at={9.25} src="boom.wav" v={1} />
    <S at={9.85} src="heart.wav" v={0.45} dur={8} loop />
    {[9.87, 11.0, 13.73].map((s) => <S key={s} at={s} src="whoosh.wav" v={0.45} />)}
    <S at={14.4} src="alert.wav" v={0.35} />
    <S at={16.55} src="wrong.wav" v={0.5} />
    <S at={17.85} src="whoosh.wav" v={0.45} />
    <S at={19.9} src="ding.wav" v={0.35} />
    <S at={21.9} src="ding.wav" v={0.35} />
    <S at={24.43} src="wrong.wav" v={0.4} />
    <S at={25.6} src="riser.wav" v={0.4} />
    <S at={27.4} src="clock.wav" v={0.5} dur={2.75} loop />
    <S at={30.15} src="whoosh.wav" v={0.45} />
    {[30.5, 30.95, 31.4, 31.85].map((s) => <S key={s} at={s} src="pop.wav" v={0.35} />)}
    <S at={32.5} src="tick.wav" v={0.4} />
    {[33.4, 33.75, 34.1, 34.45].map((s) => <S key={s} at={s} src="tick.wav" v={0.35} />)}
    <S at={35.45} src="ding.wav" v={0.45} />
    <S at={36.6} src="boom.wav" v={0.6} />
    <S at={37.9} src="pop.wav" v={0.5} />
    <S at={38.7} src="whoosh.wav" v={0.4} />
    <S at={40.13} src="pop.wav" v={0.7} />
    <S at={40.2} src="chime.wav" v={0.45} />
    <S at={42.3} src="whoosh.wav" v={0.4} />
    <S at={43.98} src="pop.wav" v={0.6} />
    <S at={45.0} src="whoosh.wav" v={0.5} />
    {[47.0, 47.7, 49.2, 50.2, 52.0].map((s) => <S key={s} at={s} src="glitch.wav" v={0.35} />)}
    <S at={48.0} src="riser.wav" v={0.35} />
    <S at={50.77} src="pop.wav" v={0.55} />
    <S at={51.39} src="ding.wav" v={0.45} />
    <S at={CALL_END} src="busy.wav" v={0.5} />
    <S at={53.3} src="intro-lock.mp3" v={0.4} />
    <Sequence name="sfx loop ring" from={TOTAL3 - f(0.7)}><Audio src={staticFile("sfx/ring.wav")} volume={0.22} /></Sequence>
    {[4.0, 13.7, 16.6, 26.4, 46.6].map((s) => <S key={`st${s}`} at={s} src="pop.wav" v={0.4} />)}
    {CUTS.map((c) => <S key={`w${c}`} at={c - 0.1} src="whoosh.wav" v={0.18} />)}
  </AbsoluteFill>
);
