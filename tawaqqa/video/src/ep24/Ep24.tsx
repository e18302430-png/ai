import { Audio } from "@remotion/media";
import { loadFont } from "@remotion/fonts";
import React from "react";
import { AbsoluteFill, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { f } from "../timeline";
import { Logo, pop } from "../ui";
import { L24, VOICE24 } from "./timeline";

/*
 * Episode 24 «صاحبك جاب ٩٥… وإنت ٦٠» (script: .claude/youtube/scripts/ep24-explainer.txt). Ibrahim sent a reference reel
 * (15 Dec) and asked for «نفس الأسلوب بالمصري»: we take the STYLE only — a top-down desk, real-looking paper props
 * (lined sheet, clipboard, sticky notes), handwritten marker text, a red marker circling things, cut-out paper stickers
 * with a white border, stop-motion jitter (12 fps holds), one-to-three-word captions on top with one yellow word.
 * No copied words, characters or music; our own stick-figure cut-outs.
 * Fact: Nestojko, Bui, Kornell & Bjork (2014), Memory & Cognition — expecting to teach → better, more organised
 * recall; nobody actually taught. Washington University in St. Louis. No grade promise; CTA = ask توقّع (works today).
 */

const ARABIC = "U+0600-06FF, U+0750-077F, U+08A0-08FF, U+200C-200E, U+FB50-FDFF, U+FE70-FEFC";
await Promise.all([
  loadFont({ family: "Heavy", url: staticFile("fonts/cairo-latin-900-normal.woff2"), weight: "900" }),
  loadFont({ family: "Heavy", url: staticFile("fonts/cairo-arabic-900-normal.woff2"), weight: "900", unicodeRange: ARABIC }),
  loadFont({ family: "Hand", url: staticFile("fonts/marhey-latin-700.woff2"), weight: "700" }),
  loadFont({ family: "Hand", url: staticFile("fonts/marhey-arabic-700.woff2"), weight: "700", unicodeRange: ARABIC }),
]);
const H = "Heavy, sans-serif";
const HAND = "Hand, Heavy, sans-serif";
const EMO = "Noto Color Emoji";

const RED = "#D7262E";
const GREEN = "#1E9E55";
const INK = "#1B1B22";
const BLUE_INK = "#23408E";
const YEL = "#FFD43B";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** Start of word `wi` in line `li` (seconds). */
const w = (li: number, wi = 0) => L24[li].words[Math.min(wi, L24[li].words.length - 1)][1];
const END = VOICE24 + 0.6;

/* Stop-motion: props move in 12 fps holds with a tiny per-hold wobble, like hand-placed paper. */
const hold = (t: number) => Math.floor(t * 12);
const rnd = (n: number) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
const wob = (t: number, seed: number, r = 1.2, d = 4) => {
  const h = hold(t) + seed * 31;
  return { rotate: `${(rnd(h) - 0.5) * 2 * r}deg`, translate: `${(rnd(h + 7) - 0.5) * 2 * d}px ${(rnd(h + 13) - 0.5) * 2 * d}px` };
};
/** Slides in from off-desk in 3 stop-motion steps. */
const place = (t: number, at: number, from: [number, number] = [0, 900]) => {
  const k = Math.min(1, Math.max(0, Math.floor(((t - at) * 12)) / 3));
  return { opacity: t >= at ? 1 : 0, translate: `${from[0] * (1 - k)}px ${from[1] * (1 - k)}px` };
};

const Desk: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 30%, #EDEAE3 0%, #D9D5CC 55%, #BDB8AE 100%)", overflow: "hidden" }}>
    <AbsoluteFill style={{ backgroundImage: "repeating-radial-gradient(circle at 20% 30%, rgba(0,0,0,.018) 0 2px, transparent 2px 5px)" }} />
    {children}
  </AbsoluteFill>
);

