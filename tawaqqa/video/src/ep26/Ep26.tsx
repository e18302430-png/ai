import { Audio } from "@remotion/media";
import { loadFont } from "@remotion/fonts";
import React from "react";
import { AbsoluteFill, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { f } from "../timeline";
import { Logo, pop } from "../ui";
import { L26, SC26, VOICE26 } from "./timeline";

/** one-shot (or looped) sound from the CC0 kit, placed at `at` seconds */
const Sfx: React.FC<{ at: number; file: string; vol?: number; loop?: boolean; dur?: number }> = ({ at, file, vol = 0.6, loop, dur }) => (
  <Sequence name={file} from={Math.max(0, f(at))} durationInFrames={dur ? f(dur) : undefined} layout="none">
    <Audio src={staticFile(`sfx/kit/${file}`)} volume={vol} loop={loop} />
  </Sequence>
);

/*
 * Episode 26 «أولى ثانوي ✋ امتحان توفاس» (script: .claude/youtube/scripts/ep26-tofas.txt).
 * Ibrahim's brief (15 Dec): strong exciting hook + a NEW/innovative animation style, topic = the TOFAS
 * (البرمجة والذكاء الاصطناعي) exam that is live this period; goal = get أولى ثانوي students INTO توقّع.
 * Hook family = «نداء مباشر» / direct call-out (ep24 رقم صادم, ep25 وجع مباشر — not repeated back-to-back).
 * NEW style (innovation): a dark terminal / block-coding / neural-net look in neon — nothing like the
 * warm paper-desk of ep24/ep25. HONEST: no dates (sources conflict), no pass guarantee, no Qureo logo/UI;
 * practice is clearly «توقّع بأسلوب الامتحان — مش أسئلة وزارة ولا الامتحان الحقيقي».
 */

const ARABIC = "U+0600-06FF, U+0750-077F, U+08A0-08FF, U+200C-200E, U+FB50-FDFF, U+FE70-FEFC";
await Promise.all([
  loadFont({ family: "Heavy", url: staticFile("fonts/cairo-latin-900-normal.woff2"), weight: "900" }),
  loadFont({ family: "Heavy", url: staticFile("fonts/cairo-arabic-900-normal.woff2"), weight: "900", unicodeRange: ARABIC }),
]);
const H = "Heavy, sans-serif";
const EMO = "Noto Color Emoji";

const BG = "#070B14";
const CY = "#22D3EE";   // cyan
const LIME = "#A3E635"; // lime
const MAG = "#F472B6";  // magenta
const AMBER = "#FBBF24";
const RED = "#FB5B6B";
const INK = "#E8F0FF";
const DIM = "#8595B6";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

const rnd = (n: number) => { const x = Math.sin(n * 91.337) * 4718.221; return x - Math.floor(x); };
const rise = (t: number, at: number, from = 70) => ({
  opacity: interpolate(t, [at, at + 0.22], [0, 1], clamp),
  transform: `translateY(${interpolate(pop(t, at, 13), [0, 1], [from, 0])}px)`,
});
/** small jittery glitch offset */
const glitch = (t: number, on: boolean, amp = 4) => on ? `translate(${(rnd(Math.floor(t * 40)) - 0.5) * amp}px, ${(rnd(Math.floor(t * 40) + 7) - 0.5) * amp}px)` : "none";

/* ═══ backdrop: deep navy, grid, scanlines, drifting code columns, vignette ═══ */
const Stage: React.FC<{ t: number; tint?: string; children: React.ReactNode }> = ({ t, tint = CY, children }) => (
  <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 26%, #0E1730 0%, ${BG} 60%, #04060C 100%)`, overflow: "hidden" }}>
    {/* grid */}
    <AbsoluteFill style={{ backgroundImage:
      `linear-gradient(${tint}14 1px, transparent 1px), linear-gradient(90deg, ${tint}14 1px, transparent 1px)`,
      backgroundSize: "72px 72px", maskImage: "radial-gradient(ellipse at 50% 40%, #000 35%, transparent 85%)" }} />
    {/* drifting faux-code columns */}
    {Array.from({ length: 7 }).map((_, i) => {
      const x = 60 + i * 150;
      const speed = 40 + (i % 3) * 22;
      const y = ((t * speed + i * 220) % 2300) - 300;
      return <div key={i} style={{ position: "absolute", left: x, top: y, fontFamily: H, fontSize: 22, lineHeight: 1.5, color: tint, opacity: 0.08, letterSpacing: 2, whiteSpace: "pre" }}>
        {"10\n01\n{ }\nif\n<>\n=="}
      </div>;
    })}
    {/* scanlines */}
    <AbsoluteFill style={{ backgroundImage: "repeating-linear-gradient(0deg, rgba(0,0,0,.22) 0 2px, transparent 2px 4px)", opacity: 0.5, mixBlendMode: "multiply" }} />
    {children}
    <AbsoluteFill style={{ boxShadow: "inset 0 0 300px 60px rgba(0,0,0,.65)", pointerEvents: "none" }} />
  </AbsoluteFill>
);

const Scene: React.FC<{ t: number; from: number; to: number; children: React.ReactNode }> = ({ t, from, to, children }) => {
  if (t < from - 0.18 || t > to + 0.35) return null;
  const o = interpolate(t, [from - 0.16, from, to, to + 0.3], [0, 1, 1, 0], clamp);
  return <AbsoluteFill style={{ opacity: o, alignItems: "center", justifyContent: "center" }}>{children}</AbsoluteFill>;
};

const Cursor: React.FC<{ t: number; color?: string; h?: number }> = ({ t, color = CY, h = 54 }) => (
  <span style={{ display: "inline-block", width: 16, height: h, background: color, marginInlineStart: 8, borderRadius: 2,
    opacity: Math.floor(t * 2.2) % 2 ? 1 : 0.15, boxShadow: `0 0 18px ${color}` }} />
);

/* ═══ neon code block (command brick) ═══ */
const Block: React.FC<{ t: number; at: number; label: string; color: string; i: number }> = ({ t, at, label, color, i }) => {
  const p = pop(t, at, 12);
  const pulse = 0.5 + 0.5 * Math.sin((t - at) * 6);
  return (
    <div dir="rtl" style={{ opacity: interpolate(t, [at, at + 0.15], [0, 1], clamp),
      transform: `translateX(${interpolate(p, [0, 1], [i % 2 ? 90 : -90, 0])}px) scale(${interpolate(p, [0, 1], [0.7, 1])})`,
      position: "relative", background: "#0C1526", border: `3px solid ${color}`, borderRadius: 18,
      padding: "20px 30px", margin: "9px 0", minWidth: 620, display: "flex", alignItems: "center", justifyContent: "space-between",
      boxShadow: `0 0 ${18 + pulse * 14}px ${color}66, inset 0 0 20px ${color}14` }}>
      {/* puzzle notch */}
      <div style={{ position: "absolute", insetInlineStart: -3, top: 26, width: 16, height: 34, background: color, borderRadius: 4, boxShadow: `0 0 12px ${color}` }} />
      <span style={{ fontFamily: H, fontSize: 40, color: INK, fontWeight: 900 }}>{label}</span>
      <span style={{ fontFamily: H, fontSize: 26, color, opacity: 0.85 }}>{"</>"}</span>
    </div>
  );
};

/* ═══ the phone (توقّع) ═══ */
const Phone: React.FC<{ t: number; at: number; children: React.ReactNode }> = ({ t, at, children }) => (
  <div style={{ ...rise(t, at, 90), width: 560, height: 1120, borderRadius: 62, background: "#0A1020",
    border: "4px solid #26324C", boxShadow: `0 40px 90px -30px #000, 0 0 60px ${CY}22`, overflow: "hidden", position: "relative" }}>
    <div style={{ position: "absolute", top: 18, left: "50%", transform: "translateX(-50%)", width: 150, height: 30, background: "#05070E", borderRadius: 18, zIndex: 3 }} />
    <div style={{ padding: "70px 30px 30px", height: "100%", display: "flex", flexDirection: "column", gap: 18 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}><Logo size={46} /><span style={{ fontFamily: H, fontSize: 30, color: INK }}>توقّع</span></div>
      {children}
    </div>
  </div>
);

const Chip: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ fontFamily: H, fontSize: 22, color: DIM, background: "#0C1526", border: "1.5px solid #233150", borderRadius: 12, padding: "10px 14px", lineHeight: 1.5 }}>{children}</div>
);

