import { Audio } from "@remotion/media";
import { loadFont } from "@remotion/fonts";
import React from "react";
import { AbsoluteFill, Img, interpolate, OffthreadVideo, random, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { f } from "../timeline";
import { ease, Logo, pop, shake } from "../ui";
import { cram } from "./cram";
import { END22, NARR, OFF, PH, STUDENT, STUDENT_END, WAVE } from "./timeline";

/*
 * Episode 22 «أنام ولا أكمّل؟» (script: .claude/youtube/scripts/ep22-sleep-or-continue.txt). Page edit, no face.
 * Hook family (new): a real voice note in the class WhatsApp group at 02:07 — another student's voice, not the narrator.
 * Mother loop: «الإجابة التالتة: ████» (neither sleep nor keep going) from the rescue at ~6.5 s, closed at ~54 s.
 * Real data only: Jenkins & Dallenbach 1924 (less forgetting after sleep than after waking; the curves are labelled
 * «توضيح», not their numbers) · Roediger & Karpicke 2006 (retrieval beats re-reading).
 * Craft: real voice-note waveform from librosa · Manim clips (curves, 20-minute clock arc) · Rapier-baked physics for
 * «بتحشر فصلين… اللي ذاكرته بيتزحلق» (tools/physics/ep22-cram.mjs) · shotcraft rules: holds ≥1 s on key cards,
 * ≤3 full-frame hits, uneven cuts. Human texture: film grain, lamp glow, typing dots, read ticks, a battery at 12%.
 */

const ARABIC = "U+0600-06FF, U+0750-077F, U+08A0-08FF, U+200C-200E, U+FB50-FDFF, U+FE70-FEFC";
await Promise.all([
  loadFont({ family: "Heavy", url: staticFile("fonts/cairo-latin-900-normal.woff2"), weight: "900" }),
  loadFont({ family: "Heavy", url: staticFile("fonts/cairo-arabic-900-normal.woff2"), weight: "900", unicodeRange: ARABIC }),
  loadFont({ family: "Chat", url: staticFile("fonts/readex-pro-latin-400-normal.woff2"), weight: "400" }),
  loadFont({ family: "Chat", url: staticFile("fonts/readex-pro-arabic-400-normal.woff2"), weight: "400", unicodeRange: ARABIC }),
  loadFont({ family: "Chat", url: staticFile("fonts/readex-pro-latin-700-normal.woff2"), weight: "700" }),
  loadFont({ family: "Chat", url: staticFile("fonts/readex-pro-arabic-700-normal.woff2"), weight: "700", unicodeRange: ARABIC }),
]);
const H = "Heavy, sans-serif";
const CH = "Chat, sans-serif";
const EMO = "Noto Color Emoji";

const NIGHT = "#0B141A";
const BAR = "#1F2C34";
const IN = "#202C33";
const OUT = "#005C4B";
const GOLD = "#FFC531";
const RED = "#E5262B";
const PAPER = "#FBF6EA";
const INK = "#121218";
const BLUE = "#2445C8";
const MINT = "#25D366";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ar = (n: number | string) => String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);

/** Absolute start of narrator phrase i. */
const P = (i: number) => OFF + PH[i].from;
const SW = (i: number) => STUDENT[i][1];

const SC = {
  hook: [0, P(0)],
  rescue: [P(0), P(2)],
  group: [P(2), P(5)],
  danger: [P(5), P(12)],
  share: [P(12), P(7)],
  lab: [P(7), P(10)],
  cram: [P(10), P(14)],
  notyet: [P(14), P(16)],
  twist: [P(16), P(21)],
  comment: [P(21), P(25)],
  reveal: [P(25), P(28)],
  recall: [P(28), P(30)],
  app: [P(30), P(32)],
  plan: [P(32), P(34)],
  loop: [P(34), END22],
} as const;
type Sc = keyof typeof SC;
const inS = (t: number, k: Sc) => t >= SC[k][0] && t < SC[k][1];

const useAbs = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return frame / fps;
};

/* ─── shared pieces ─── */
const Txt: React.FC<{ children: React.ReactNode; size?: number; color?: string; style?: React.CSSProperties }> = ({ children, size = 110, color = "#fff", style }) => (
  <div dir="rtl" lang="ar" style={{ fontFamily: H, fontWeight: 900, fontSize: size, lineHeight: 1.2, color, textAlign: "center", ...style }}>{children}</div>
);
const Emo: React.FC<{ e: string; size?: number; style?: React.CSSProperties }> = ({ e, size = 160, style }) => (
  <div style={{ fontFamily: EMO, fontSize: size, lineHeight: 1, ...style }}>{e}</div>
);
const Hit: React.FC<{ t: number; at: number; children: React.ReactNode; from?: number; style?: React.CSSProperties }> = ({ t, at, children, from = 1.7, style }) => (
  <div style={{ opacity: t >= at ? 1 : 0, scale: t >= at ? interpolate(pop(t, at, 11), [0, 1], [from, 1]) : 0, ...style }}>{children}</div>
);
const Stamp: React.FC<{ t: number; at: number; children: React.ReactNode; color?: string; rot?: number; size?: number }> = ({ t, at, children, color = RED, rot = -8, size = 86 }) =>
  t < at ? null : (
    <div dir="rtl" style={{ fontFamily: H, fontWeight: 900, fontSize: size, color, border: `10px solid ${color}`, borderRadius: 22, padding: "0 30px", rotate: `${rot}deg`, scale: interpolate(pop(t, at, 9), [0, 1], [2.6, 1]), opacity: Math.min(1, (t - at) * 8) * 0.92, background: "rgba(0,0,0,.25)", mixBlendMode: "normal" }}>{children}</div>
  );
const Source: React.FC<{ t: number; at: number; children: React.ReactNode; dark?: boolean }> = ({ t, at, children, dark }) => (
  <div dir="ltr" style={{ position: "absolute", bottom: 520, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: ease(t, at, 0.4) }}>
    <div style={{ fontFamily: CH, fontWeight: 700, fontSize: 34, padding: "8px 22px", borderRadius: 14, color: dark ? INK : "#fff", background: dark ? "rgba(0,0,0,.07)" : "rgba(255,255,255,.12)", border: `2px solid ${dark ? "rgba(0,0,0,.15)" : "rgba(255,255,255,.25)"}` }}>📄 {children}</div>
  </div>
);

/** Film grain + vignette + a warm desk-lamp glow: the "real room at 2 AM" layer. */
const Room: React.FC<{ t: number; warm?: number }> = ({ t, warm = 1 }) => {
  const seed = Math.floor(t * 24);
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <AbsoluteFill style={{ background: `radial-gradient(ellipse at 78% 8%, rgba(255,180,90,${0.16 * warm}), transparent 55%)` }} />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 45%, transparent 55%, rgba(0,0,0,.55) 100%)" }} />
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0, opacity: 0.11, mixBlendMode: "overlay" }}>
        <filter id={`g${seed}`}><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={seed} /><feColorMatrix type="saturate" values="0" /></filter>
        <rect width="1080" height="1920" filter={`url(#g${seed})`} />
      </svg>
    </AbsoluteFill>
  );
};

/* ─── the clock: real time runs from 02:07, the exam is 09:00 ─── */
const clock = (t: number) => { const s = 2 * 3600 + 7 * 60 + Math.floor(t); return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60]; };
const hhmm = (t: number) => { const [h, m] = clock(t); return ar(`${h}:${String(m).padStart(2, "0")}`); };
const left = (t: number) => { const s = 9 * 3600 - (2 * 3600 + 7 * 60) - Math.floor(t); return ar(`${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`); };