const Paper: React.FC<{ t: number; seed: number; w?: number; h?: number; children: React.ReactNode; style?: React.CSSProperties; clip?: boolean }> = ({ t, seed, w: W = 860, h: Hh = 1000, children, style, clip }) => (
  <div style={{ position: "relative", width: W, height: Hh, ...wob(t, seed, 0.8, 3), ...style }}>
    {clip && <div style={{ position: "absolute", inset: -40, borderRadius: 26, background: "#E9B949", boxShadow: "0 30px 50px rgba(0,0,0,.28)" }} />}
    <div style={{ position: "absolute", inset: 0, background: "#FBFAF4", borderRadius: 6, boxShadow: clip ? "none" : "0 26px 44px rgba(0,0,0,.26)", backgroundImage: "repeating-linear-gradient(0deg, transparent 0 66px, rgba(35,64,142,.22) 66px 68px)", backgroundPosition: "0 40px" }} />
    <div style={{ position: "absolute", top: 0, bottom: 0, right: 90, width: 3, background: "rgba(215,38,46,.35)" }} />
    {clip && <div style={{ position: "absolute", top: -78, left: "50%", translate: "-50% 0", width: 220, height: 110, borderRadius: "30px 30px 14px 14px", background: "#2A2A30", boxShadow: "0 8px 14px rgba(0,0,0,.35)" }} />}
    <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 20 }}>{children}</div>
  </div>
);

/** Handwritten marker text, written in over ~0.35 s (a wipe right→left, like a pen). */
const Ink: React.FC<{ t: number; at: number; children: React.ReactNode; size?: number; color?: string; dur?: number }> = ({ t, at, children, size = 120, color = INK, dur = 0.35 }) => {
  const p = interpolate(t, [at, at + dur], [0, 100], clamp);
  return <div dir="rtl" style={{ fontFamily: HAND, fontWeight: 700, fontSize: size, lineHeight: 1.15, color, clipPath: `inset(0 0 0 ${100 - p}%)`, opacity: t >= at ? 1 : 0 }}>{children}</div>;
};

/** A red marker loop drawn around something. */
const Circle: React.FC<{ t: number; at: number; w?: number; h?: number; color?: string; dur?: number }> = ({ t, at, w: W = 420, h: Hh = 220, color = RED, dur = 0.45 }) => {
  const p = interpolate(t, [at, at + dur], [0, 1], clamp);
  const d = `M ${W * 0.9} ${Hh * 0.25} C ${W * 1.02} ${Hh * 0.75}, ${W * 0.6} ${Hh * 1.02}, ${W * 0.38} ${Hh * 0.95} C ${W * 0.05} ${Hh * 0.88}, ${W * -0.02} ${Hh * 0.35}, ${W * 0.25} ${Hh * 0.1} C ${W * 0.5} ${Hh * -0.06}, ${W * 0.9} ${Hh * 0.02}, ${W * 0.97} ${Hh * 0.4}`;
  return (
    <svg width={W} height={Hh} style={{ position: "absolute", overflow: "visible", pointerEvents: "none", opacity: t >= at ? 1 : 0 }}>
      <path d={d} fill="none" stroke={color} strokeWidth={14} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />
    </svg>
  );
};
const Cross: React.FC<{ t: number; at: number; s?: number }> = ({ t, at, s = 300 }) => {
  const a = interpolate(t, [at, at + 0.2], [0, 1], clamp);
  const b = interpolate(t, [at + 0.2, at + 0.4], [0, 1], clamp);
  return (
    <svg width={s} height={s} style={{ position: "absolute", overflow: "visible", opacity: t >= at ? 1 : 0 }}>
      <path d={`M ${s * 0.1} ${s * 0.12} L ${s * 0.92} ${s * 0.9}`} stroke={RED} strokeWidth={18} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - a} />
      <path d={`M ${s * 0.9} ${s * 0.1} L ${s * 0.12} ${s * 0.88}`} stroke={RED} strokeWidth={18} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - b} />
    </svg>
  );
};

/** Cut-out paper sticker look: white border + soft shadow around any emoji/SVG. */
const STICK = "drop-shadow(5px 0 0 #fff) drop-shadow(-5px 0 0 #fff) drop-shadow(0 5px 0 #fff) drop-shadow(0 -5px 0 #fff) drop-shadow(0 12px 12px rgba(0,0,0,.3))";
const Sticker: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => <div style={{ filter: STICK, ...style }}>{children}</div>;
const Emo: React.FC<{ e: string; size?: number }> = ({ e, size = 180 }) => <div style={{ fontFamily: EMO, fontSize: size, lineHeight: 1 }}>{e}</div>;

