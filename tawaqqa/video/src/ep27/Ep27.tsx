import { Audio } from "@remotion/media";
import React from "react";
import { AbsoluteFill, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Captions } from "../Captions";
import { f } from "../timeline";
import { Background, BODY, C, Card, Center, DISPLAY, ease, Grain, Icon, Logo, pop, Rtl, shake } from "../ui";
import { L27, remainingAt, S27 } from "./timeline";

/*
 * Episode 27 — إعلان تحويلي ٢٥ ثانية (script: .claude/youtube/scripts/ep27b-25s.txt).
 * Ibrahim's notes on v1: voice not clean/premium (was 64kbps → now WAV), animation «سيء جدًا» (was empty
 * → now built on the proven 70k champion ep2 visual system: warm glow bg, HUD counter+bar, rich cards,
 * lit captions), length 25s. Voice: Gohary, warm ([tired]→[warmly]) read, time-compressed to fit.
 * HONEST: real 20 EGP/term, no grade promise, no invented numbers.
 */

const useAbs = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return frame / fps;
};
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/* ═════════ premium one-shot/looped SFX from the CC0 kit ═════════ */
const Sfx: React.FC<{ at: number; file: string; vol?: number; loop?: boolean; dur?: number }> = ({ at, file, vol = 0.6, loop, dur }) => (
  <Sequence name={file} from={Math.max(0, f(at))} durationInFrames={dur ? f(dur) : undefined} layout="none">
    <Audio src={staticFile(`sfx/kit/${file}`)} volume={vol} loop={loop} />
  </Sequence>
);