const StatusBar: React.FC<{ t: number }> = ({ t }) => (
  <div dir="ltr" style={{ position: "absolute", top: 0, left: 0, right: 0, height: 70, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 46px", fontFamily: CH, fontWeight: 700, fontSize: 32, color: "#E9EDEF", background: BAR }}>
    <span>{hhmm(t)}</span>
    <span style={{ display: "flex", gap: 14, alignItems: "center" }}>
      <span>📶</span>
      <span style={{ color: RED }}>١٢٪</span>
      <span style={{ width: 52, height: 24, border: "3px solid #E9EDEF", borderRadius: 6, position: "relative" }}><span style={{ position: "absolute", inset: 2, width: 6, background: RED, borderRadius: 2 }} /></span>
    </span>
  </div>
);

/** The exam countdown (hero DNA) + the mystery card, top of frame. */
const Hud: React.FC<{ t: number; low?: boolean }> = ({ t, low }) => {
  const top = low ? 205 : 96;
  const showCard = t >= P(0) && t < P(25) + 0.9;
  const hideClock = inS(t, "reveal") || inS(t, "plan");
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {!hideClock && (
        <div dir="rtl" style={{ position: "absolute", top, left: 40, padding: "10px 22px", borderRadius: 20, background: "rgba(229,38,43,.92)", color: "#fff", fontFamily: H, fontWeight: 900, fontSize: 38, boxShadow: "0 12px 30px rgba(0,0,0,.35)", lineHeight: 1.25 }}>
          <div style={{ fontSize: 26, opacity: 0.9 }}>الامتحان ٩:٠٠ الصبح · فاضل</div>
          <div dir="ltr" style={{ fontSize: 50, letterSpacing: 2 }}>{left(t)}</div>
        </div>
      )}
      {showCard && (
        <div dir="rtl" style={{ position: "absolute", top, right: 40, width: 430, padding: "14px 20px", borderRadius: 22, background: PAPER, boxShadow: "0 14px 36px rgba(0,0,0,.4)", border: `5px solid ${INK}`, rotate: "2deg", opacity: 1 - ease(t, P(25) + 0.5, 0.35), translate: `0 ${(1 - ease(t, P(0) + 0.9, 0.4)) * -260}px` }}>
          <div style={{ fontFamily: H, fontWeight: 900, fontSize: 36, color: INK }}>الإجابة التالتة:</div>
          <div style={{ height: 46, marginTop: 6, borderRadius: 10, background: `repeating-linear-gradient(90deg, ${INK} 0 ${20 + 6 * Math.sin(t * 7)}px, #3a3845 0 38px)` }} />
        </div>
      )}
    </AbsoluteFill>
  );
};

/* ─── chat building blocks (a generic messenger, dark mode; no brand marks) ─── */
type Msg = { who: string; color: string; text: string; at: number; me?: boolean };
const Bubble: React.FC<{ m: Msg; t: number }> = ({ m, t }) => (
  <div dir="rtl" style={{ alignSelf: m.me ? "flex-start" : "flex-end", maxWidth: 760, opacity: ease(t, m.at, 0.18), translate: `0 ${(1 - ease(t, m.at, 0.3)) * 40}px`, scale: interpolate(pop(t, m.at, 13), [0, 1], [0.85, 1]) }}>
    <div style={{ background: m.me ? OUT : IN, borderRadius: 22, padding: "14px 24px 10px", boxShadow: "0 2px 0 rgba(0,0,0,.25)" }}>
      {!m.me && <div style={{ fontFamily: CH, fontWeight: 700, fontSize: 30, color: m.color }}>{m.who}</div>}
      <div style={{ fontFamily: CH, fontSize: 44, color: "#E9EDEF", lineHeight: 1.35 }}>{m.text.split(/(\p{Extended_Pictographic})/u).map((s, i) => (/\p{Extended_Pictographic}/u.test(s) ? <span key={i} style={{ fontFamily: EMO }}>{s}</span> : s))}</div>
      <div dir="ltr" style={{ fontFamily: CH, fontSize: 24, color: "rgba(233,237,239,.6)", textAlign: "left" }}>{hhmm(m.at)}{m.me ? <span style={{ color: "#53BDEB" }}> ✓✓</span> : null}</div>
    </div>
  </div>
);

const ChatHeader: React.FC<{ t: number; typing?: string }> = ({ typing }) => (
  <div dir="rtl" style={{ position: "absolute", top: 70, left: 0, right: 0, height: 120, background: BAR, display: "flex", alignItems: "center", gap: 22, padding: "0 30px" }}>
    <div style={{ width: 80, height: 80, borderRadius: "50%", background: "linear-gradient(135deg,#ff8a00,#e52e71)", display: "grid", placeItems: "center" }}><Emo e="🔥" size={44} /></div>
    <div>
      <div style={{ fontFamily: CH, fontWeight: 700, fontSize: 40, color: "#E9EDEF" }}>دفعة تالتة 🔥</div>
      <div style={{ fontFamily: CH, fontSize: 28, color: typing ? MINT : "rgba(233,237,239,.6)" }}>{typing ?? "أحمد، مريم، يوسف، سارة، +٨٧"}</div>
    </div>
  </div>
);

/** The voice-note bubble, drawn from the real loudness of the voice (librosa). */
const VoiceNote: React.FC<{ t: number; start: number; scale?: number }> = ({ t, start, scale = 1 }) => {
  const prog = interpolate(t - start, [0, STUDENT_END], [0, 1], clamp);
  return (
    <div dir="rtl" style={{ alignSelf: "flex-end", width: 820 * scale, background: IN, borderRadius: 26, padding: "16px 22px 10px", boxShadow: "0 14px 40px rgba(0,0,0,.45)" }}>
      <div style={{ fontFamily: CH, fontWeight: 700, fontSize: 32, color: "#FFB15C" }}>كريم</div>
      <div style={{ display: "flex", alignItems: "center", gap: 18, marginTop: 6 }}>
        <div style={{ width: 92, height: 92, borderRadius: "50%", background: "#8E44AD", display: "grid", placeItems: "center", position: "relative" }}>
          <Emo e="🧑🏽" size={58} />
          <div style={{ position: "absolute", bottom: -4, left: -4, width: 38, height: 38, borderRadius: "50%", background: MINT, display: "grid", placeItems: "center", fontSize: 22 }}>🎙</div>
        </div>
        <div style={{ fontFamily: EMO, fontSize: 54, color: "#E9EDEF" }}>{prog > 0 && prog < 1 ? "⏸" : "▶️"}</div>
        <div dir="ltr" style={{ flex: 1, display: "flex", alignItems: "center", gap: 5, height: 80 }}>
          {WAVE.map((v, i) => {
            const played = i / WAVE.length < prog;
            return <div key={i} style={{ width: 9, borderRadius: 5, height: 10 + v * 66, background: played ? "#53BDEB" : "rgba(233,237,239,.45)" }} />;
          })}
        </div>
      </div>
      <div dir="ltr" style={{ display: "flex", justifyContent: "space-between", fontFamily: CH, fontSize: 24, color: "rgba(233,237,239,.6)", marginTop: 4 }}>
        <span>{ar(`0:${String(Math.min(6, Math.floor(Math.max(0, t - start)))).padStart(2, "0")}`)}</span><span>{ar("2:07")}</span>
      </div>
    </div>
  );
};

/* ═══ 1. HOOK: the voice note plays; its words slam big as he says them ═══ */
const Hook: React.FC<{ t: number; s?: number }> = ({ t, s = 0 }) => {
  const lt = t - s;
  const word = STUDENT.filter((w) => lt >= w[1] - 0.04).length;
  const big = lt >= SW(2) - 0.05 && lt < SW(5) - 0.05 ? "أنام ولا أكمّل؟" : lt >= SW(7) - 0.05 ? "والامتحان ٩ الصبح" : lt >= SW(5) - 0.05 ? "لسه فاضل فصلين" : "يا جماعة…";
  const bigAt = lt >= SW(7) - 0.05 ? SW(7) : lt >= SW(5) - 0.05 ? SW(5) : lt >= SW(2) - 0.05 ? SW(2) : 0;
  const typing = lt > 4.6 ? "مريم بتكتب…" : undefined;
  return (
    <AbsoluteFill style={{ background: NIGHT, translate: shake(lt, SW(2), 10, 0.3) }}>
      <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 30%, rgba(83,189,235,.10), transparent 60%)" }} />
      <ChatHeader t={t} typing={typing} />
      <AbsoluteFill style={{ padding: "360px 34px 0", display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ alignSelf: "center", fontFamily: CH, fontSize: 26, color: "rgba(233,237,239,.7)", background: "#182229", padding: "6px 18px", borderRadius: 12 }}>اليوم</div>
        <Bubble t={t} m={{ who: "يوسف", color: "#53BDEB", text: "حد معاه ملخص الفصل التالت؟ 🙏", at: -5 }} />
        <Bubble t={t} m={{ who: "سارة", color: "#F15C6D", text: "الملخص FINAL 2 ولا FINAL 3؟ 😭", at: -4 }} />
        <VoiceNote t={t} start={s} />
      </AbsoluteFill>
      {/* the words, big, the instant he says them (sound leads picture) */}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-end", paddingBottom: 470 }}>
        <div key={big} style={{ scale: interpolate(pop(lt, bigAt, 10), [0, 1], [1.9, 1]), opacity: Math.min(1, (lt - bigAt + 0.05) * 10) }}>
          <Txt size={big === "أنام ولا أكمّل؟" ? 150 : 104} style={{ textShadow: "0 8px 40px rgba(0,0,0,.8)", padding: "0 40px" }}>
            {big === "أنام ولا أكمّل؟" ? (<>أنام <span style={{ color: "#53BDEB" }}>😴</span> ولا أكمّل <span style={{ color: GOLD }}>☕</span>؟</>) : big}
          </Txt>
        </div>
      </AbsoluteFill>
      {word >= 0 && lt > 4.7 && lt < 7 && (
        <div style={{ position: "absolute", bottom: 380, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
          <div dir="rtl" style={{ fontFamily: CH, fontWeight: 700, fontSize: 34, color: MINT, background: "rgba(0,0,0,.5)", padding: "6px 20px", borderRadius: 30 }}>● ● ● الجروب بيرد</div>
        </div>
      )}
    </AbsoluteFill>
  );
};

/* ═══ 2. RESCUE: «فيه إجابة تالتة… محدش في الجروب قالها.» ═══ */
const Rescue: React.FC<{ t: number }> = ({ t }) => {
  const a = P(0);
  return (
    <AbsoluteFill style={{ background: "#07090C" }}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 50, paddingBottom: 200 }}>
        <div dir="rtl" style={{ display: "flex", gap: 30, alignItems: "center" }}>
          <Hit t={t} at={a} from={1.3}><div style={{ padding: "18px 34px", borderRadius: 26, background: "#173A57", fontFamily: H, fontSize: 70, color: "#fff" }}><span style={{ fontFamily: EMO }}>😴</span> نام</div></Hit>
          <Hit t={t} at={a + 0.22} from={1.3}><div style={{ padding: "18px 34px", borderRadius: 26, background: "#5A3A12", fontFamily: H, fontSize: 70, color: "#fff" }}><span style={{ fontFamily: EMO }}>☕</span> كمّل</div></Hit>
        </div>
        <Hit t={t} at={a + 0.5} from={2.2}>
          <div dir="rtl" style={{ width: 860, padding: "30px 34px", borderRadius: 30, background: PAPER, border: `8px solid ${GOLD}`, rotate: "-2deg", boxShadow: `0 0 80px ${GOLD}55` }}>
            <Txt size={74} color={INK}>الإجابة التالتة:</Txt>
            <div style={{ height: 90, marginTop: 14, borderRadius: 14, background: `repeating-linear-gradient(90deg, ${INK} 0 ${34 + 8 * Math.sin(t * 6)}px, #3a3845 0 60px)` }} />
          </div>
        </Hit>
        {t >= P(1) && <Hit t={t} at={P(1)} from={1.4}><Txt size={62} color="rgba(255,255,255,.85)">محدش في الجروب قالها.</Txt></Hit>}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/* ═══ 3. GROUP: replies flood in, faster and faster; each one is «إحساس» ═══ */
const REPLIES: Omit<Msg, "at">[] = [
  { who: "مريم", color: "#F15C6D", text: "كمّل يا وحش ☕💪" },
  { who: "عمر", color: "#53BDEB", text: "نام يا عم، اللي ذاكرته يكفي" },
  { who: "يوسف", color: "#A5E35A", text: "أنا لسه في الفصل الأول 😂" },
  { who: "سارة", color: "#FFB15C", text: "قهوة تانية وكمّل" },
  { who: "أحمد", color: "#C38BFF", text: "نام ساعتين وصحّي ٥ كمّل" },
  { who: "ندى", color: "#FF7AB8", text: "حد معاه ملخص الفصل التالت؟ 🙏" },
];
const Group: React.FC<{ t: number }> = ({ t }) => {
  const a = SC.group[0];
  const gaps = [0, 0.55, 1.0, 1.35, 1.62, 1.84];
  const msgs = REPLIES.map((r, i) => ({ ...r, at: a + 0.1 + gaps[i] }));
  const scroll = interpolate(t, [a + 1.3, a + 2.2], [0, 260], clamp);
  return (
    <AbsoluteFill style={{ background: NIGHT }}>
      <ChatHeader t={t} typing={t < a + 2 ? "٤ بيكتبوا…" : undefined} />
      <AbsoluteFill style={{ padding: "360px 34px 0", display: "flex", flexDirection: "column", gap: 16, translate: `0 ${-scroll}px` }}>
        <VoiceNote t={OFF + 99} start={0} scale={0.82} />
        {msgs.map((m) => <Bubble key={m.text} m={m} t={t} />)}
      </AbsoluteFill>
      <AbsoluteFill style={{ background: `rgba(0,0,0,${0.55 * ease(t, P(3) - 0.1, 0.3)})` }} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 40, paddingBottom: 260 }}>
        <Stamp t={t} at={P(3) + 0.35} rot={-9} color={GOLD}>إحساس</Stamp>
        <Stamp t={t} at={P(4) + 0.3} rot={6} size={78}>مش علم</Stamp>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/* ═══ 4. DANGER: «نبدأ بـ "كمّل"… علشان دي أخطر واحدة.» ═══ */
const Danger: React.FC<{ t: number }> = ({ t }) => {
  const a = SC.danger[0];
  return (
    <AbsoluteFill style={{ background: "#120708" }}>
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 42%, rgba(229,38,43,${0.25 + 0.12 * Math.sin(t * 9)}), transparent 62%)` }} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 60, paddingBottom: 240 }}>
        <div style={{ scale: interpolate(t, [a, a + 2.6], [1.5, 1.15], clamp), rotate: "-3deg" }}>
          <Bubble t={t} m={{ ...REPLIES[0], at: a - 1 }} />
        </div>
        {t >= P(6) && <Hit t={t} at={P(6)}><Txt size={120} color={RED}><span style={{ fontFamily: EMO }}>⚠️</span> أخطر واحدة</Txt></Hit>}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/* ═══ 5. LAB: 1924 — sleep vs. awake (Manim curves, labelled as an illustration) ═══ */
const Lab: React.FC<{ t: number }> = ({ t }) => {
  const a = SC.lab[0];
  const curves = P(8) - 0.2;
  return (
    <AbsoluteFill style={{ background: "#14110C" }}>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 30%, rgba(255,200,120,.13), transparent 60%)" }} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 300 }}>
        <div dir="ltr" style={{ fontFamily: "monospace", fontSize: 120, color: "#E8D9B5", letterSpacing: 16, opacity: ease(t, a, 0.3) }}>{"1924".slice(0, Math.max(0, Math.min(4, Math.floor((t - a) * 8))))}</div>
        <Txt size={50} color="#E8D9B5" style={{ opacity: ease(t, a + 0.6, 0.4), marginTop: 6 }}>حفّظوهم كلام مالوش معنى… وقاسوا النسيان</Txt>
        <div style={{ position: "relative", width: 900, height: 900, marginTop: 10, opacity: t >= curves ? 1 : 0 }}>
          <Sequence from={f(curves)} layout="none"><OffthreadVideo src={staticFile("ep22/Curves.webm")} transparent style={{ width: 900, height: 900 }} /></Sequence>
          <div dir="rtl" style={{ position: "absolute", top: 300, right: 40, opacity: ease(t, P(9), 0.3) }}><Txt size={54} color={GOLD}><span style={{ fontFamily: EMO }}>😴</span> ناموا</Txt></div>
          <div dir="rtl" style={{ position: "absolute", top: 640, right: 40, opacity: ease(t, P(9) + 0.7, 0.3) }}><Txt size={54} color={RED}><span style={{ fontFamily: EMO }}>👀</span> فضلوا صاحيين</Txt></div>
          <div dir="rtl" style={{ position: "absolute", bottom: 70, left: 0, right: 0, textAlign: "center", fontFamily: CH, fontSize: 28, color: "rgba(232,217,181,.75)", opacity: ease(t, curves + 0.5, 0.3) }}>← الوقت · (رسم توضيحي للفكرة، مش أرقام الدراسة)</div>
          <div dir="rtl" style={{ position: "absolute", top: 70, left: 0, right: 0, textAlign: "center", fontFamily: CH, fontSize: 28, color: "rgba(232,217,181,.75)", opacity: ease(t, curves + 0.5, 0.3) }}>اللي فاكرينه ↑</div>
        </div>
      </AbsoluteFill>
      <Source t={t} at={a + 0.4}>Jenkins &amp; Dallenbach · 1924</Source>
    </AbsoluteFill>
  );
};

/* ═══ 6. CRAM: real physics (Rapier, baked) — new chapters shoved in, old notes slide off ═══ */
const OLD_LABELS = ["قوانين الفصل ١", "تعريفات الفصل ٢", "رسمة الفصل ٣", "مسألة المستر", "قانون أوم", "ملاحظة الدكتور"];
const Cram: React.FC<{ t: number }> = ({ t }) => {
  const a = SC.cram[0];
  const fr = Math.max(0, Math.min(cram.frames - 1, Math.round((t - a) * cram.fps)));
  const tr = cram.track;
  const box = (id: string, w: number, h: number, node: React.ReactNode) => {
    const [x, y, r] = tr[id][fr];
    return <div key={id} style={{ position: "absolute", left: x - w / 2, top: y - h / 2 - 120, width: w, height: h, rotate: `${r}rad` }}>{node}</div>;
  };
  return (
    <AbsoluteFill style={{ background: "#0E1016" }}>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 55%, rgba(83,189,235,.12), transparent 60%)" }} />
      <div style={{ position: "absolute", top: 1188, left: 560 - 340, width: 680, height: 24, background: "#C9CED6", borderRadius: 8, boxShadow: "0 10px 30px rgba(0,0,0,.6)" }} />
      <div style={{ position: "absolute", top: 990, left: 900, width: 24, height: 220, background: "#C9CED6", borderRadius: 8 }} />
      <div dir="rtl" style={{ position: "absolute", top: 1236, left: 0, right: 0, textAlign: "center", fontFamily: CH, fontWeight: 700, fontSize: 36, color: "rgba(233,237,239,.6)" }}>دماغك الساعة ٢ الفجر</div>
      {OLD_LABELS.map((l, i) => box(`old${i}`, 250, 84, (
        <div dir="rtl" style={{ width: "100%", height: "100%", borderRadius: 12, background: PAPER, border: "3px solid #d8cfb8", display: "grid", placeItems: "center", fontFamily: CH, fontWeight: 700, fontSize: 30, color: INK, boxShadow: "0 6px 14px rgba(0,0,0,.4)" }}>{l}</div>
      )))}
      {["new1", "new2"].map((id, i) => box(id, 340, 140, (
        <div dir="rtl" style={{ width: "100%", height: "100%", borderRadius: 16, background: i ? "#7A1F22" : RED, display: "grid", placeItems: "center", fontFamily: H, fontWeight: 900, fontSize: 56, color: "#fff", boxShadow: "0 14px 30px rgba(0,0,0,.6)" }}>الفصل {ar(i ? 8 : 7)}</div>
      )))}
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 330 }}>
        <Txt size={78} style={{ opacity: ease(t, a, 0.3) }}>بتحشر فصلين جداد…</Txt>
        {t >= P(11) && <Hit t={t} at={P(11)} from={1.3}><Txt size={70} color={GOLD}>واللي ذاكرته بيتزحلق</Txt></Hit>}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/* ═══ 7. SHARE: the forward screen — «لصاحبك اللي بعت الفويس ده» ═══ */
const Share: React.FC<{ t: number }> = ({ t }) => {
  const a = SC.share[0];
  const picked = t >= a + 1.6;
  return (
    <AbsoluteFill style={{ background: NIGHT }}>
      <div dir="rtl" style={{ position: "absolute", top: 70, left: 0, right: 0, height: 120, background: BAR, display: "flex", alignItems: "center", padding: "0 40px", fontFamily: CH, fontWeight: 700, fontSize: 42, color: "#E9EDEF" }}>إعادة توجيه إلى…</div>
      <AbsoluteFill style={{ paddingTop: 360, alignItems: "center", gap: 12 }}>
        {[["كريم 🎙️", "بعت الفويس ده", true], ["مريم", "كمّل يا وحش ☕", false], ["يوسف", "لسه في الفصل الأول", false]].map(([n, sub, him], i) => (
          <div key={i} dir="rtl" style={{ width: 1000, display: "flex", alignItems: "center", gap: 24, padding: "22px 28px", borderRadius: 22, background: him && picked ? "rgba(37,211,102,.16)" : "transparent", opacity: ease(t, a + i * 0.12, 0.25) }}>
            <div style={{ width: 96, height: 96, borderRadius: "50%", background: him ? "#8E44AD" : "#34495E", display: "grid", placeItems: "center" }}><Emo e={him ? "🧑🏽" : "🙂"} size={56} /></div>
            <div style={{ flex: 1 }}>
              <div style={{ fontFamily: CH, fontWeight: 700, fontSize: 44, color: "#E9EDEF" }}>{(n as string).split(/(\p{Extended_Pictographic})/u).map((s, k) => (/\p{Extended_Pictographic}/u.test(s) ? <span key={k} style={{ fontFamily: EMO }}>{s}</span> : s))}</div>
              <div style={{ fontFamily: CH, fontSize: 30, color: "rgba(233,237,239,.6)" }}>{sub}</div>
            </div>
            <div style={{ width: 54, height: 54, borderRadius: "50%", border: `4px solid ${him && picked ? MINT : "rgba(233,237,239,.4)"}`, background: him && picked ? MINT : "transparent", display: "grid", placeItems: "center", color: NIGHT, fontSize: 34, fontWeight: 900 }}>{him && picked ? "✓" : ""}</div>
          </div>
        ))}
      </AbsoluteFill>
      {picked && (
        <div style={{ position: "absolute", bottom: 420, right: 80, width: 140, height: 140, borderRadius: "50%", background: MINT, display: "grid", placeItems: "center", scale: interpolate(pop(t, a + 1.6, 10), [0, 1], [0, 1]), boxShadow: "0 20px 50px rgba(0,0,0,.5)" }}><Emo e="➡️" size={70} /></div>
      )}
      {t >= P(13) && <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-end", paddingBottom: 640 }}><Hit t={t} at={P(13)}><Txt size={80} color={GOLD}>هو عارف نفسه <span style={{ fontFamily: EMO }}>😏</span></Txt></Hit></AbsoluteFill>}
    </AbsoluteFill>
  );
};

/* ═══ 8. NOT YET: mum's notification «نام بقى 😤» → «نام هي الصح؟» → «لسه.» ═══ */
const NotYet: React.FC<{ t: number }> = ({ t }) => {
  const a = SC.notyet[0];
  return (
    <AbsoluteFill style={{ background: "#0A0D14" }}>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 40%, rgba(110,140,255,.16), transparent 60%)" }} />
      <div dir="rtl" style={{ position: "absolute", top: 230, left: 50, right: 50, padding: "22px 28px", borderRadius: 30, background: "rgba(40,44,54,.95)", display: "flex", gap: 22, alignItems: "center", translate: `0 ${(1 - ease(t, a + 0.15, 0.35)) * -300}px`, boxShadow: "0 20px 60px rgba(0,0,0,.6)" }}>
        <div style={{ width: 90, height: 90, borderRadius: 22, background: MINT, display: "grid", placeItems: "center" }}><Emo e="💬" size={52} /></div>
        <div style={{ flex: 1 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontFamily: CH, fontSize: 30, color: "rgba(233,237,239,.6)" }}><span>ماما ❤️</span><span>الآن</span></div>
          <div style={{ fontFamily: CH, fontWeight: 700, fontSize: 46, color: "#fff" }}>نام بقى <span style={{ fontFamily: EMO }}>😤</span> النور لسه والع</div>
        </div>
      </div>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 40, paddingBottom: 160 }}>
        <Hit t={t} at={a + 0.25} from={1.4}><Txt size={104}>"نام" <span style={{ fontFamily: EMO }}>😴</span> هي الصح؟</Txt></Hit>
        <Stamp t={t} at={P(15)} rot={-6} size={130} color={GOLD}>لسه.</Stamp>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/* ═══ 9. TWIST: sleep saves what's inside… but doesn't tell you what's inside ═══ */
const Twist: React.FC<{ t: number }> = ({ t }) => {
  const b2 = P(17), b3 = P(18), b4 = P(19), b5 = P(20);
  const stage = t >= b5 ? 4 : t >= b4 ? 3 : t >= b3 ? 2 : t >= b2 ? 1 : 0;
  return (
    <AbsoluteFill style={{ background: stage >= 4 ? "#1A0607" : "#0C0E14" }}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 46, paddingBottom: 260 }}>
        {stage <= 1 && (
          <>
            <div style={{ position: "relative", width: 520, height: 520 }}>
              <div style={{ position: "absolute", inset: 0, borderRadius: "48% 52% 46% 54%", background: "radial-gradient(circle at 40% 40%, #3b4a7a, #1b2238)", filter: `blur(${stage ? 18 : 0}px)`, boxShadow: "0 0 80px rgba(83,120,255,.35)" }} />
              <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}><Emo e={stage ? "❓" : "🧠"} size={230} style={{ scale: stage ? interpolate(pop(t, b2, 10), [0, 1], [1.8, 1]) : 1 }} /></div>
              <div style={{ position: "absolute", right: -40, bottom: -20, width: 190, height: 190, borderRadius: 40, background: MINT, display: "grid", placeItems: "center", scale: interpolate(pop(t, SC.twist[0] + 0.4, 10), [0, 1], [0, 1]), boxShadow: "0 20px 50px rgba(0,0,0,.5)" }}><Emo e="💾" size={110} /></div>
            </div>
            <Txt size={74}>{stage ? <>بس مش بيقولك <span style={{ color: GOLD }}>إيه اللي جوّه</span></> : <>النوم بيحفظ اللي في دماغك</>}</Txt>
          </>
        )}
        {(stage === 2 || stage === 3) && (
          <>
            <div style={{ position: "relative" }}>
              <Emo e="⏰" size={300} style={{ rotate: `${Math.sin(t * 40) * (stage === 3 ? 8 : 0)}deg` }} />
              <div dir="ltr" style={{ position: "absolute", left: 0, right: 0, bottom: -70, textAlign: "center", fontFamily: H, fontSize: 90, color: "#fff" }}>{ar("7:00")}</div>
            </div>
            <Txt size={74} style={{ marginTop: 70 }}>{stage === 3 ? <>هتصحى برضه <span style={{ color: GOLD }}>مش عارف</span></> : "لو نمت وإنت مش عارف إنت فاهم إيه…"}</Txt>
          </>
        )}
        {stage === 4 && (
          <div style={{ rotate: "-3deg", scale: interpolate(pop(t, b5, 9), [0, 1], [1.5, 1]), translate: shake(t, b5 + 0.6, 14, 0.4) }}>
            <div dir="rtl" style={{ width: 860, padding: "40px 46px", borderRadius: 10, background: PAPER, boxShadow: "0 30px 80px rgba(0,0,0,.6)" }}>
              <div style={{ fontFamily: H, fontSize: 52, color: INK }}>اللجنة ١٢ · السؤال الأول</div>
              <div style={{ height: 3, background: "#ccc", margin: "16px 0 26px" }} />
              {[0, 1, 2].map((i) => <div key={i} style={{ height: 30, borderRadius: 6, background: "#e8e1cf", marginBottom: 22, width: `${90 - i * 18}%` }} />)}
              <div style={{ fontFamily: H, fontSize: 120, color: RED, textAlign: "center" }}>؟</div>
            </div>
          </div>
        )}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/* ═══ 10. COMMENT: «إنت من فريق "نام" ولا "كمّل"؟ اكتبها… كلمة واحدة.» ═══ */
const Comment: React.FC<{ t: number }> = ({ t }) => {
  const a = SC.comment[0];
  const typed = "نام ولا كمّل؟";
  const n = Math.max(0, Math.min(typed.length, Math.floor((t - P(23)) * 9)));
  return (
    <AbsoluteFill style={{ background: "#0B0B10" }}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 60, paddingBottom: 220 }}>
        <Txt size={64} color="rgba(255,255,255,.8)" style={{ opacity: ease(t, a, 0.3) }}>قبل ما أقولك الإجابة التالتة:</Txt>
        <div dir="rtl" style={{ display: "flex", gap: 40 }}>
          {[["😴", "نام", "#173A57"], ["☕", "كمّل", "#5A3A12"]].map(([e, l, bg], i) => (
            <Hit key={l} t={t} at={P(22) + i * 0.35} from={1.6}>
              <div style={{ width: 400, height: 400, borderRadius: 50, background: bg, display: "grid", placeItems: "center", border: "6px solid rgba(255,255,255,.2)", boxShadow: "0 30px 60px rgba(0,0,0,.5)", scale: 1 + 0.03 * Math.sin(t * 6 + i * 3) }}>
                <div style={{ textAlign: "center" }}><Emo e={e} size={150} /><Txt size={96}>{l}</Txt></div>
              </div>
            </Hit>
          ))}
        </div>
        {t >= P(23) && (
          <div dir="rtl" style={{ width: 900, display: "flex", alignItems: "center", gap: 18, padding: "18px 28px", borderRadius: 60, background: "#fff", opacity: ease(t, P(23), 0.25) }}>
            <Emo e="💬" size={54} />
            <div style={{ flex: 1, fontFamily: CH, fontWeight: 700, fontSize: 46, color: n ? INK : "#999" }}>{n ? typed.slice(0, n) : "اكتب تعليق…"}<span style={{ opacity: Math.floor(t * 3) % 2 ? 1 : 0, color: BLUE }}>|</span></div>
          </div>
        )}
        {t >= P(24) && <Hit t={t} at={P(24)}><Txt size={70} color={GOLD}>كلمة واحدة.</Txt></Hit>}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/* ═══ 11. REVEAL: the card decrypts — the last 20 minutes (Manim clock 2:07 → 2:27) ═══ */
const Reveal: React.FC<{ t: number }> = ({ t }) => {
  const a = SC.reveal[0];
  const ans = "آخر ٢٠ دقيقة… اختبر نفسك";
  const dec = interpolate(t, [P(26) - 0.2, P(26) + 1.0], [0, 1], clamp);
  const shown = Math.floor(dec * ans.length);
  const glyphs = "ابتثجحخدذرزسشصضطظعغفقكلمنهوي";
  const scrambled = ans.split("").map((c, i) => (i < shown || c === " " || c === "…" ? c : glyphs[Math.floor(random(`${i}-${Math.floor(t * 20)}`) * glyphs.length)])).join("");
  return (
    <AbsoluteFill style={{ background: "#0C0B08" }}>
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 60%, rgba(255,197,49,${0.18 * ease(t, P(26), 0.6)}), transparent 60%)` }} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 230, gap: 20 }}>
        <div dir="rtl" style={{ width: 920, padding: "26px 34px", borderRadius: 30, background: PAPER, border: `8px solid ${GOLD}`, rotate: "-1.5deg", scale: interpolate(pop(t, a, 10), [0, 1], [1.4, 1]) }}>
          <Txt size={60} color={INK}>الإجابة التالتة:</Txt>
          <Txt size={74} color={dec > 0 ? BLUE : INK} style={{ minHeight: 100 }}>{dec > 0 ? scrambled : <span style={{ background: INK, color: INK, borderRadius: 10 }}>████████████</span>}</Txt>
        </div>
        <div style={{ position: "relative", width: 760, height: 760, opacity: ease(t, P(26), 0.3) }}>
          <Sequence from={f(P(26))} layout="none"><OffthreadVideo src={staticFile("ep22/ClockArc.webm")} transparent style={{ width: 760, height: 760 }} /></Sequence>
          <div dir="ltr" style={{ position: "absolute", top: 210, left: 0, right: 0, textAlign: "center", fontFamily: H, fontSize: 60, color: "rgba(255,255,255,.85)" }}>{ar(interpolate(t, [P(26) + 0.3, P(26) + 2.9], [7, 27], clamp) < 10 ? `2:0${Math.round(interpolate(t, [P(26) + 0.3, P(26) + 2.9], [7, 27], clamp))}` : `2:${Math.round(interpolate(t, [P(26) + 0.3, P(26) + 2.9], [7, 27], clamp))}`)}</div>
        </div>
        {t >= P(27) && <Hit t={t} at={P(27)} from={1.3}><Txt size={70}><span style={{ fontFamily: EMO }}>📕</span> اقفل الكتاب… <span style={{ color: GOLD }}>واختبر نفسك</span></Txt></Hit>}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/* ═══ 12. RECALL: handwriting from memory, red pen marks only the mistakes ═══ */