/** Our own stick-figure cut-out (no borrowed characters). */
const Fig: React.FC<{ size?: number; color?: string; glasses?: boolean; arm?: "up" | "down" | "point" }> = ({ size = 220, color = BLUE_INK, glasses, arm = "down" }) => (
  <svg width={size * 0.6} height={size} viewBox="0 0 60 100" style={{ filter: STICK, overflow: "visible" }}>
    <rect x="-4" y="-4" width="68" height="108" rx="16" fill="#fff" />
    <circle cx="30" cy="18" r="12" fill="#fff" stroke={color} strokeWidth="3.4" />
    <circle cx="25.5" cy="17" r="1.8" fill={color} /><circle cx="34.5" cy="17" r="1.8" fill={color} />
    <path d="M 25 23 Q 30 27 35 23" fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" />
    {glasses && <path d="M 20 16 h 9 M 31 16 h 9 M 29 16 h 2" stroke={color} strokeWidth="2.2" />}
    <path d="M 30 30 L 30 66" stroke={color} strokeWidth="3.4" strokeLinecap="round" />
    {arm === "down" && <path d="M 30 40 L 17 58 M 30 40 L 43 58" stroke={color} strokeWidth="3.4" strokeLinecap="round" />}
    {arm === "up" && <path d="M 30 40 L 15 26 M 30 40 L 45 26" stroke={color} strokeWidth="3.4" strokeLinecap="round" />}
    {arm === "point" && <path d="M 30 40 L 17 58 M 30 40 L 50 32" stroke={color} strokeWidth="3.4" strokeLinecap="round" />}
    <path d="M 30 66 L 19 92 M 30 66 L 41 92" stroke={color} strokeWidth="3.4" strokeLinecap="round" />
  </svg>
);
const Bubble: React.FC<{ children: React.ReactNode; size?: number; style?: React.CSSProperties }> = ({ children, size = 46, style }) => (
  <Sticker style={style}>
    <div dir="rtl" style={{ background: "#fff", border: `4px solid ${INK}`, borderRadius: 40, padding: "10px 26px", fontFamily: HAND, fontWeight: 700, fontSize: size, color: INK, whiteSpace: "nowrap" }}>{children}</div>
  </Sticker>
);
const Note: React.FC<{ t: number; seed: number; children: React.ReactNode; color?: string; size?: number }> = ({ t, seed, children, color = YEL, size = 360 }) => (
  <div style={{ width: size, height: size, background: color, boxShadow: "0 18px 26px rgba(0,0,0,.25)", display: "grid", placeItems: "center", padding: 24, ...wob(t, seed, 2.5, 3) }}>{children}</div>
);

/* ═══ scenes (by voice line) ═══ */
const SC: [number, number][] = L24.map((l, i) => [i === 0 ? 0 : w(i), i + 1 < L24.length ? w(i + 1) : END]);
const at = (t: number, i: number) => t >= SC[i][0] && t < SC[i][1];

const Hook: React.FC<{ t: number; loop?: boolean }> = ({ t, loop }) => {
  const s = loop ? SC[14][0] : 0;
  return (
    <Desk>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 140 }}>
        <div style={place(t, s, [0, 1200])}>
          <Paper t={t} seed={1}>
            <Ink t={t} at={s + 0.05} size={110} color={GREEN}>صاحبك</Ink>
            <div style={{ position: "relative", display: "grid", placeItems: "center" }}>
              <Ink t={t} at={s + 0.35} size={230} color={GREEN}>٩٥</Ink>
              {!loop && <div style={{ position: "absolute", left: -40, top: 0 }}><Circle t={t} at={w(0, 2)} w={380} h={240} color={GREEN} /></div>}
            </div>
            <Ink t={t} at={loop ? s + 0.6 : w(0, 4)} size={110} color={RED}>{loop ? "إنت؟" : "وإنت"}</Ink>
            <div style={{ position: "relative", display: "grid", placeItems: "center" }}>
              {loop ? <Ink t={t} at={w(14, 2)} size={150} color={BLUE_INK}>الشلة حواليك 👥</Ink> : <Ink t={t} at={w(0, 5)} size={230} color={RED}>٦٠</Ink>}
            </div>
          </Paper>
        </div>
        {!loop && t >= w(0, 4) && <Sticker style={{ position: "absolute", right: 70, top: 1260, ...wob(t, 5, 6, 6) }}><Emo e="👉" size={170} /></Sticker>}
      </AbsoluteFill>
    </Desk>
  );
};