/* ═════════ HUD: the countdown that runs the whole ad (hero at hook + last hour) ═════════ */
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
  const hero = t < S27.hook[1] || (t >= S27.last[0] && t < S27.last[1]); // center during hook + last hour
  const toTop = (t >= S27.rescue[0] ? ease(t, S27.rescue[0], 0.5) : 0) * (1 - (t >= S27.last[0] ? ease(t, S27.last[0], 0.4) : 0)) * (t < S27.offer[0] ? 1 : 1);
  const gone = ease(t, S27.offer[0] - 0.2, 0.4); // fades out at the offer
  const lastRed = t >= S27.last[0] && t < S27.last[1] ? 0.5 + 0.5 * Math.sin(t * 10) : 0;
  const y = hero ? 0 : interpolate(toTop, [0, 1], [0, -720]);
  const size = hero ? 180 : interpolate(toTop, [0, 1], [180, 112]);
  const slam = ease(t, 0, 0.22);
  const color = lastRed ? `rgb(255,${Math.round(90 + 150 * (1 - lastRed))},${Math.round(82 + 160 * (1 - lastRed))})` : C.ink;
  const filled = clamp01((8 * 3600 - remainingAt(t)) / 3600 / 8);
  const barIn = ease(t, S27.rescue[0] + 0.3, 0.5);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: 1 - gone, filter: `blur(${gone * 12}px)` }}>
      <div style={{ translate: `0px ${y}px`, display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={{ scale: interpolate(slam, [0, 1], [2.2, 1]) * (1 + lastRed * 0.04), translate: shake(t, 0.04, 20), textShadow: `0 0 ${36 + lastRed * 60}px ${lastRed ? C.bad : C.hl}55` }}>
          <Digits s={remainingAt(t)} size={size} color={color} />
        </div>
        <div dir="rtl" style={{ display: "flex", gap: 10, marginTop: 20, opacity: barIn }}>
          {Array.from({ length: 8 }).map((_, i) => {
            const fill = clamp01(filled * 8 - i);
            const last = i === 7;
            return (
              <div key={i} style={{ position: "relative", width: 92, height: 24, borderRadius: 12, background: "rgba(255,255,255,0.1)", overflow: "hidden", border: last ? `2px solid ${C.hl}` : "none", boxShadow: last ? `0 0 ${16 + Math.sin(t * 5) * 7}px ${C.hl}88` : "none" }}>
                <div style={{ position: "absolute", insetInlineStart: 0, top: 0, bottom: 0, width: `${fill * 100}%`, background: C.hl }} />
                {last && <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", fontSize: 18, fontWeight: 700, color: C.hl, fontFamily: DISPLAY }}>؟</div>}
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const Chapter: React.FC<{ from: number; label: string }> = ({ from, label }) => {
  const t = useAbs();
  if (t < from - 0.1) return null;
  return (
    <AbsoluteFill style={{ alignItems: "center", paddingTop: 360 }}>
      <Rtl style={{ fontSize: 60, fontWeight: 700, color: C.bg, background: C.hl, padding: "10px 46px", borderRadius: 999, scale: pop(t, from, 10), boxShadow: `0 16px 50px ${C.hl}55` }}>{label}</Rtl>
    </AbsoluteFill>
  );
};

const SceneWrap: React.FC<{ a: number; b: number; children: React.ReactNode }> = ({ a, b, children }) => {
  const t = useAbs();
  if (t < a - 0.1 || t > b + 0.1) return null;
  const o = Math.min(ease(t, a, 0.28), 1 - ease(t, b - 0.22, 0.22));
  return <AbsoluteFill style={{ opacity: o }}>{children}</AbsoluteFill>;
};

/* ═════════ scenes ═════════ */
const HookExtras: React.FC = () => {
  const t = useAbs();
  const [a, b] = S27.hook;
  return (
    <SceneWrap a={a} b={b}>
      <Center style={{ paddingTop: 640 }}>
        <Rtl style={{ textAlign: "center" }}>
          <div style={{ fontSize: 88, fontWeight: 700, opacity: ease(t, 0.2, 0.3) }}>معاك تمن ساعات.</div>
          <div style={{ marginTop: 34, display: "inline-flex", alignItems: "center", gap: 16, fontSize: 48, fontWeight: 700, background: C.card2, border: `3px solid ${C.bad}`, padding: "12px 32px", borderRadius: 999, scale: pop(t, 1.8, 11), opacity: t > 1.8 ? 1 : 0 }}>
            <Icon name="alarm" size={50} color={C.bad} /> الامتحان بُكره الصبح
          </div>
          <div style={{ marginTop: 30, display: "flex", alignItems: "center", justifyContent: "center", gap: 20, opacity: ease(t, 2.8, 0.3), translate: shake(t, 2.8, 10) }}>
            <div style={{ position: "relative" }}>
              <Icon name="book" size={96} color={C.muted} />
              <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", scale: pop(t, 3.1, 8), opacity: t > 3.1 ? 1 : 0 }}><Icon name="x" size={104} color={C.bad} /></div>
            </div>
            <div style={{ fontSize: 52, fontWeight: 700, color: C.muted }}>الكتاب لسه مقفول</div>
          </div>
        </Rtl>
      </Center>
    </SceneWrap>
  );
};

const Rescue: React.FC = () => {
  const t = useAbs();
  const [a, b] = S27.rescue;
  return (
    <SceneWrap a={a} b={b}>
      <Center style={{ paddingTop: 120 }}>
        <Rtl style={{ textAlign: "center" }}>
          <div style={{ fontSize: 118, fontWeight: 700, color: C.brandLight, scale: pop(t, 4.28, 12) }}>متقلقش.</div>
          <div style={{ marginTop: 26, fontSize: 64, fontWeight: 700, opacity: ease(t, 4.9, 0.3) }}>بس <span style={{ color: C.hl }}>متبدأش</span> من أول صفحة.</div>
        </Rtl>
      </Center>
    </SceneWrap>
  );
};

const PLAN: { n: string; t: string; icon: React.ComponentProps<typeof Icon>["name"]; star?: boolean }[] = [
  { n: "١", t: "أهم النقط بالترتيب", icon: "pdf", star: true },
  { n: "٢", t: "اللي الدكتور كرّرها", icon: "repeat" },
  { n: "٣", t: "اختبر نفسك", icon: "check" },
];
const Plan: React.FC = () => {
  const t = useAbs();
  const [a, b] = S27.plan;
  const filesIn = (k: number) => ease(t, 6.3 + k * 0.22, 0.4);
  return (
    <SceneWrap a={a} b={b}>
      <Background intensity={0.7} />
      <Chapter from={6.3} label="الساعة ١" />
      {/* lecture files drop in, then fade as the ranked list forms */}
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 560, opacity: 1 - ease(t, 7.4, 0.3) }}>
        <Rtl style={{ display: "flex", gap: 24 }}>
          {["محاضرة ١", "محاضرة ٢", "محاضرة ٣"].map((n, k) => (
            <div key={n} style={{ width: 210, height: 264, borderRadius: 24, background: C.card2, border: `2px solid ${C.line}`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, translate: `0px ${(1 - filesIn(k)) * -620}px`, rotate: `${(k - 1) * 5 * (1 - filesIn(k))}deg` }}>
              <Icon name="pdf" size={88} color="#FF6B6B" />
              <div style={{ fontSize: 32, fontWeight: 700, color: C.ink }}>{n}</div>
            </div>
          ))}
        </Rtl>
        <Rtl style={{ marginTop: 32, display: "flex", alignItems: "center", gap: 16, fontSize: 44, fontWeight: 700, color: C.ink, opacity: ease(t, 6.9, 0.3) }}>
          <Logo size={72} /> توقّع بيقرا…
        </Rtl>
      </AbsoluteFill>
      {/* ranked plan card */}
      <Center style={{ opacity: ease(t, 7.5, 0.35) }}>
        <Card style={{ width: 900, padding: "28px 34px" }}>
          <div style={{ fontFamily: DISPLAY, fontSize: 52, fontWeight: 700, color: C.ink, textAlign: "center", marginBottom: 18 }}>أهم النقط — بالترتيب</div>
          {PLAN.map((p, i) => {
            const ap = ease(t, 7.7 + i * 0.26, 0.3);
            return (
              <div key={p.n} style={{ display: "flex", alignItems: "center", gap: 20, padding: "16px 20px", marginTop: i ? 12 : 0, borderRadius: 22, background: p.star ? `${C.hl}1A` : C.card, border: `2px solid ${p.star ? C.hl : C.line}`, opacity: ap, translate: `${(1 - ap) * -40}px 0px` }}>
                <div style={{ width: 62, height: 62, borderRadius: 16, background: p.star ? C.hl : C.brand, color: p.star ? C.bg : C.ink, display: "grid", placeItems: "center", fontSize: 36, fontWeight: 700, fontFamily: DISPLAY, flex: "none" }}>{p.n}</div>
                <div style={{ flex: 1, fontSize: 44, fontWeight: 700, color: C.ink, textAlign: "right", fontFamily: BODY }}>{p.t}</div>
                <Icon name={p.icon} size={44} color={p.star ? C.hl : C.ink} />
              </div>
            );
          })}
        </Card>
      </Center>
    </SceneWrap>
  );
};

const Exams: React.FC = () => {
  const t = useAbs();
  const [a, b] = S27.exams;
  const years = ["٢٠٢٢", "٢٠٢٣", "٢٠٢٤"];
  return (
    <SceneWrap a={a} b={b}>
      <Background tint="#2C7A63" intensity={0.8} />
      <Chapter from={9.95} label="الساعة ٢–٣" />
      <Center style={{ paddingTop: 40 }}>
        <div dir="rtl" style={{ display: "flex", gap: 26 }}>
          {years.map((y, i) => {
            const p = pop(t, 10.3 + i * 0.22, 13);
            const solved = ease(t, 11.2 + i * 0.25, 0.3);
            return (
              <div key={y} style={{ width: 250, height: 330, borderRadius: 26, background: "#EFE8D8", boxShadow: "0 24px 60px rgba(0,0,0,0.4)", scale: p, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16, position: "relative", overflow: "hidden" }}>
                <div style={{ fontFamily: DISPLAY, fontSize: 40, fontWeight: 700, color: "#2b2b2b" }}>امتحان {y}</div>
                {[0, 1, 2].map((r) => <div key={r} style={{ width: 170, height: 10, borderRadius: 5, background: "#C9C0AD" }} />)}
                <div style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 10, background: C.ok, color: "#fff", padding: "8px 20px", borderRadius: 999, fontFamily: DISPLAY, fontSize: 30, fontWeight: 700, opacity: solved, scale: pop(t, 11.2 + i * 0.25, 9) }}>
                  <Icon name="check" size={28} color="#fff" /> اتحل
                </div>
              </div>
            );
          })}
        </div>
      </Center>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-start", paddingTop: 1180, opacity: ease(t, 11.9, 0.3) }}>
        <Rtl style={{ fontSize: 50, fontWeight: 700, color: C.ink }}>اللي <span style={{ color: C.hl }}>بيتكرر</span> كل سنة</Rtl>
      </AbsoluteFill>
    </SceneWrap>
  );
};

const Test: React.FC = () => {
  const t = useAbs();
  const [a, b] = S27.test;
  const wrong = ease(t, 14.4, 0.25); // تغلط
  const explained = ease(t, 15.0, 0.3); // يشرحه تاني
  return (
    <SceneWrap a={a} b={b}>
      <Background intensity={0.7} />
      <Chapter from={13.3} label="الساعة ٤" />
      <Center>
        <Card style={{ width: 860, padding: "34px 36px" }}>
          <div style={{ fontFamily: DISPLAY, fontSize: 48, fontWeight: 700, color: C.ink, textAlign: "center", marginBottom: 22 }}>اختبر نفسك</div>
          {["إجابة أ", "إجابة ب", "إجابة ج"].map((opt, i) => {
            const isWrong = i === 0;
            const isRight = i === 2;
            const show = ease(t, 13.7 + i * 0.2, 0.25);
            const bg = isWrong && wrong > 0.5 ? `${C.bad}22` : isRight && explained > 0.5 ? `${C.ok}22` : C.card;
            const bd = isWrong && wrong > 0.5 ? C.bad : isRight && explained > 0.5 ? C.ok : C.line;
            return (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 18, padding: "18px 22px", marginTop: i ? 12 : 0, borderRadius: 20, background: bg, border: `2px solid ${bd}`, opacity: show, fontFamily: BODY }}>
                <div style={{ flex: 1, fontSize: 42, fontWeight: 700, color: C.ink, textAlign: "right" }}>{opt}</div>
                {isWrong && wrong > 0.5 && <Icon name="x" size={40} color={C.bad} />}
                {isRight && explained > 0.5 && <Icon name="check" size={40} color={C.ok} />}
              </div>
            );
          })}
          <div style={{ marginTop: 20, textAlign: "center", fontFamily: BODY, fontSize: 38, fontWeight: 700, color: C.hl, opacity: explained }}>
            غلطت؟ يشرحهولك تاني 💡
          </div>
        </Card>
      </Center>
    </SceneWrap>
  );
};

const LastHour: React.FC = () => {
  const t = useAbs();
  const [a, b] = S27.last;
  const reveal = ease(t, 17.6, 0.4);
  return (
    <SceneWrap a={a} b={b}>
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 40%, ${C.bad}33, transparent 62%)` }} />
      <Center style={{ paddingTop: 560 }}>
        <Rtl style={{ textAlign: "center" }}>
          <div style={{ fontSize: 76, fontWeight: 700, color: C.bad }}>الساعة الأخيرة؟</div>
          <div style={{ marginTop: 26, fontSize: 48, fontWeight: 700, color: C.ink, opacity: ease(t, 16.8, 0.3) }}>متذاكرش جديد.</div>
          <div style={{ marginTop: 30, display: "inline-block", background: C.card2, border: `2px solid ${C.hl}`, borderRadius: 22, padding: "20px 40px", fontSize: 50, fontWeight: 700, opacity: ease(t, 17.6, 0.3) }}>
            غطّي <span style={{ filter: reveal > 0.5 ? "none" : "blur(10px)", color: C.hl }}>وحلّه من دماغك</span>
          </div>
        </Rtl>
      </Center>
    </SceneWrap>
  );
};

const Offer: React.FC = () => {
  const t = useAbs();
  const [a, b] = S27.offer;
  return (
    <SceneWrap a={a} b={b}>
      <Background intensity={0.8} />
      <Center>
        <Card style={{ width: 820, padding: "44px 40px", display: "flex", flexDirection: "column", alignItems: "center" }}>
          <div style={{ fontFamily: DISPLAY, fontSize: 56, fontWeight: 700, color: C.ink }}>الترم كله</div>
          <div style={{ position: "relative", margin: "4px 0" }}>
            <div style={{ fontFamily: DISPLAY, fontSize: 280, fontWeight: 700, color: C.hl, lineHeight: 1.05, textShadow: `0 0 50px ${C.hl}66`, scale: pop(t, 19.9, 9) }}>٢٠</div>
            <div style={{ position: "absolute", inset: 0, overflow: "hidden" }}>
              <div style={{ position: "absolute", top: 0, bottom: 0, width: 150, background: "linear-gradient(90deg,transparent,rgba(255,255,255,0.5),transparent)", transform: "skewX(-18deg)", left: `${interpolate(t, [20.1, 21.0], [-30, 130], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}%` }} />
            </div>
          </div>
          <div style={{ fontFamily: DISPLAY, fontSize: 56, fontWeight: 700, color: C.ink }}>جنيه بس</div>
          <div style={{ fontFamily: BODY, fontSize: 40, fontWeight: 700, color: C.muted, marginTop: 18, opacity: ease(t, 21.5, 0.3) }}>أقل من تمن حصة درس واحدة</div>
        </Card>
      </Center>
    </SceneWrap>
  );
};

const Cta: React.FC = () => {
  const t = useAbs();
  const [a, b] = S27.cta;
  const pulse = 1 + Math.sin(t * 6) * 0.03;
  return (
    <SceneWrap a={a} b={b}>
      <Background intensity={0.9} />
      <Center>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          <div style={{ scale: pop(t, 22.8, 10), marginBottom: 22 }}><Logo size={170} /></div>
          <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 70, color: C.bg, background: C.hl, padding: "22px 64px", borderRadius: 999, scale: pulse, boxShadow: `0 0 50px ${C.hl}88` }}>ادخل جرّبه ببلاش</div>
          <div style={{ fontFamily: BODY, fontSize: 44, fontWeight: 700, color: C.muted, marginTop: 26 }}>اللينك في البايو</div>
          <div style={{ fontFamily: DISPLAY, fontSize: 40, fontWeight: 700, color: C.ink, marginTop: 30, opacity: ease(t, 24.3, 0.3) }}>ذاكِر الصح… مش كل حاجة.</div>
        </div>
      </Center>
    </SceneWrap>
  );
};

export const Ep27: React.FC = () => {
  const fr = useCurrentFrame();
  const flash = interpolate(fr, [0, 1, 5], [0.45, 0.24, 0], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill>
      <Background tint={C.bad} intensity={0.9} />
      <Hud />
      <HookExtras />
      <Rescue />
      <Plan />
      <Exams />
      <Test />
      <LastHour />
      <Offer />
      <Cta />

      <AbsoluteFill style={{ background: "#fff", opacity: flash, pointerEvents: "none" }} />
      <Captions lines={L27} />
      <Grain />

      {/* voice (clear WAV) */}
      <Sequence name="voice" from={0} layout="none"><Audio src={staticFile("ep27b-voice.wav")} volume={1} /></Sequence>

      {/* SFX — strong on the hits, placed in the gaps between sentences, silent elsewhere */}
      <Sfx at={0} file="boom-drop-strong.mp3" vol={0.8} />
      <Sfx at={0} file="bass-sub-drop-medium.mp3" vol={0.55} />
      <Sfx at={1.8} file="impact-medium-soft.mp3" vol={0.45} />
      <Sfx at={4.26} file="notification-success-warm.mp3" vol={0.4} />
      <Sfx at={6.2} file="whoosh-medium-soft.mp3" vol={0.45} />
      <Sfx at={7.5} file="whoosh-slow-medium.mp3" vol={0.4} />
      <Sfx at={9.9} file="whoosh-medium-soft.mp3" vol={0.45} />
      <Sfx at={11.3} file="notification-success-pluck.mp3" vol={0.45} />
      <Sfx at={13.15} file="whoosh-medium-soft.mp3" vol={0.4} />
      <Sfx at={15.0} file="notification-success-soft.mp3" vol={0.4} />
      <Sfx at={16.0} file="impact-heavy-soft.mp3" vol={0.5} />
      <Sfx at={19.72} file="whoosh-slow-medium.mp3" vol={0.45} />
      <Sfx at={19.9} file="notification-success-warm.mp3" vol={0.45} />
      <Sfx at={22.7} file="notification-success-sparkle.mp3" vol={0.5} />
      {/* music bed, ducked low */}
      <Sequence name="pad" from={0} layout="none"><Audio src={staticFile("sfx/pad.wav")} volume={0.09} loop /></Sequence>
    </AbsoluteFill>
  );
};

export default Ep27;
