import { Audio } from "@remotion/media";
import { loadFont } from "@remotion/fonts";
import React from "react";
import { AbsoluteFill, interpolate, Sequence, staticFile, useCurrentFrame } from "remotion";
import { f } from "../timeline";
import { Icon, Logo, pop } from "../ui";
import { L27, SC27, TOTAL27 } from "./timeline";

/*
 * Episode 27 — إعلان تحويلي ١٥ ثانية (script: .claude/youtube/scripts/ep27-15s-real.txt).
 * Ibrahim's brief (15 Dec): NOT a screen-demo. One clear, EXCITING episode, راقي, clear Egyptian voice,
 * that makes the student want to go INTO توقّع. Champion DNA: countdown from frame 0 + curiosity + bold
 * kinetic Arabic + strong but tasteful motion/SFX. Voice: Gohary (public/ep27-voice.mp3). ~14.7s.
 * HONEST: real 20 EGP/term offer, no grade promise, no invented numbers.
 */

const ARABIC = "U+0600-06FF, U+0750-077F, U+08A0-08FF, U+200C-200E, U+FB50-FDFF, U+FE70-FEFC";
await Promise.all([
  loadFont({ family: "Heavy", url: staticFile("fonts/cairo-latin-900-normal.woff2"), weight: "900" }),
  loadFont({ family: "Heavy", url: staticFile("fonts/cairo-arabic-900-normal.woff2"), weight: "900", unicodeRange: ARABIC }),
]);
const H = "Heavy, sans-serif";

const BG = "#0A0A0F";
const GOLD = "#FFD400";
const RED = "#E5262B";
const INK = "#F4F4F7";
const DIM = "#9AA0AE";

const Sfx: React.FC<{ at: number; file: string; vol?: number; loop?: boolean; dur?: number }> = ({ at, file, vol = 0.6, loop, dur }) => (
  <Sequence name={file} from={Math.max(0, f(at))} durationInFrames={dur ? f(dur) : undefined} layout="none">
    <Audio src={staticFile(`sfx/kit/${file}`)} volume={vol} loop={loop} />
  </Sequence>
);

/** premium backdrop: deep black, soft gold glow, vignette, fine grain */
const Stage: React.FC = () => {
  const fr = useCurrentFrame();
  const drift = Math.sin(fr / 60) * 10;
  return (
    <AbsoluteFill style={{ background: BG }}>
      <AbsoluteFill style={{ background: `radial-gradient(120% 70% at 50% ${18 + drift / 4}%, rgba(255,212,0,0.10), rgba(255,212,0,0.0) 55%)` }} />
      <AbsoluteFill style={{ background: "radial-gradient(130% 100% at 50% 50%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.65) 100%)" }} />
      <AbsoluteFill style={{ opacity: 0.05, mixBlendMode: "overlay", backgroundImage:
        "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2'/></filter><rect width='100%25' height='100%25' filter='url(%23n)'/></svg>\")" }} />
    </AbsoluteFill>
  );
};

/** ticking exam counter, elegant, monospaced-feel */
const Counter: React.FC<{ big?: boolean; t: number }> = ({ big, t }) => {
  // tick down ~12 counter-seconds per video-second from 08:00:00 (subtle, real-feeling)
  const rem = Math.max(0, 8 * 3600 - Math.floor(t * 12));
  const hh = String(Math.floor(rem / 3600)).padStart(2, "0");
  const mm = String(Math.floor((rem % 3600) / 60)).padStart(2, "0");
  const ss = String(rem % 60).padStart(2, "0");
  return (
    <div style={{ fontFamily: H, color: GOLD, fontSize: big ? 150 : 52, letterSpacing: 2, lineHeight: 1,
      textShadow: "0 0 30px rgba(255,212,0,0.45)", direction: "ltr", fontVariantNumeric: "tabular-nums" }}>
      {hh}:{mm}:{ss}
    </div>
  );
};

/** bottom progress line across the whole 15s */
const Progress: React.FC = () => {
  const fr = useCurrentFrame();
  const w = interpolate(fr, [0, TOTAL27], [0, 100], { extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 6, background: "rgba(255,255,255,0.08)" }}>
      <div style={{ height: "100%", width: `${w}%`, background: GOLD, boxShadow: "0 0 16px rgba(255,212,0,0.6)" }} />
    </div>
  );
};