const Same: React.FC<{ t: number }> = ({ t }) => (
  <Desk>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 70, paddingTop: 120 }}>
      <div dir="rtl" style={{ display: "flex", alignItems: "center", gap: 40, ...place(t, SC[1][0], [900, 0]) }}>
        <Sticker style={wob(t, 2, 3)}><Emo e="📘" size={240} /></Sticker>
        <div style={{ fontFamily: HAND, fontSize: 170, color: INK }}>=</div>
        <Sticker style={wob(t, 3, 3)}><Emo e="📘" size={240} /></Sticker>
      </div>
      {t >= w(1, 2) && <div dir="rtl" style={{ display: "flex", alignItems: "flex-end", gap: 30, ...place(t, w(1, 2), [-900, 0]) }}><Fig size={330} glasses arm="point" /><Bubble>المستر هو هو</Bubble></div>}
    </AbsoluteFill>
  </Desk>
);

const Smarter: React.FC<{ t: number }> = ({ t }) => (
  <Desk>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 140 }}>
      <Paper t={t} seed={4} h={720} clip>
        <div style={{ position: "relative", display: "grid", placeItems: "center" }}>
          <Ink t={t} at={SC[2][0] + 0.1} size={200}>أذكى؟</Ink>
          <div style={{ position: "absolute", left: 40, top: -20 }}><Cross t={t} at={w(2, 3)} s={360} /></div>
        </div>
      </Paper>
    </AbsoluteFill>
  </Desk>
);

/** The «شلة»: four cut-outs around the one who explains. */
const Shilla: React.FC<{ t: number; you?: boolean }> = ({ t, you }) => {
  const i = you ? 14 : 3;
  const explains = !you && t >= SC[4][0];
  return (
    <Desk>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 140 }}>
        <div style={{ position: "relative", width: 960, height: 1100 }}>
          {[[60, 90], [700, 90], [40, 640], [720, 640]].map(([x, y], k) => (
            <div key={k} style={{ position: "absolute", left: x, top: y, ...place(t, SC[i][0] + 0.12 * k, [x < 400 ? -700 : 700, 0]), ...wob(t, 10 + k, 2, 3) }}>
              <Fig size={260} color={["#7A3FB8", "#C2410C", "#0F766E", "#B91C1C"][k]} arm={explains ? "down" : "up"} />
              {explains && <Sticker style={{ position: "absolute", top: -20, left: 120 }}><Emo e="👂" size={70} /></Sticker>}
            </div>
          ))}
          <div style={{ position: "absolute", left: 330, top: 330, ...place(t, SC[i][0] + 0.5, [0, 900]) }}>
            <Fig size={380} color={BLUE_INK} arm={explains || you ? "point" : "down"} />
            {you && <div style={{ position: "absolute", top: -120, left: -40, width: 460, textAlign: "center" }}><Ink t={t} at={w(14, 3)} size={90} color={RED}>ده إنت 👇</Ink></div>}
          </div>
          {!you && !explains && t >= w(3, 7) && <Bubble style={{ position: "absolute", left: 120, top: 20, ...wob(t, 20, 2) }}>اشرحلنا الحتة دي 🙏</Bubble>}
          {explains && <Bubble style={{ position: "absolute", left: 260, top: 210, ...wob(t, 21, 2) }}>بصّوا… الفكرة إن…</Bubble>}
          {explains && <div style={{ position: "absolute", left: 290, top: 300 }}><Circle t={t} at={w(4, 1)} w={340} h={560} /></div>}
          {you && t >= w(14, 3) && <div style={{ position: "absolute", left: 290, top: 300 }}><Circle t={t} at={w(14, 3)} w={340} h={560} color={GREEN} /></div>}
        </div>
      </AbsoluteFill>
    </Desk>
  );
};