/* ═══ captions ═══ */
const Caption: React.FC<{ t: number }> = ({ t }) => {
  const li = L26.findIndex((l) => t >= l.from - 0.06 && t <= l.to + 0.26);
  if (li < 0 || li === 0) return null; // line 0 = the hook headline, no duplicate caption
  const line = L26[li];
  return (
    <div style={{ position: "absolute", bottom: 150, left: 0, right: 0, display: "flex", justifyContent: "center", padding: "0 70px" }}>
      <div dir="rtl" style={{ fontFamily: H, fontSize: 48, lineHeight: 1.5, textAlign: "center", color: INK,
        background: "rgba(6,10,20,.72)", border: `1.5px solid ${CY}33`, borderRadius: 20, padding: "16px 26px", maxWidth: 940, backdropFilter: "blur(2px)" }}>
        {line.words.map((w, i) => {
          const on = t >= w[1] - 0.02;
          return <span key={i} style={{ color: on ? CY : INK, textShadow: on ? `0 0 16px ${CY}99` : "none", margin: "0 5px" }}>{w[0]}</span>;
        })}
      </div>
    </div>
  );
};

export const Ep26: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const S = SC26;

  return (
    <AbsoluteFill style={{ background: BG }}>
      <Audio src={staticFile("ep26-voice.mp3")} />

      {/* ═══ sound design (CC0 kit) ═══ */}
      <Sequence name="bed-pad" from={0} durationInFrames={f(VOICE26 + 1)} layout="none"><Audio src={staticFile("sfx/pad.wav")} volume={0.06} loop /></Sequence>
      <Sfx at={0} file="bass-rumble-long.mp3" vol={0.16} loop dur={16} />
      {/* HOOK: a hard slam on the very first frame */}
      <Sfx at={0.0} file="cinematic-slam-massive.mp3" vol={0.95} />
      <Sfx at={0.0} file="bass-sub-drop-medium.mp3" vol={0.8} />
      <Sfx at={0.08} file="digital-glitch-clear.mp3" vol={0.5} />
      <Sfx at={0.95} file="digital-blip-clear.mp3" vol={0.5} />
      {/* توفاس boot */}
      <Sfx at={2.08} file="digital-power-up.mp3" vol={0.6} />
      <Sfx at={2.1} file="keyboard-typing-quick-short.mp3" vol={0.45} />
      <Sfx at={2.43} file="boom-hit-strong.mp3" vol={0.8} />
      <Sfx at={2.45} file="digital-scan-clear.mp3" vol={0.4} />
      <Sfx at={3.6} file="sting-tech-short.mp3" vol={0.5} />
      {/* new / no old exams */}
      <Sfx at={5.8} file="digital-glitch-subtle.mp3" vol={0.5} />
      <Sfx at={8.6} file="impact-heavy-hard.mp3" vol={0.8} />
      <Sfx at={8.62} file="digital-corrupt.mp3" vol={0.4} />
      {/* code blocks snap in */}
      <Sfx at={10.28} file="pop-medium-in.mp3" vol={0.6} />
      <Sfx at={11.24} file="zip-in-medium.mp3" vol={0.55} />
      <Sfx at={11.8} file="pop-medium-in.mp3" vol={0.6} />
      <Sfx at={12.64} file="zip-in-medium.mp3" vol={0.55} />
      <Sfx at={14.28} file="digital-power-up.mp3" vol={0.55} />
      {/* surprise + share */}
      <Sfx at={15.52} file="whoosh-medium-hard.mp3" vol={0.5} />
      <Sfx at={15.7} file="notification-message-out-soft.mp3" vol={0.5} />
      <Sfx at={16.72} file="boom-hit-strong.mp3" vol={0.8} />
      <Sfx at={16.74} file="notification-alert-clear.mp3" vol={0.5} />
      {/* twist */}
      <Sfx at={18.3} file="reverse-whoosh-medium-strong.mp3" vol={0.55} />
      <Sfx at={20.04} file="impact-medium-firm.mp3" vol={0.7} />
      <Sfx at={20.06} file="sting-bold-short.mp3" vol={0.45} />
      {/* phone open + pick */}
      <Sfx at={22.4} file="whoosh-fast-soft.mp3" vol={0.5} />
      <Sfx at={22.5} file="pop-large-in.mp3" vol={0.5} />
      <Sfx at={25.0} file="notification-success-pluck.mp3" vol={0.55} />
      {/* practice question */}
      <Sfx at={26.76} file="swish-soft.mp3" vol={0.5} />
      <Sfx at={28.4} file="pop-small-in.mp3" vol={0.45} />
      <Sfx at={28.65} file="pop-small-in.mp3" vol={0.45} />
      <Sfx at={28.9} file="pop-small-in.mp3" vol={0.45} />
      <Sfx at={30.0} file="notification-success-clear.mp3" vol={0.6} />
      <Sfx at={30.2} file="digital-blip-subtle.mp3" vol={0.4} />
      {/* err now, not in the exam */}
      <Sfx at={31.3} file="pop-medium-in.mp3" vol={0.45} />
      <Sfx at={32.9} file="notification-error-soft.mp3" vol={0.5} />
      {/* CTA */}
      <Sfx at={33.9} file="riser-1s-strong.mp3" vol={0.5} />
      <Sfx at={34.56} file="cinematic-slam-big.mp3" vol={0.75} />
      <Sfx at={34.6} file="notification-success-sparkle.mp3" vol={0.5} />
      <Sfx at={35.0} file="shimmer-medium-sparkle.mp3" vol={0.4} />

      {/* tint shifts subtly by act */}
      <Stage t={t} tint={t < S[5] ? CY : t < S[8] ? LIME : AMBER}>

        {/* 0 — HOOK: أولى ثانوي ✋ (hard slam) */}
        <Scene t={t} from={S[0]} to={S[1]}>
          <div style={{ textAlign: "center", transform: glitch(t, t < 0.6, 10) }}>
            <div style={{ fontFamily: H, fontSize: 164, color: INK, lineHeight: 1.04, textShadow: `0 0 50px ${CY}`,
              transform: `scale(${interpolate(pop(t, 0, 7), [0, 1], [1.7, 1])})` }}>
              أولى ثانوي <span style={{ fontFamily: EMO }}>✋</span>
            </div>
            {/* neon underline zips in under the word */}
            <div style={{ height: 10, margin: "14px auto 0", borderRadius: 6, background: CY, boxShadow: `0 0 24px ${CY}`,
              width: interpolate(pop(t, 0.12, 12), [0, 1], [0, 560]) }} />
            <div style={{ fontFamily: H, fontSize: 48, color: CY, marginTop: 24, opacity: interpolate(t, [0.9, 1.3], [0, 1], clamp) }}>
              استنى ثانية… <Cursor t={t} /></div>
          </div>
        </Scene>

        {/* 1 — exam name boot */}
        <Scene t={t} from={S[1]} to={S[2]}>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontFamily: H, fontSize: 34, color: LIME, letterSpacing: 4, opacity: 0.85 }}>&gt; booting exam…</div>
            <div style={{ fontFamily: H, fontSize: 170, color: INK, margin: "6px 0", textShadow: `0 0 50px ${CY}`, transform: `scale(${interpolate(pop(t, S[1], 9), [0, 1], [0.6, 1])})` }}>
              توفاس
            </div>
            <div style={{ ...rise(t, 3.6, 40), fontFamily: H, fontSize: 48, color: CY }}>أول امتحان برمجة وذكاء اصطناعي 🤖</div>
          </div>
        </Scene>

        {/* 2 — brand new, no old exams */}
        <Scene t={t} from={S[2]} to={S[3]}>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontFamily: H, fontSize: 52, color: INK, marginBottom: 26 }}>تذاكر منين؟</div>
            <div style={{ width: 620, height: 230, borderRadius: 22, border: `2.5px dashed ${DIM}`, display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 10 }}>
              <div style={{ fontFamily: EMO, fontSize: 90, opacity: 0.6 }}>🗂️</div>
              <div style={{ fontFamily: H, fontSize: 34, color: DIM }}>امتحانات قديمة: 0</div>
            </div>
            <div style={{ ...rise(t, 8.6, 30), fontFamily: H, fontSize: 86, color: AMBER, marginTop: 22, transform: `translateY(0px) ${glitch(t, t > 8.6 && t < 9.2, 7)}`, textShadow: `0 0 34px ${AMBER}` }}>جديد خالص</div>
          </div>
        </Scene>

        {/* 3 — what it tests: code blocks snap into place, one per concept */}
        <Scene t={t} from={S[3]} to={S[4]}>
          <div style={{ width: "100%", display: "flex", flexDirection: "column", alignItems: "center" }}>
            <div style={{ fontFamily: H, fontSize: 46, color: CY, marginBottom: 18, textShadow: `0 0 20px ${CY}66` }}>هيسألوك في…</div>
            <Block t={t} at={10.28} label="الخوارزمية" color={CY} i={0} />
            <Block t={t} at={11.24} label="الجُمَل الشرطية" color={LIME} i={1} />
            <Block t={t} at={11.8} label="التكرار (loops)" color={CY} i={2} />
            <Block t={t} at={12.64} label="البرمجة بالكتل" color={MAG} i={3} />
            <Block t={t} at={14.28} label="الذكاء الاصطناعي 🤖" color={AMBER} i={4} />
          </div>
        </Scene>

        {/* 4 — read without practice → surprise */}
        <Scene t={t} from={S[4]} to={S[5]}>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontFamily: H, fontSize: 56, color: INK }}>تقرا من غير ما تجرّب؟</div>
            <div style={{ ...rise(t, 16.7, 30), fontFamily: H, fontSize: 118, marginTop: 14, color: RED, transform: `${glitch(t, t > 16.7 && t < 17.6, 9)}`, textShadow: `0 0 34px ${RED}` }}>
              مفاجأة <span style={{ fontFamily: EMO }}>😳</span></div>
            <div style={{ ...rise(t, 17.5, 20), fontFamily: H, fontSize: 40, color: DIM, marginTop: 6 }}>في الامتحان</div>
          </div>
        </Scene>

        {/* 5 — twist */}
        <Scene t={t} from={S[5]} to={S[6]}>
          <div style={{ textAlign: "center", maxWidth: 940 }}>
            <div style={{ fontFamily: H, fontSize: 60, color: INK, lineHeight: 1.4 }}>المشكلة مش إنك <span style={{ color: DIM }}>مش فاهم</span>…</div>
            <div style={{ ...rise(t, 20.0, 40), fontFamily: H, fontSize: 70, color: LIME, marginTop: 20, textShadow: `0 0 30px ${LIME}66`, lineHeight: 1.35 }}>
              إنك عمرك ما حليت سؤال <span style={{ color: AMBER }}>بأسلوبهم</span></div>
          </div>
        </Scene>

        {/* 6 — توقّع phone: open + pick subject */}
        <Scene t={t} from={S[6]} to={S[7]}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
            <div style={{ fontFamily: H, fontSize: 46, color: CY }}>هنا توقّع بيفرق 👇</div>
            <Phone t={t} at={22.5}>
              <div style={{ fontFamily: H, fontSize: 26, color: DIM }}>اختار مادتك:</div>
              {["اللغة العربية", "البرمجة والذكاء الاصطناعي", "الرياضيات"].map((s, i) => {
                const picked = i === 1 && t > 25.0;
                return <div key={s} style={{ fontFamily: H, fontSize: 30, color: picked ? "#06240f" : INK,
                  background: picked ? LIME : "#0C1526", border: `2px solid ${picked ? LIME : "#233150"}`, borderRadius: 16, padding: "22px 20px",
                  boxShadow: picked ? `0 0 26px ${LIME}88` : "none", transition: "none" }}>{s}{picked && " ✓"}</div>;
              })}
              {t > 25.2 && <div style={{ ...rise(t, 25.3, 20) }}><Chip>⚡ مفاهيم جاهزة: الخوارزمية · الشرط · التكرار · الذكاء الاصطناعي</Chip></div>}
            </Phone>
          </div>
        </Scene>

        {/* 7 — one tap → a practice question + explanation */}
        <Scene t={t} from={S[7]} to={S[8]}>
          <Phone t={t} at={27.0}>
            <div style={{ fontFamily: H, fontSize: 24, color: LIME }}>سؤال تدريب • بأسلوب الامتحان</div>
            <div style={{ fontFamily: H, fontSize: 36, color: INK, lineHeight: 1.45, background: "#0C1526", border: "2px solid #233150", borderRadius: 16, padding: 20 }}>
              التكرار (loop) بنستخدمه عشان…</div>
            {[
              ["نكرّر الأوامر أكتر من مرة", true],
              ["نسمّي المتغيّر", false],
              ["نوقف البرنامج", false],
            ].map(([txt, ok], i) => {
              const show = t > 28.4 + i * 0.25;
              const reveal = t > 30.0;
              const good = ok as boolean;
              const bg = reveal && good ? LIME : "#0C1526";
              const col = reveal && good ? "#06240f" : INK;
              return <div key={i} style={{ opacity: show ? 1 : 0, fontFamily: H, fontSize: 30, color: col, background: bg,
                border: `2px solid ${reveal && good ? LIME : "#233150"}`, borderRadius: 14, padding: "18px 18px", boxShadow: reveal && good ? `0 0 24px ${LIME}88` : "none" }}>
                {["أ", "ب", "ج"][i]}. {txt as string}{reveal && good ? " ✓" : ""}</div>;
            })}
            {t > 30.1 && <div style={{ ...rise(t, 30.2, 18), fontFamily: H, fontSize: 27, color: INK, background: "#102a16", border: `1.5px solid ${LIME}66`, borderRadius: 14, padding: 16, lineHeight: 1.5 }}>
              💡 التكرار بيكرّر نفس الأوامر لحد ما الشرط يبقى غلط.</div>}
            <Chip>أسئلة توقّع بأسلوب الامتحان — مش أسئلة وزارة ولا الامتحان الحقيقي.</Chip>
          </Phone>
        </Scene>

        {/* 8 — err now, not in the exam */}
        <Scene t={t} from={S[8]} to={S[9]}>
          <div style={{ textAlign: "center" }}>
            <div style={{ display: "flex", gap: 40, justifyContent: "center", alignItems: "center", marginBottom: 24 }}>
              <div style={{ ...rise(t, 31.4, 30), fontFamily: H, fontSize: 40, color: DIM }}>تغلط دلوقتي<br /><span style={{ fontFamily: EMO, fontSize: 90 }}>🧠</span><br /><span style={{ color: LIME }}>وإنت لوحدك</span></div>
              <div style={{ fontFamily: H, fontSize: 60, color: DIM }}>&gt;</div>
              <div style={{ ...rise(t, 32.9, 30), fontFamily: H, fontSize: 40, color: INK }}>بدل ما تغلط<br /><span style={{ fontFamily: EMO, fontSize: 90 }}>📝</span><br /><span style={{ color: RED }}>في الامتحان</span></div>
            </div>
          </div>
        </Scene>

        {/* 9 — CTA + link in bio + comment prompt */}
        <Scene t={t} from={S[9]} to={VOICE26 + 1.0}>
          <div style={{ textAlign: "center" }}>
            <div style={{ transform: `scale(${interpolate(pop(t, S[9], 9), [0, 1], [0.6, 1])})`, display: "flex", justifyContent: "center", marginBottom: 14 }}><Logo size={120} /></div>
            <div style={{ fontFamily: H, fontSize: 92, color: INK, textShadow: `0 0 40px ${AMBER}66` }}>درّب نفسك دلوقتي <span style={{ fontFamily: EMO }}>✨</span></div>
            <div style={{ ...rise(t, S[9] + 0.5, 34), fontFamily: H, fontSize: 52, color: AMBER, marginTop: 16 }}><span style={{ fontFamily: EMO }}>👆</span> اللينك في البايو</div>
            <div style={{ ...rise(t, S[9] + 1.2, 24), fontFamily: H, fontSize: 32, color: DIM, marginTop: 26 }}>أولى ثانوي؟ اكتب محافظتك في كومنت 👇</div>
          </div>
        </Scene>

        {/* early share nudge (~15.7–18.3s) */}
        {t > 15.6 && t < 18.3 && (
          <div style={{ position: "absolute", top: 120, left: 0, right: 0, display: "flex", justifyContent: "center", ...rise(t, 15.7, 24) }}>
            <div style={{ fontFamily: H, fontSize: 30, color: "#06240f", background: LIME, borderRadius: 999, padding: "12px 24px", boxShadow: `0 0 26px ${LIME}66` }}>
              📩 ابعتها لزميلك في أولى ثانوي
            </div>
          </div>
        )}

        {/* impact flashes synced to the big hits */}
        {[0.0, 2.43, 16.72, 34.56].map((ft) => (t >= ft && t < ft + 0.2 ? (
          <AbsoluteFill key={ft} style={{ background: ft === 0 ? "#FFFFFF" : CY,
            opacity: interpolate(t, [ft, ft + 0.16], [ft === 0 ? 0.9 : 0.45, 0], clamp), pointerEvents: "none", mixBlendMode: "screen" }} />
        ) : null))}

        <Caption t={t} />
      </Stage>
    </AbsoluteFill>
  );
};