const Recall: React.FC<{ t: number }> = ({ t }) => {
  const a = SC.recall[0];
  const lines: [string, boolean][] = [["١. قانون أوم: V = I × R", true], ["٢. التوصيل على التوالي: المقاومات بتتجمع", true], ["٣. على التوازي: التيار واحد", false], ["٤. الجهد = الشغل ÷ الشحنة", true]];
  return (
    <AbsoluteFill style={{ background: "#E9E1CF" }}>
      <div style={{ position: "absolute", inset: "220px 60px 520px", background: PAPER, borderRadius: 14, boxShadow: "0 20px 60px rgba(0,0,0,.25)", backgroundImage: "repeating-linear-gradient(0deg, transparent 0 86px, rgba(36,69,200,.18) 86px 89px)", padding: "60px 50px" }}>
        <div dir="rtl" style={{ fontFamily: H, fontSize: 50, color: BLUE, marginBottom: 24 }}>من دماغي — من غير ما أبص <span style={{ fontFamily: EMO }}>🙈</span></div>
        {lines.map(([l, ok], i) => {
          const at = a + 0.25 + i * 0.55;
          const chars = Math.floor(interpolate(t, [at, at + 0.5], [0, l.length], clamp));
          const mark = P(28) + 1.4 + i * 0.25;
          return (
            <div key={i} dir="rtl" style={{ position: "relative", fontFamily: CH, fontSize: 46, color: "#22305E", minHeight: 89, lineHeight: "89px", rotate: `${(random(`r${i}`) - 0.5) * 1.6}deg` }}>
              <span>{l.slice(0, chars)}</span>
              {t >= mark && <span style={{ position: "absolute", left: 0, top: 0, fontFamily: H, fontSize: 70, color: ok ? "#1F9D55" : RED, scale: interpolate(pop(t, mark, 10), [0, 1], [2, 1]) }}>{ok ? "✓" : "✗"}</span>}
              {!ok && t >= mark + 0.4 && <div style={{ fontFamily: CH, fontWeight: 700, fontSize: 38, color: RED, height: 89, lineHeight: "89px", opacity: ease(t, mark + 0.4, 0.2) }}>← صح: على التوازي الجهد واحد</div>}
            </div>
          );
        })}
      </div>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-end", paddingBottom: 400 }}>
        {t >= P(29) && <Hit t={t} at={P(29)} from={1.3}><Txt size={58} color={INK} style={{ background: GOLD, padding: "6px 30px", borderRadius: 20 }}>الاسترجاع &gt; إنك تقرا تاني</Txt></Hit>}
      </AbsoluteFill>
      <Source t={t} at={P(29) + 0.3} dark>Roediger &amp; Karpicke · 2006</Source>
    </AbsoluteFill>
  );
};