const Share: React.FC<{ t: number }> = ({ t }) => (
  <Desk>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 160 }}>
      <div style={place(t, SC[5][0], [0, 900])}>
        <Note t={t} seed={30} size={640}>
          <div style={{ display: "grid", justifyItems: "center", gap: 20 }}>
            <Ink t={t} at={SC[5][0] + 0.2} size={96}>ابعته للشلة 📤</Ink>
            <Ink t={t} at={w(5, 4)} size={70} color={BLUE_INK}>ومين فيكم بيشرح؟</Ink>
          </div>
        </Note>
      </div>
    </AbsoluteFill>
  </Desk>
);

const Study: React.FC<{ t: number }> = ({ t }) => {
  const result = t >= SC[8][0];
  return (
    <Desk>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 46, paddingTop: 150 }}>
        <div style={{ ...place(t, SC[6][0], [0, -900]), ...wob(t, 40, 1) }}>
          <div dir="ltr" style={{ background: INK, color: "#fff", fontFamily: H, fontSize: 38, padding: "12px 28px", borderRadius: 10 }}>Washington University in St. Louis · 2014</div>
        </div>
        <div dir="rtl" style={{ display: "flex", gap: 28 }}>
          {[["📝", "هتمتحنوا", w(7, 1)], ["🧑‍🏫", "هتشرحوه لحد", w(7, 4)]].map(([e, s, a], k) => (
            <div key={k} style={{ position: "relative", ...place(t, a as number, [k ? -800 : 800, 0]) }}>
              <Paper t={t} seed={41 + k} w={380} h={500}>
                <Emo e={e as string} size={150} />
                <Ink t={t} at={(a as number) + 0.1} size={k ? 62 : 74}>{s}</Ink>
              </Paper>
              {k === 1 && result && <div dir="ltr" style={{ position: "absolute", left: 20, top: 30 }}><Circle t={t} at={w(8, 3)} w={340} h={440} color={GREEN} /></div>}
            </div>
          ))}
        </div>
        {result && <Ink t={t} at={w(8, 3)} size={110} color={GREEN}>افتكروا أكتر ✓</Ink>}
      </AbsoluteFill>
    </Desk>
  );
};

const Twist: React.FC<{ t: number }> = ({ t }) => {
  const k = interpolate(pop(t, w(9, 2), 9), [0, 1], [2.2, 1]);
  return (
    <Desk>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 40, paddingTop: 140 }}>
        <Sticker style={wob(t, 50, 4)}><Emo e="🤯" size={260} /></Sticker>
        <Paper t={t} seed={51} h={560}>
          <Ink t={t} at={SC[9][0] + 0.1} size={96}>والغريبة؟</Ink>
          {t >= w(9, 2) && <div dir="rtl" style={{ scale: k, rotate: "-6deg", border: `10px solid ${RED}`, borderRadius: 20, padding: "6px 30px", fontFamily: H, fontSize: 92, color: RED }}>ولا واحد شرح!</div>}
        </Paper>
      </AbsoluteFill>
    </Desk>
  );
};

const Comment: React.FC<{ t: number }> = ({ t }) => (
  <Desk>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 60, paddingTop: 160 }}>
      <Ink t={t} at={SC[10][0]} size={96}>💬 اكتب في الكومنت</Ink>
      <div dir="rtl" style={{ display: "flex", gap: 50 }}>
        <div style={place(t, w(10, 3), [700, 0])}><Note t={t} seed={60} size={380}><Ink t={t} at={w(10, 3)} size={110}>بشرح</Ink></Note></div>
        <div style={place(t, w(10, 5), [-700, 0])}><Note t={t} seed={61} size={380} color="#9BE7C4"><Ink t={t} at={w(10, 5)} size={110}>بسمع</Ink></Note></div>
      </div>
    </AbsoluteFill>
  </Desk>
);