const Scene: React.FC<{ a: number; b: number; children: React.ReactNode }> = ({ a, b, children }) => {
  const fr = useCurrentFrame();
  const from = f(a), to = f(b);
  if (fr < from - 2 || fr > to + 2) return null;
  const o = interpolate(fr, [from, from + 5, to - 4, to], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return <AbsoluteFill style={{ opacity: o, alignItems: "center", justifyContent: "center" }}>{children}</AbsoluteFill>;
};

const CENTER: React.CSSProperties = { alignItems: "center", justifyContent: "center", textAlign: "center", width: "100%" };

export const Ep27: React.FC = () => {
  const fr = useCurrentFrame();
  const t = fr / 30;

  // hook hit (frame 0): subtle white flash + shake (keep the counter readable from frame 0)
  const flash = interpolate(fr, [0, 1, 4], [0.5, 0.28, 0], { extrapolateRight: "clamp" });
  const shakeAmt = fr < 10 ? (1 - fr / 10) * 10 * Math.sin(fr * 2.5) : 0;

  return (
    <AbsoluteFill style={{ transform: `translate(${shakeAmt}px, ${shakeAmt * 0.5}px)` }}>
      <Stage />

      {/* ===== S1 HOOK ===== */}
      <Scene a={SC27[0]} b={SC27[1]}>
        <div style={CENTER}>
          <div style={{ transform: `scale(${interpolate(fr, [0, 4, 8], [0.72, 1.08, 1], { extrapolateRight: "clamp" })})` }}><Counter big t={t} /></div>
          <div style={{ fontFamily: H, color: INK, fontSize: 120, marginTop: 26, transform: `scale(${pop(t - 0.12, 0, 10)})` }}>تمن ساعات</div>
          {t > 1.9 && (
            <div style={{ fontFamily: H, color: "#fff", background: RED, fontSize: 64, padding: "10px 34px", borderRadius: 16, marginTop: 30,
              transform: `rotate(-4deg) scale(${pop(t - 1.95, 0, 8)})`, boxShadow: "0 12px 40px rgba(229,38,43,0.45)" }}>والامتحان بُكره</div>
          )}
        </div>
      </Scene>

      {/* ===== S2 — متبدأش من أول صفحة ===== */}
      <Scene a={SC27[1]} b={SC27[2]}>
        <div style={CENTER}>
          <div style={{ position: "relative", display: "inline-block", marginBottom: 34 }}>
            <Icon name="book" size={220} color={DIM} />
            {t > 3.0 && <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", transform: `scale(${pop(t - 3.0, 0, 9)})` }}>
              <Icon name="x" size={260} color={RED} /></div>}
          </div>
          <div style={{ fontFamily: H, color: RED, fontSize: 130, transform: `scale(${pop(t - 2.62, 0, 9)})` }}>متبدأش</div>
          <div style={{ fontFamily: H, color: INK, fontSize: 70, marginTop: 8, opacity: interpolate(t, [3.1, 3.4], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>من أول صفحة</div>
        </div>
      </Scene>

      {/* ===== S3 — توقّع يرتّب الفوضى: ابدأ بإيه بالظبط ===== */}
      <Scene a={SC27[2]} b={SC27[3]}>
        <S3 t={t} />
      </Scene>

      {/* ===== S4 — العرض: ٢٠ جنيه الترم كله ===== */}
      <Scene a={SC27[3]} b={SC27[4]}>
        <div style={CENTER}>
          <div style={{ fontFamily: H, color: INK, fontSize: 64, opacity: 0.95 }}>الترم كله</div>
          <div style={{ position: "relative", marginTop: 6 }}>
            <div style={{ fontFamily: H, color: GOLD, fontSize: 340, lineHeight: 1, textShadow: "0 0 50px rgba(255,212,0,0.5)",
              transform: `scale(${pop(t - 7.5, 0, 9)})` }}>٢٠</div>
            {/* shine sweep */}
            <div style={{ position: "absolute", inset: 0, overflow: "hidden" }}>
              <div style={{ position: "absolute", top: 0, bottom: 0, width: 160, background: "linear-gradient(90deg,transparent,rgba(255,255,255,0.55),transparent)",
                transform: "skewX(-18deg)", left: `${interpolate(t, [7.7, 8.6], [-30, 130], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}%` }} /></div>
          </div>
          <div style={{ fontFamily: H, color: INK, fontSize: 60, marginTop: 4 }}>جنيه بس</div>
          <div style={{ fontFamily: H, color: DIM, fontSize: 40, marginTop: 24, opacity: interpolate(t, [8.6, 9.0], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>أقل من تمن حصة درس واحدة</div>
        </div>
      </Scene>

      {/* ===== S5 — CTA ===== */}
      <Scene a={SC27[4]} b={SC27[5]}>
        <div style={CENTER}>
          <div style={{ transform: `scale(${pop(t - 9.9, 0, 10)})`, marginBottom: 26 }}><Logo size={200} /></div>
          <CTApill t={t} />
          <div style={{ fontFamily: H, color: DIM, fontSize: 44, marginTop: 28 }}>اللينك في البايو</div>
        </div>
      </Scene>

      {/* ===== END CARD (loop) ===== */}
      {fr >= f(SC27[5]) && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center",
          opacity: interpolate(fr, [f(SC27[5]), f(SC27[5]) + 6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>
          <div style={CENTER}>
            <Logo size={150} />
            <div style={{ fontFamily: H, color: INK, fontSize: 74, marginTop: 22 }}>ذاكِر الصح… مش كل حاجة.</div>
            <div style={{ marginTop: 30, transform: `scale(${pop(t - 12.1, 0, 10)})` }}>
              <span style={{ fontFamily: H, color: BG, background: GOLD, fontSize: 56, padding: "14px 46px", borderRadius: 999, boxShadow: "0 0 40px rgba(255,212,0,0.5)" }}>جرّبه ببلاش</span>
            </div>
            <div style={{ marginTop: 40, opacity: 0.85 }}><Counter t={t} /></div>
          </div>
        </AbsoluteFill>
      )}

      {/* white hook flash */}
      <AbsoluteFill style={{ background: "#fff", opacity: flash, pointerEvents: "none" }} />
      <Progress />

      {/* ===== captions (word-by-word, skip hook line 0 which is the big title) ===== */}
      <Captions />

      {/* ===== voice ===== */}
      <Sequence name="voice" from={f(0.12)} layout="none"><Audio src={staticFile("ep27-voice.mp3")} volume={1} /></Sequence>

      {/* ===== sound design (premium, understated) ===== */}
      <Sfx at={0} file="boom-drop-soft.mp3" vol={0.75} />
      <Sfx at={0} file="bass-sub-drop-short.mp3" vol={0.55} />
      <Sfx at={0.02} file="time-clock.mp3" vol={0.18} dur={2.5} />
      <Sfx at={1.95} file="impact-medium-soft.mp3" vol={0.5} />
      <Sfx at={2.62} file="impact-heavy-soft.mp3" vol={0.55} />
      <Sfx at={3.0} file="swish-hard.mp3" vol={0.45} />
      <Sfx at={4.05} file="whoosh-slow-medium.mp3" vol={0.45} />
      <Sfx at={5.0} file="swish-soft.mp3" vol={0.4} />
      <Sfx at={5.55} file="notification-success-pluck.mp3" vol={0.5} />
      <Sfx at={7.48} file="whoosh-medium-soft.mp3" vol={0.45} />
      <Sfx at={7.55} file="notification-success-warm.mp3" vol={0.5} />
      <Sfx at={9.9} file="whoosh-medium-soft.mp3" vol={0.4} />
      <Sfx at={12.05} file="notification-success-sparkle.mp3" vol={0.5} />
      {/* soft music bed */}
      <Sequence name="pad" from={0} layout="none"><Audio src={staticFile("sfx/pad.wav")} volume={0.1} loop /></Sequence>
    </AbsoluteFill>
  );
};

/** S3 — chaos of files snaps into a ranked plan: "ابدأ بإيه بالظبط" */
const S3: React.FC<{ t: number }> = ({ t }) => {
  const settle = interpolate(t, [4.9, 5.55], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }); // 0 chaos → 1 ordered
  const icons: Array<["pdf" | "camera" | "mic", number, number]> = [
    ["pdf", -300, -120], ["camera", 320, -60], ["mic", -260, 180],
  ];
  const rows = ["أهم نقطة", "اللي اتكرر", "اختبر نفسك"];
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      <div style={{ fontFamily: H, color: INK, fontSize: 58, position: "absolute", top: 300, opacity: interpolate(t, [4.12, 4.4], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>
        <span style={{ color: GOLD }}>توقّع</span> يرتّبلك
      </div>
      {/* flying chaos icons that fade as the list settles */}
      {icons.map(([n, x, y], i) => (
        <div key={i} style={{ position: "absolute", opacity: (1 - settle) * 0.9,
          transform: `translate(${x * (1 - settle)}px, ${y * (1 - settle)}px) rotate(${(1 - settle) * (i % 2 ? 18 : -18)}deg)` }}>
          <Icon name={n} size={110} color={DIM} />
        </div>
      ))}
      {/* ordered ranked card */}
      <div style={{ width: 760, background: "rgba(255,255,255,0.04)", border: `2px solid ${GOLD}`, borderRadius: 34, padding: 30,
        boxShadow: "0 30px 80px rgba(0,0,0,0.5)", opacity: settle, transform: `translateY(${(1 - settle) * 40}px) scale(${0.9 + settle * 0.1})` }}>
        <div style={{ fontFamily: H, color: GOLD, fontSize: 44, textAlign: "center", marginBottom: 18 }}>ابدأ بإيه بالظبط</div>
        {rows.map((r, i) => {
          const ap = interpolate(t, [5.4 + i * 0.22, 5.62 + i * 0.22], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          return (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 18, flexDirection: "row-reverse",
              background: "rgba(255,212,0,0.06)", borderRadius: 18, padding: "16px 22px", marginBottom: 12, opacity: ap, transform: `translateX(${(1 - ap) * -30}px)` }}>
              <div style={{ fontFamily: H, color: BG, background: GOLD, width: 50, height: 50, borderRadius: 12, display: "grid", placeItems: "center", fontSize: 34 }}>{i + 1}</div>
              <div style={{ fontFamily: H, color: INK, fontSize: 46, flex: 1, textAlign: "right" }}>{r}</div>
              <Icon name="check" size={40} color={GOLD} />
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

const CTApill: React.FC<{ t: number }> = ({ t }) => {
  const pulse = 1 + Math.sin(t * 6) * 0.03;
  return (
    <div style={{ fontFamily: H, color: BG, background: GOLD, fontSize: 70, padding: "22px 70px", borderRadius: 999,
      transform: `scale(${pulse})`, boxShadow: "0 0 50px rgba(255,212,0,0.55)" }}>
      ادخل جرّبه ببلاش
    </div>
  );
};

/** word-by-word captions in the lower safe zone; hook/title words are shown big in-scene so skip line 0 */
const Captions: React.FC = () => {
  const fr = useCurrentFrame();
  const t = fr / 30;
  // show captions for lines 1..4 only (line 0 is the big hook title)
  let active: { t: string; s: number; e: number }[] | null = null;
  for (let li = 1; li < L27.length; li++) {
    const ws = L27[li].words;
    if (t >= ws[0].s - 0.1 && t <= ws[ws.length - 1].e + 0.35) { active = ws; break; }
  }
  if (!active) return null;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 150, display: "flex", gap: 16, flexWrap: "wrap",
      justifyContent: "center", direction: "rtl", padding: "0 70px" }}>
      {active.map((w, i) => {
        const on = t >= w.s - 0.05;
        return (
          <span key={i} style={{ fontFamily: H, fontSize: 56, color: on ? INK : "transparent",
            transform: `translateY(${on ? 0 : 12}px)`, opacity: on ? 1 : 0, transition: "none",
            textShadow: "0 3px 18px rgba(0,0,0,0.6)" }}>{w.t}</span>
        );
      })}
    </div>
  );
};

export default Ep27;