/* ═══ 13. APP: توقّع makes the questions from your own ملزمة (real screen) ═══ */
const App: React.FC<{ t: number }> = ({ t }) => {
  const a = SC.app[0];
  const up = P(31);
  return (
    <AbsoluteFill style={{ background: "#EEF2FF" }}>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 240, gap: 26 }}>
        <Txt size={60} color={INK} style={{ opacity: ease(t, a, 0.3) }}>ماتألّفش أسئلة الساعة ٢ <span style={{ fontFamily: EMO }}>😵‍💫</span></Txt>
        <div dir="rtl" style={{ display: "flex", alignItems: "center", gap: 20, padding: "18px 30px", borderRadius: 26, background: "#fff", boxShadow: "0 14px 36px rgba(36,69,200,.15)", translate: `${(1 - ease(t, up, 0.35)) * 900}px 0` }}>
          <Emo e="📄" size={70} />
          <div>
            <div style={{ fontFamily: CH, fontWeight: 700, fontSize: 42, color: INK }}>ملزمة المستر — فيزيا.pdf</div>
            <div style={{ height: 12, width: 420, borderRadius: 6, background: "#E3E8FA", marginTop: 8, overflow: "hidden" }}><div style={{ height: "100%", width: `${100 * ease(t, up + 0.2, 1.1)}%`, background: BLUE }} /></div>
          </div>
        </div>
        <div style={{ width: 860, borderRadius: 34, overflow: "hidden", boxShadow: "0 30px 80px rgba(36,69,200,.3)", position: "relative", opacity: ease(t, up + 1.3, 0.3), translate: `0 ${(1 - ease(t, up + 1.3, 0.4)) * 160}px` }}>
          <Img src={staticFile("ep20/question.png")} style={{ width: "100%", display: "block" }} />
          <div dir="rtl" style={{ position: "absolute", top: 16, left: 16, display: "flex", gap: 10, alignItems: "center", background: "#fff", padding: "8px 18px", borderRadius: 20, boxShadow: "0 6px 16px rgba(0,0,0,.1)" }}><Logo size={50} /><Txt size={40} color={BLUE}>توقّع</Txt></div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/* ═══ 14. PLAN: the card to save (hold ≥ 1 s) — and the lamp goes off ═══ */