const Plan: React.FC<{ t: number }> = ({ t }) => {
  const mark = t >= SC[12][0];
  const rows: [string, number][] = [["١. اقفل الملزمة 📕", w(11, 1)], ["٢. اشرح بصوت عالي 🗣️", w(11, 4)], ["٣. لكرسي 🪑 لمراية 🪞", w(11, 8)], ["٤. ذاكر اللي وقفت عنده ⭐", SC[12][0]]];
  return (
    <Desk>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 140 }}>
        <Paper t={t} seed={70} h={1080} clip>
          <Ink t={t} at={SC[11][0]} size={88} color={BLUE_INK}>خطة النهارده 🔖</Ink>
          <div style={{ display: "grid", gap: 26, marginTop: 20, justifyItems: "end", width: 700 }}>
            {rows.map(([s, a], k) => (
              <div key={s} style={{ position: "relative" }}>
                <Ink t={t} at={a} size={58} color={k === 3 ? RED : INK}>{s}</Ink>
                {k === 3 && mark && <div style={{ position: "absolute", left: -30, top: -20 }}><Circle t={t} at={w(12, 3)} w={720} h={130} /></div>}
              </div>
            ))}
          </div>
        </Paper>
      </AbsoluteFill>
    </Desk>
  );
};

const Ask: React.FC<{ t: number }> = ({ t }) => (
  <Desk>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 160 }}>
      <div style={{ ...place(t, SC[13][0], [0, 1000]), ...wob(t, 80, 1.5) }}>
        <div style={{ width: 640, height: 1080, borderRadius: 70, background: "#111", padding: 22, boxShadow: "0 30px 50px rgba(0,0,0,.35)" }}>
          <div dir="rtl" style={{ width: "100%", height: "100%", borderRadius: 52, background: "#F4F6FF", padding: 34, display: "grid", alignContent: "start", gap: 24 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}><Logo size={70} /><div style={{ fontFamily: H, fontSize: 52, color: "#2445C8" }}>توقّع</div></div>
            {t >= w(13, 1) && <div style={{ justifySelf: "start", background: "#2445C8", color: "#fff", fontFamily: H, fontSize: 40, padding: "14px 22px", borderRadius: 24 }}>وقفت هنا… مش عارف أكمّل الشرح</div>}
            {t >= w(13, 2) && ["١. خلّينا نبدأ من الفكرة الأساسية", "٢. طب لو قلتها بكلامك؟", "٣. كمّل إنت الخطوة الجاية 👇"].map((x, k) => (
              <div key={x} style={{ justifySelf: "end", background: "#fff", fontFamily: H, fontSize: 38, padding: "12px 20px", borderRadius: 20, opacity: t >= w(13, 2) + 0.35 * k ? 1 : 0 }}>{x}</div>
            ))}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  </Desk>
);

/** Top captions: 1–3 words at a time, white with a black outline, one yellow word (the longest). */
const Top: React.FC<{ t: number }> = ({ t }) => {
  const line = L24.find((l) => t >= l.from - 0.05 && t <= l.to + 0.2);
  if (!line) return null;
  const ws = line.words;
  const idx = Math.max(0, ws.findIndex((x) => t < x[2]));
  const cur = idx === -1 ? ws.length - 1 : idx;
  const start = Math.floor(cur / 2) * 2;
  const chunk = ws.slice(start, start + 2);
  const key = chunk.reduce((b, x, i) => (x[0].length > chunk[b][0].length ? i : b), 0);
  return (
    <AbsoluteFill style={{ alignItems: "center", paddingTop: 170 }}>
      <div dir="rtl" style={{ fontFamily: H, fontWeight: 900, fontSize: 92, lineHeight: 1.1, display: "flex", gap: 22, WebkitTextStroke: "12px #000", paintOrder: "stroke fill", scale: interpolate(pop(t, chunk[0][1], 14), [0, 1], [1.15, 1]) }}>
        {chunk.map(([x], i) => <span key={i} style={{ color: i === key ? YEL : "#fff" }}>{x}</span>)}
      </div>
    </AbsoluteFill>
  );
};

const K = (name: string) => staticFile(`sfx/kit/${name}.mp3`);
const sfx = (sec: number) => f(Math.max(0, sec));
const S = ({ at: a, name, v = 0.45 }: { at: number; name: string; v?: number }) => (
  <Sequence name={`sfx ${name} ${a.toFixed(2)}`} from={sfx(a)}><Audio src={K(name)} volume={v} /></Sequence>
);

export const Ep24: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {at(t, 0) && <Hook t={t} />}
      {at(t, 1) && <Same t={t} />}
      {at(t, 2) && <Smarter t={t} />}
      {(at(t, 3) || at(t, 4)) && <Shilla t={t} />}
      {at(t, 5) && <Share t={t} />}
      {(at(t, 6) || at(t, 7) || at(t, 8)) && <Study t={t} />}
      {at(t, 9) && <Twist t={t} />}
      {at(t, 10) && <Comment t={t} />}
      {(at(t, 11) || at(t, 12)) && <Plan t={t} />}
      {at(t, 13) && <Ask t={t} />}
      {t >= SC[14][0] && t < END && <Shilla t={t} you />}
      {t >= END && <Hook t={0.6} />}
      <Top t={t} />

      <Audio src={staticFile("ep24-voice.mp3")} />
      <Sequence name="bed" from={0} durationInFrames={sfx(END)}><Audio src={staticFile("sfx/pad.wav")} loop volume={0.07} /></Sequence>

      <S at={0} name="cinematic-slam-big" v={0.5} />
      <S at={0.05} name="writing-marker-write" v={0.5} />
      <S at={w(0, 2)} name="writing-marker-draw" v={0.5} />
      <S at={w(0, 5)} name="writing-marker-write" v={0.5} />
      <S at={w(0, 5) + 0.2} name="impact-medium-firm" v={0.45} />
      <S at={SC[1][0]} name="swish-medium" v={0.35} />
      <S at={w(1, 2)} name="pop-medium-in" v={0.4} />
      <S at={SC[2][0]} name="writing-marker-write" v={0.45} />
      <S at={w(2, 3)} name="writing-scribble" v={0.5} />
      <S at={SC[3][0]} name="swish-hard" v={0.35} />
      <S at={w(3, 7)} name="pop-large-in" v={0.4} />
      <S at={w(4, 1)} name="writing-marker-draw" v={0.5} />
      <S at={SC[5][0]} name="swish-medium" v={0.35} />
      <S at={w(5, 4)} name="writing-marker-write" v={0.4} />
      <S at={SC[6][0]} name="whoosh-fast-medium" v={0.35} />
      <S at={w(7, 1)} name="pop-medium-in" v={0.4} />
      <S at={w(7, 4)} name="pop-medium-in" v={0.4} />
      <S at={w(8, 3)} name="writing-marker-draw" v={0.5} />
      <S at={w(8, 3) + 0.3} name="notification-success-pluck" v={0.4} />
      <S at={SC[9][0] - 0.05} name="reverse-whoosh-medium-strong" v={0.4} />
      <S at={w(9, 2)} name="cinematic-slam-big" v={0.55} />
      <S at={SC[10][0]} name="swish-medium" v={0.35} />
      <S at={w(10, 3)} name="pop-large-in" v={0.4} />
      <S at={w(10, 5)} name="pop-large-in" v={0.4} />
      <S at={SC[11][0]} name="writing-marker-write" v={0.45} />
      <S at={w(11, 4)} name="writing-pen-tick" v={0.4} />
      <S at={w(11, 8)} name="writing-pen-tick" v={0.4} />
      <S at={w(12, 3)} name="writing-marker-draw" v={0.5} />
      <S at={SC[13][0]} name="whoosh-fast-medium" v={0.35} />
      <S at={w(13, 2)} name="sting-tech-short" v={0.35} />
      <S at={SC[14][0]} name="swish-hard" v={0.4} />
      <S at={w(14, 3)} name="writing-marker-draw" v={0.5} />
    </AbsoluteFill>
  );
};