const Plan: React.FC<{ t: number }> = ({ t }) => {
  const a = SC.plan[0];
  const steps: [string, string][] = [["📕", "اقفل الكتاب"], ["🧠", "٢٠ دقيقة أسئلة من دماغك"], ["✍️", "صحّح الغلط بس"], ["😴", "نام"]];
  const dark = ease(t, P(33) + 0.6, 0.8);
  return (
    <AbsoluteFill style={{ background: "#F3EEE2" }}>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 260, gap: 22 }}>
        <div dir="rtl" style={{ display: "flex", alignItems: "center", gap: 16 }}><Txt size={62} color={BLUE}>آخر ٢٠ دقيقة قبل النوم</Txt></div>
        <Txt size={46} color={INK}>🔖 احفظها لليلة الامتحان</Txt>
        <div style={{ display: "grid", gap: 16, marginTop: 10 }}>
          {steps.map(([e, s], i) => (
            <Hit key={s} t={t} at={a + 0.1 + i * 0.22} from={1.3}>
              <div dir="rtl" style={{ width: 900, display: "flex", alignItems: "center", gap: 22, padding: "16px 30px", borderRadius: 28, background: "#fff", boxShadow: "0 12px 30px rgba(36,69,200,.12)", border: i === 1 ? `5px solid ${BLUE}` : "none" }}>
                <div style={{ width: 76, height: 76, borderRadius: "50%", background: INK, display: "grid", placeItems: "center" }}><Txt size={46} color={GOLD}>{ar(i + 1)}</Txt></div>
                <Emo e={e} size={64} />
                <Txt size={52} color={INK} style={{ flex: 1, textAlign: "right" }}>{s}</Txt>
              </div>
            </Hit>
          ))}
        </div>
        {t >= P(33) && <Hit t={t} at={P(33)} from={1.2}><Txt size={56} color={INK} style={{ marginTop: 18 }}>وإنت عارف إنت واقف فين.</Txt></Hit>}
      </AbsoluteFill>
      <AbsoluteFill style={{ background: `rgba(5,6,10,${0.78 * dark})`, pointerEvents: "none" }} />
    </AbsoluteFill>
  );
};

/* ═══ 15. LOOP: back in the chat — you reply with this video; the last frame is the first ═══ */
const Loop: React.FC<{ t: number }> = ({ t }) => {
  const a = SC.loop[0];
  const sent = P(35);
  const back = END22 - 0.55;
  if (t >= back) return <Hook t={0.04 + (t - back) * 0.1} />;
  return (
    <AbsoluteFill style={{ background: NIGHT }}>
      <ChatHeader t={t} />
      <AbsoluteFill style={{ padding: "360px 34px 0", display: "flex", flexDirection: "column", gap: 18 }}>
        <VoiceNote t={99} start={0} />
        {t >= sent && (
          <div dir="rtl" style={{ alignSelf: "flex-start", width: 560, background: OUT, borderRadius: 22, padding: 12, opacity: ease(t, sent, 0.2), translate: `0 ${(1 - ease(t, sent, 0.3)) * 60}px` }}>
            <div style={{ height: 300, borderRadius: 16, background: "linear-gradient(160deg,#173A57,#0B141A)", display: "grid", placeItems: "center", position: "relative" }}>
              <Txt size={52}>أنام ولا أكمّل؟</Txt>
              <div style={{ position: "absolute", width: 90, height: 90, borderRadius: "50%", background: "rgba(0,0,0,.55)", display: "grid", placeItems: "center", bottom: 20, left: 20 }}><Emo e="▶️" size={44} /></div>
            </div>
            <div style={{ fontFamily: CH, fontSize: 40, color: "#E9EDEF", padding: "10px 8px 0" }}>اتفرج على ده قبل ما تقرر <span style={{ fontFamily: EMO }}>👆</span></div>
            <div dir="ltr" style={{ fontFamily: CH, fontSize: 24, color: "rgba(233,237,239,.6)", padding: "0 8px" }}>{hhmm(sent)} <span style={{ color: "#53BDEB" }}>✓✓</span></div>
          </div>
        )}
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-end", paddingBottom: 470 }}>
        <Hit t={t} at={a + 0.05} from={1.4}><Txt size={96} style={{ textShadow: "0 8px 40px rgba(0,0,0,.8)" }}>ردّ عليه بقى…</Txt></Hit>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** Phrase captions (bottom band) on scenes where the screen isn't already the words. Words light up in time. */
const Caption: React.FC<{ t: number }> = ({ t }) => {
  if (!(["lab", "cram", "twist", "recall", "app", "share"] as Sc[]).some((k) => inS(t, k))) return null;
  const i = PH.findIndex((p) => t >= OFF + p.from - 0.05 && t <= OFF + p.to + 0.15);
  if (i < 0) return null;
  const p = PH[i];
  const words = p.text.split(" ");
  const total = p.text.length;
  let acc = 0;
  const times = words.map((w) => { const s = OFF + p.from + ((p.to - p.from) * acc) / total; acc += w.length + 1; return s; });
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-end", paddingBottom: 340 }}>
      <div dir="rtl" style={{ maxWidth: 960, textAlign: "center", fontFamily: H, fontWeight: 900, fontSize: 50, lineHeight: 1.4, padding: "12px 30px", borderRadius: 24, background: "rgba(10,10,14,.84)" }}>
        {words.map((w, k) => <span key={k} style={{ display: "inline-block", marginInline: 7, color: t >= times[k] && (k === words.length - 1 || t < times[k + 1]) ? GOLD : "#fff", opacity: t >= times[k] ? 1 : 0.4 }}>{w}</span>)}
      </div>
    </AbsoluteFill>
  );
};

const K = (name: string) => staticFile(`sfx/kit/${name}.mp3`);
const S = ({ at, name, v = 0.5 }: { at: number; name: string; v?: number }) => (
  <Sequence name={`sfx ${name} ${at.toFixed(2)}`} from={f(Math.max(0, at))}><Audio src={K(name)} volume={v} /></Sequence>
);

export const Ep22: React.FC = () => {
  const t = useAbs();
  const scenes: Record<Sc, React.FC<{ t: number }>> = { hook: Hook, rescue: Rescue, group: Group, danger: Danger, lab: Lab, cram: Cram, share: Share, notyet: NotYet, twist: Twist, comment: Comment, reveal: Reveal, recall: Recall, app: App, plan: Plan, loop: Loop };
  const cur = (Object.keys(SC) as Sc[]).find((k) => inS(t, k)) ?? "loop";
  const Scene = scenes[cur];
  /** In the last half-second the loop returns to the first frame — the clocks too. */
  const tv = t >= END22 - 0.55 ? 0.04 : t;
  const chat = cur === "hook" || cur === "group" || cur === "share" || cur === "loop";
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <Scene t={t} />
      {chat && <StatusBar t={tv} />}
      <Hud t={tv} low={chat} />
      <Caption t={t} />
      <Room t={t} warm={cur === "recall" || cur === "plan" || cur === "app" ? 0.3 : 1} />

      <Audio src={staticFile("ep22/student-raw.mp3")} />
      <Sequence name="narrator" from={f(OFF)}><Audio src={staticFile("ep22/narr.mp3")} /></Sequence>
      {/* room tone: a quiet night bed under everything */}
      <Audio src={staticFile("sfx/drone.wav")} loop volume={0.06} />
      <Sequence name="tick" from={f(P(25))} durationInFrames={f(P(28) - P(25))}><Audio src={K("time-clock")} loop volume={0.22} /></Sequence>
      <Sequence name="riser to twist" from={f(P(14))} durationInFrames={f(P(16) - P(14))}><Audio src={K("riser-2s-soft")} volume={0.25} /></Sequence>

      <S at={0} name="notification-message-in-clear" v={0.45} />
      <S at={SW(2) - 0.02} name="cinematic-slam-big" v={0.45} />
      <S at={4.7} name="keyboard-typing-quick-short" v={0.22} />
      <S at={P(0) - 0.08} name="whoosh-fast-hard" v={0.35} />
      <S at={P(0) + 0.5} name="digital-scramble" v={0.3} />
      <S at={SC.group[0]} name="whoosh-fast-medium" v={0.3} />
      {[0, 0.55, 1.0, 1.35, 1.62, 1.84].map((g, i) => <S key={i} at={SC.group[0] + 0.1 + g} name="notification-message-in-soft" v={0.35 + i * 0.03} />)}
      <S at={P(3) + 0.35} name="impact-medium-firm" v={0.45} />
      <S at={P(4) + 0.3} name="impact-heavy-firm" v={0.45} />
      <S at={SC.danger[0]} name="reverse-whoosh-short-strong" v={0.35} />
      <S at={P(6)} name="notification-alert-clear" v={0.4} />
      <S at={SC.lab[0]} name="whoosh-medium-soft" v={0.3} />
      <S at={SC.lab[0] + 0.05} name="keyboard-typing-quick-short" v={0.4} />
      <S at={P(8) - 0.2} name="writing-marker-draw" v={0.35} />
      <S at={P(9)} name="pop-medium-in" v={0.3} />
      <S at={SC.cram[0]} name="swish-medium" v={0.3} />
      <S at={SC.cram[0] + 0.85} name="impact-heavy-hard" v={0.5} />
      <S at={SC.cram[0] + 1.0} name="notification-failure-fall" v={0.35} />
      <S at={SC.cram[0] + 1.75} name="impact-heavy-firm" v={0.45} />
      <S at={SC.cram[0] + 1.9} name="notification-failure-fall" v={0.3} />
      <S at={SC.share[0]} name="whoosh-fast-medium" v={0.3} />
      <S at={SC.share[0] + 1.6} name="notification-message-out-clear" v={0.45} />
      <S at={P(13)} name="pop-large-in" v={0.3} />
      <S at={SC.notyet[0] + 0.15} name="phone-vibrate-table" v={0.5} />
      <S at={P(15)} name="cinematic-slam-big" v={0.45} />
      <S at={SC.twist[0] + 0.4} name="notification-success-soft" v={0.35} />
      <S at={P(17)} name="digital-glitch-subtle" v={0.4} />
      <S at={P(18)} name="whoosh-medium-soft" v={0.3} />
      <S at={P(19)} name="time-alarm" v={0.3} />
      <S at={P(20) - 0.05} name="reverse-whoosh-medium-strong" v={0.4} />
      <S at={P(20) + 0.6} name="cinematic-slam-massive" v={0.5} />
      <S at={SC.comment[0]} name="whoosh-fast-soft" v={0.3} />
      <S at={P(22)} name="pop-large-in" v={0.35} />
      <S at={P(22) + 0.35} name="pop-large-in" v={0.35} />
      <S at={P(23)} name="keyboard-typing-quick-short" v={0.4} />
      <S at={P(24)} name="impact-light-firm" v={0.35} />
      <S at={SC.reveal[0] - 0.05} name="whoosh-fast-hard" v={0.35} />
      <S at={P(26) - 0.2} name="digital-decrypt" v={0.45} />
      <S at={P(26) + 1.0} name="notification-success-sparkle" v={0.4} />
      <S at={P(27)} name="impact-light-soft" v={0.35} />
      <S at={SC.recall[0]} name="writing-pen-write" v={0.4} />
      <S at={SC.recall[0] + 1.1} name="writing-pen-write" v={0.35} />
      {[0, 1, 2, 3].map((i) => <S key={`m${i}`} at={P(28) + 1.4 + i * 0.25} name={i === 2 ? "writing-marker-tick" : "writing-pen-tick"} v={0.45} />)}
      <S at={P(29)} name="pop-medium-in" v={0.3} />
      <S at={SC.app[0]} name="swish-medium" v={0.3} />
      <S at={P(31)} name="zip-in-medium" v={0.35} />
      <S at={P(31) + 1.3} name="sting-tech-short" v={0.4} />
      <S at={SC.plan[0]} name="swish-soft" v={0.3} />
      {[0, 1, 2, 3].map((i) => <S key={`p${i}`} at={SC.plan[0] + 0.1 + i * 0.22} name="pop-medium-in" v={0.28} />)}
      <S at={P(33) + 0.6} name="digital-power-down" v={0.35} />
      <S at={SC.loop[0]} name="whoosh-fast-medium" v={0.3} />
      <S at={P(35)} name="notification-message-out-clear" v={0.5} />
      <S at={END22 - 0.55} name="notification-message-in-clear" v={0.35} />
    </AbsoluteFill>
  );
};

export const NARR22 = NARR;
