import { Audio } from "@remotion/media";
import { loadFont } from "@remotion/fonts";
import React from "react";
import { AbsoluteFill, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { f } from "../timeline";
import { Logo, pop } from "../ui";
import { L25, VOICE25 } from "./timeline";

/*
 * Episode 25 «بتتعب على الفاضي» (script: .claude/youtube/scripts/ep25-enter.txt). Ibrahim's brief (15 Dec):
 * clear Egyptian voice, a SHOCKING hook that stings the student, the solution is توقّع, the goal is to get people
 * INTO the platform, ~40s only. Hook family = وجع مباشر / direct wound (ep24 was رقم صادم, so not repeated).
 * Structure: wound (you work hard for nothing, you forget, you study the wrong things) → the exam moment where it
 * all misfires → «هنا بييجي دور توقّع» → a real phone demo (upload material → top points → questions + Egyptian
 * tutor) → before/after → CTA «ادخل جرّبه دلوقتي». Honest: no grade promise, no exam leak («ركّز على أهم النقاط»
 * = focus guidance from analysing the material, not the real exam paper), no invented numbers.
 */

const ARABIC = "U+0600-06FF, U+0750-077F, U+08A0-08FF, U+200C-200E, U+FB50-FDFF, U+FE70-FEFC";
await Promise.all([
  loadFont({ family: "Heavy", url: staticFile("fonts/cairo-latin-900-normal.woff2"), weight: "900" }),
  loadFont({ family: "Heavy", url: staticFile("fonts/cairo-arabic-900-normal.woff2"), weight: "900", unicodeRange: ARABIC }),
]);
const H = "Heavy, sans-serif";
const BODY = "Heavy, sans-serif";
const EMO = "Noto Color Emoji";

const RED = "#E23744";
const GREEN = "#1E9E55";
const INK = "#1B1B22";
const BRAND = "#2445C8";
const YEL = "#FFD43B";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

const w = (li: number, wi = 0) => L25[li].words[Math.min(wi, L25[li].words.length - 1)][1];
const END = VOICE25 + 1.0;

const rnd = (n: number) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
/** gentle float so static frames feel alive */
const float = (t: number, seed: number, r = 1, d = 6) => ({
  transform: `translate(${Math.sin(t * 1.6 + seed) * d}px, ${Math.cos(t * 1.3 + seed) * d}px) rotate(${Math.sin(t * 1.1 + seed) * r}deg)`,
});
/** pop-in that settles */
const rise = (t: number, at: number, from = 80) => ({
  opacity: interpolate(t, [at, at + 0.25], [0, 1], clamp),
  transform: `translateY(${interpolate(pop(t, at, 13), [0, 1], [from, 0])}px)`,
});

/* ═══ backdrops ═══ */
const Stage: React.FC<{ children: React.ReactNode; warm?: boolean }> = ({ children, warm }) => (
  <AbsoluteFill style={{ background: warm
    ? "radial-gradient(ellipse at 50% 28%, #EAF0FF 0%, #D7E2Fb 55%, #B9CBF4 100%)"
    : "radial-gradient(ellipse at 50% 30%, #F3F1EC 0%, #E4E0D7 55%, #CFCABF 100%)", overflow: "hidden" }}>
    <AbsoluteFill style={{ backgroundImage: "repeating-linear-gradient(0deg, transparent 0 78px, rgba(35,64,142,.05) 78px 80px)" }} />
    {children}
  </AbsoluteFill>
);

const STICK = "drop-shadow(5px 0 0 #fff) drop-shadow(-5px 0 0 #fff) drop-shadow(0 5px 0 #fff) drop-shadow(0 -5px 0 #fff) drop-shadow(0 12px 14px rgba(0,0,0,.28))";
const Emo: React.FC<{ e: string; size?: number; style?: React.CSSProperties }> = ({ e, size = 180, style }) => <div style={{ fontFamily: EMO, fontSize: size, lineHeight: 1, ...style }}>{e}</div>;

/** our own stick-figure (no borrowed characters) */
const Fig: React.FC<{ size?: number; color?: string; mood?: "tired" | "ok" | "happy"; arm?: "down" | "up" | "point" }> = ({ size = 320, color = INK, mood = "ok", arm = "down" }) => (
  <svg width={size * 0.6} height={size} viewBox="0 0 60 100" style={{ filter: STICK, overflow: "visible" }}>
    <circle cx="30" cy="18" r="12" fill="#fff" stroke={color} strokeWidth="3.4" />
    <circle cx="25.5" cy="17" r="1.8" fill={color} /><circle cx="34.5" cy="17" r="1.8" fill={color} />
    {mood === "tired" && <path d="M 24 24 Q 30 21 36 24" fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" />}
    {mood === "ok" && <path d="M 25 23 L 35 23" fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" />}
    {mood === "happy" && <path d="M 25 22 Q 30 27 35 22" fill="none" stroke={color} strokeWidth="2.6" strokeLinecap="round" />}
    <path d="M 30 30 L 30 66" stroke={color} strokeWidth="3.4" strokeLinecap="round" />
    {arm === "down" && <path d="M 30 40 L 17 58 M 30 40 L 43 58" stroke={color} strokeWidth="3.4" strokeLinecap="round" />}
    {arm === "up" && <path d="M 30 40 L 15 26 M 30 40 L 45 26" stroke={color} strokeWidth="3.4" strokeLinecap="round" />}
    {arm === "point" && <path d="M 30 40 L 17 58 M 30 40 L 50 30" stroke={color} strokeWidth="3.4" strokeLinecap="round" />}
    <path d="M 30 66 L 19 92 M 30 66 L 41 92" stroke={color} strokeWidth="3.4" strokeLinecap="round" />
  </svg>
);

/** a sheet of lined paper */
const Paper: React.FC<{ w?: number; h?: number; children?: React.ReactNode; style?: React.CSSProperties; tilt?: number }> = ({ w: W = 520, h: Hh = 660, children, style, tilt = 0 }) => (
  <div style={{ position: "relative", width: W, height: Hh, transform: `rotate(${tilt}deg)`, ...style }}>
    <div style={{ position: "absolute", inset: 0, background: "#FCFBF6", borderRadius: 10, boxShadow: "0 26px 44px rgba(0,0,0,.24)", backgroundImage: "repeating-linear-gradient(0deg, transparent 0 52px, rgba(35,64,142,.18) 52px 54px)", backgroundPosition: "0 34px" }} />
    <div style={{ position: "absolute", top: 0, bottom: 0, right: 70, width: 3, background: "rgba(226,55,68,.3)" }} />
    <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 18, padding: 40 }}>{children}</div>
  </div>
);

const Cross: React.FC<{ t: number; at: number; s?: number; color?: string }> = ({ t, at, s = 300, color = RED }) => {
  const a = interpolate(t, [at, at + 0.18], [0, 1], clamp), b = interpolate(t, [at + 0.18, at + 0.36], [0, 1], clamp);
  return (
    <svg width={s} height={s} style={{ position: "absolute", overflow: "visible", opacity: t >= at ? 1 : 0 }}>
      <path d={`M ${s * 0.1} ${s * 0.12} L ${s * 0.92} ${s * 0.9}`} stroke={color} strokeWidth={20} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - a} />
      <path d={`M ${s * 0.9} ${s * 0.1} L ${s * 0.12} ${s * 0.88}`} stroke={color} strokeWidth={20} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - b} />
    </svg>
  );
};
const Ring: React.FC<{ t: number; at: number; w?: number; h?: number; color?: string }> = ({ t, at, w: W = 420, h: Hh = 220, color = RED }) => {
  const p = interpolate(t, [at, at + 0.5], [0, 1], clamp);
  const d = `M ${W * 0.9} ${Hh * 0.22} C ${W * 1.04} ${Hh * 0.78}, ${W * 0.58} ${Hh * 1.04}, ${W * 0.36} ${Hh * 0.95} C ${W * 0.02} ${Hh * 0.86}, ${W * -0.03} ${Hh * 0.32}, ${W * 0.26} ${Hh * 0.08} C ${W * 0.52} ${Hh * -0.08}, ${W * 0.94} ${Hh * 0.0}, ${W * 0.97} ${Hh * 0.42}`;
  return (
    <svg width={W} height={Hh} style={{ position: "absolute", overflow: "visible", pointerEvents: "none", opacity: t >= at ? 1 : 0 }}>
      <path d={d} fill="none" stroke={color} strokeWidth={13} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />
    </svg>
  );
};

/* phone frame */
const Phone: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <div style={{ width: 660, height: 1160, borderRadius: 72, background: "#0E1016", padding: 20, boxShadow: "0 36px 60px rgba(0,0,0,.4)", ...style }}>
    <div dir="rtl" style={{ width: "100%", height: "100%", borderRadius: 54, background: "#F5F7FF", overflow: "hidden", display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "26px 30px", background: "#fff", borderBottom: "2px solid #E7ECFb" }}>
        <Logo size={64} /><div style={{ fontFamily: H, fontSize: 50, color: BRAND }}>توقّع</div>
      </div>
      <div style={{ flex: 1, padding: 30, display: "flex", flexDirection: "column", gap: 22 }}>{children}</div>
    </div>
  </div>
);
const Card: React.FC<{ children: React.ReactNode; bg?: string; color?: string; style?: React.CSSProperties; align?: string }> = ({ children, bg = "#fff", color = INK, style, align = "flex-end" }) => (
  <div style={{ alignSelf: align, maxWidth: "88%", background: bg, color, fontFamily: BODY, fontSize: 38, lineHeight: 1.4, padding: "18px 24px", borderRadius: 26, boxShadow: "0 8px 18px rgba(20,30,80,.08)", ...style }}>{children}</div>
);

/* ═══ scenes ═══ */
const SC: [number, number][] = L25.map((l, i) => [i === 0 ? 0 : w(i), i + 1 < L25.length ? w(i + 1) : END]);
const at = (t: number, i: number) => t >= SC[i][0] && t < SC[i][1];

/* 0: hook — tired student, huge pile, "على الفاضي" */
const Hook: React.FC<{ t: number }> = ({ t }) => (
  <Stage>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 150 }}>
      <div style={{ position: "relative", marginTop: 80, ...float(t, 1, 0.6, 5) }}>
        <div style={{ position: "absolute", right: -230, bottom: -20, display: "flex", flexDirection: "column" }}>
          {[0, 1, 2, 3, 4, 5].map((k) => <div key={k} style={{ width: 300, height: 46, background: "#FCFBF6", border: "2px solid #ddd", borderRadius: 6, marginTop: -16, transform: `rotate(${(rnd(k) - 0.5) * 6}deg)`, boxShadow: "0 6px 10px rgba(0,0,0,.12)" }} />)}
        </div>
        <Fig size={360} mood="tired" color={INK} />
        <Emo e="💧" size={64} style={{ position: "absolute", top: 70, right: 14 }} />
        <Emo e="😩" size={84} style={{ position: "absolute", top: -64, left: -10, ...float(t, 3, 0, 8) }} />
      </div>
      <div dir="rtl" style={{ marginTop: 70, fontFamily: H, fontWeight: 900, fontSize: 112, lineHeight: 1.08, display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 18, WebkitTextStroke: "13px #000", paintOrder: "stroke fill", scale: interpolate(pop(t, 0.05, 11), [0, 1], [1.3, 1]) }}>
        <span style={{ color: "#fff" }}>بتتعب على</span><span style={{ color: RED }}>الفاضي</span>
      </div>
    </AbsoluteFill>
  </Stage>
);

/* 1: hours -> tiny scrap */
const Hours: React.FC<{ t: number }> = ({ t }) => {
  const shrink = interpolate(t, [w(1, 3), w(1, 5)], [1, 0.42], clamp);
  return (
    <Stage>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 60, paddingTop: 150 }}>
        <div dir="rtl" style={{ display: "flex", alignItems: "center", gap: 60 }}>
          <div style={{ textAlign: "center", ...rise(t, SC[1][0]) }}>
            <Emo e="⏳" size={180} style={{ ...float(t, 2, 3, 4) }} />
            <div style={{ fontFamily: H, fontSize: 60, color: INK }}>ساعات</div>
          </div>
          <Emo e="⬅️" size={90} style={{ opacity: t >= w(1, 2) ? 1 : 0 }} />
          <div style={{ transform: `scale(${shrink})`, opacity: t >= w(1, 3) ? 1 : 0, transition: "none" }}>
            <Paper w={300} h={380}><Emo e="🧠" size={110} /><div style={{ fontFamily: H, fontSize: 40, color: RED }}>حتة صغيرة</div></Paper>
          </div>
        </div>
      </AbsoluteFill>
    </Stage>
  );
};

/* 2: not because you're not smart */
const Smart: React.FC<{ t: number }> = ({ t }) => (
  <Stage>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 150 }}>
      <div style={{ position: "relative", width: 640, height: 200, display: "grid", placeItems: "center", marginBottom: 50, ...rise(t, SC[2][0]) }}>
        <div style={{ fontFamily: H, fontSize: 120, color: "#9AA0AE" }}>مش شاطر؟</div>
        <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}><Cross t={t} at={w(2, 2)} s={300} /></div>
      </div>
      <Fig size={300} mood="ok" color={BRAND} />
    </AbsoluteFill>
  </Stage>
);

/* 3 & 4: studying without direction -> details circled, essentials left */
const Blind: React.FC<{ t: number }> = ({ t }) => {
  const line4 = t >= SC[4][0];
  return (
    <Stage>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 150 }}>
        <div style={{ position: "relative", ...rise(t, SC[3][0]) }}>
          <Paper w={620} h={780} tilt={-2}>
            <div dir="rtl" style={{ width: "100%", padding: "0 20px", display: "flex", flexDirection: "column", gap: 30, alignItems: "flex-end" }}>
              <div style={{ fontFamily: H, fontSize: 52, color: INK, position: "relative" }}>العنوان المهم
                {line4 && <div style={{ position: "absolute", right: -30, top: -14 }}><Ring t={t} at={w(4, 5)} w={420} h={110} color={GREEN} /></div>}
              </div>
              {["تفصيلة صغيرة", "هامش جانبي", "مثال مكرر", "تفصيلة تانية"].map((x, k) => (
                <div key={k} style={{ fontFamily: BODY, fontSize: 40, color: "#8A8F9C", position: "relative", marginRight: 20 }}>• {x}
                  {t >= w(4, 2) && k < 3 && <div style={{ position: "absolute", right: -14, top: -10 }}><Ring t={t} at={w(4, 2) + k * 0.12} w={300} h={80} color={RED} /></div>}
                </div>
              ))}
            </div>
          </Paper>
          {!line4 && <Emo e="❓" size={120} style={{ position: "absolute", top: -60, left: -60, ...float(t, 5, 4, 6) }} />}
        </div>
      </AbsoluteFill>
    </Stage>
  );
};

/* 5: exam moment — studied didn't come, what came wasn't studied */
const Exam: React.FC<{ t: number }> = ({ t }) => (
  <Stage>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 40, paddingTop: 160 }}>
      <div dir="rtl" style={{ ...rise(t, SC[5][0]) }}>
        <Paper w={680} h={840}>
          <div style={{ fontFamily: H, fontSize: 46, color: INK, marginBottom: 10 }}>📝 ورقة الامتحان</div>
          <div dir="rtl" style={{ width: "100%", padding: "0 26px", display: "flex", flexDirection: "column", gap: 34, alignItems: "stretch" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 16, justifyContent: "flex-end", opacity: t >= w(5, 3) ? 1 : 0 }}>
              <span style={{ fontFamily: BODY, fontSize: 42, color: "#8A8F9C", textDecoration: "line-through" }}>اللي ذاكرته</span>
              <Emo e="🚫" size={64} /><span style={{ fontFamily: H, fontSize: 44, color: RED }}>مجاش</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 16, justifyContent: "flex-end", opacity: t >= w(5, 6) ? 1 : 0 }}>
              <span style={{ fontFamily: BODY, fontSize: 42, color: INK }}>اللي جه</span>
              <Emo e="❗" size={64} /><span style={{ fontFamily: H, fontSize: 44, color: RED }}>ماذاكرتهوش</span>
            </div>
          </div>
        </Paper>
      </div>
    </AbsoluteFill>
  </Stage>
);

/* 6: turn — توقّع */
const Turn: React.FC<{ t: number }> = ({ t }) => {
  const s = interpolate(pop(t, SC[6][0], 12), [0, 1], [0.4, 1]);
  return (
    <Stage warm>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 36, paddingTop: 150 }}>
        <div style={{ transform: `scale(${s})`, display: "flex", flexDirection: "column", alignItems: "center", gap: 20 }}>
          <Logo size={300} />
          <div style={{ fontFamily: H, fontSize: 140, color: BRAND }}>توقّع</div>
        </div>
      </AbsoluteFill>
    </Stage>
  );
};

/* 7: upload material */
const Upload: React.FC<{ t: number }> = ({ t }) => {
  const scan = interpolate(t, [w(7, 4), SC[7][1]], [0, 1], clamp);
  return (
    <Stage warm>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 120 }}>
        <div style={{ ...rise(t, SC[7][0]) }}>
          <Phone>
            <Card align="center" bg="#EAF0FF" color={BRAND} style={{ fontFamily: H, fontSize: 40, textAlign: "center", maxWidth: "100%" }}>ارفع ملزمتك أو محاضرتك</Card>
            <div style={{ position: "relative", border: `4px dashed ${BRAND}`, borderRadius: 28, padding: "40px 20px", display: "flex", flexDirection: "column", alignItems: "center", gap: 16, background: "#fff", overflow: "hidden" }}>
              <Emo e="📄" size={130} />
              <div style={{ fontFamily: BODY, fontSize: 36, color: INK }}>الفصل الرابع.pdf</div>
              <div style={{ fontFamily: BODY, fontSize: 30, color: "#8A8F9C" }}>ملزمة · ٢٤ صفحة</div>
              {t >= w(7, 4) && <div style={{ position: "absolute", left: 0, right: 0, top: `${scan * 100}%`, height: 8, background: "linear-gradient(90deg,transparent,#2445C8,transparent)", boxShadow: "0 0 26px #2445C8" }} />}
            </div>
            {t >= w(7, 4) && <Card align="center" bg={BRAND} color="#fff" style={{ fontFamily: H, fontSize: 36, textAlign: "center" }}>🔎 بيحلّل…</Card>}
          </Phone>
        </div>
      </AbsoluteFill>
    </Stage>
  );
};

/* 8: top points result */
const Points: React.FC<{ t: number }> = ({ t }) => (
  <Stage warm>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 120 }}>
      <div style={{ ...rise(t, SC[8][0]) }}>
        <Phone>
          <Card align="center" bg="#EAF0FF" color={BRAND} style={{ fontFamily: H, fontSize: 40, textAlign: "center", maxWidth: "100%" }}>⭐ أهم النقاط — ركّز عليها الأول</Card>
          {["١. التعريف والفرق بينه وبين اللي قبله", "٢. الأنواع التلاتة — ومثال على كل نوع", "٣. الخطوات بالترتيب وإمتى تستخدم كل واحدة"].map((x, k) => (
            <div key={k} style={{ display: "flex", gap: 14, alignItems: "flex-start", background: "#fff", borderRight: `8px solid ${GREEN}`, borderRadius: 18, padding: "18px 20px", opacity: t >= w(8, 1) + k * 0.5 ? 1 : 0, transform: `translateX(${t >= w(8, 1) + k * 0.5 ? 0 : 40}px)` }}>
              <div style={{ fontFamily: BODY, fontSize: 36, color: INK, lineHeight: 1.4 }}>{x}</div>
            </div>
          ))}
        </Phone>
      </div>
    </AbsoluteFill>
  </Stage>
);

/* 9: quiz + Egyptian tutor chat */
const Ask: React.FC<{ t: number }> = ({ t }) => (
  <Stage warm>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 120 }}>
      <div style={{ ...rise(t, SC[9][0]) }}>
        <Phone>
          <div style={{ background: "#fff", borderRadius: 22, padding: "20px 22px", ...rise(t, SC[9][0] + 0.1, 40) }}>
            <div style={{ fontFamily: H, fontSize: 36, color: INK, marginBottom: 14 }}>❓ جرّب تجاوب</div>
            {["أ) الاختيار الأول", "ب) الاختيار الصح ✓", "ج) الاختيار التالت"].map((x, k) => (
              <div key={k} style={{ fontFamily: BODY, fontSize: 34, color: k === 1 ? GREEN : INK, background: k === 1 ? "#E9F7EF" : "#F3F5FB", borderRadius: 14, padding: "12px 18px", marginBottom: 10 }}>{x}</div>
            ))}
          </div>
          {t >= w(9, 4) && <Card bg="#DCE4Fb" style={{ fontFamily: BODY, fontSize: 34 }}>مش فاهم النقطة دي 🤔</Card>}
          {t >= w(9, 7) && <Card align="flex-start" bg={BRAND} color="#fff" style={{ fontFamily: BODY, fontSize: 34 }}>تمام، هشرحهالك بالبلدي خطوة خطوة… 👇</Card>}
        </Phone>
      </div>
    </AbsoluteFill>
  </Stage>
);

/* 10 & 11: before / after */
const BeforeAfter: React.FC<{ t: number }> = ({ t }) => {
  const after = t >= SC[11][0];
  return (
    <Stage warm>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 50, paddingTop: 160 }}>
        <div style={{ display: "flex", gap: 40, alignItems: "stretch" }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18, ...rise(t, SC[10][0]) }}>
            <div style={{ fontFamily: H, fontSize: 40, color: "#8A8F9C" }}>من غير توقّع</div>
            <div style={{ width: 360, height: 420, background: "#F0EEE8", borderRadius: 24, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, border: "3px solid #ddd" }}>
              <Emo e="📚" size={150} /><Emo e="🤯" size={90} />
              <div style={{ fontFamily: H, fontSize: 34, color: RED, textAlign: "center", lineHeight: 1.25, padding: "0 10px" }}>تذاكر كتير<br/>وتنسى</div>
            </div>
          </div>
          {after && <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18, ...rise(t, SC[11][0]) }}>
            <div style={{ fontFamily: H, fontSize: 40, color: BRAND }}>مع توقّع</div>
            <div style={{ width: 360, height: 420, background: "#E9F7EF", borderRadius: 24, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, border: `3px solid ${GREEN}` }}>
              <Emo e="🎯" size={150} /><Emo e="🧠" size={90} />
              <div style={{ fontFamily: H, fontSize: 34, color: GREEN, textAlign: "center", lineHeight: 1.25, padding: "0 10px" }}>تذاكر صح<br/>ويفضل معاك</div>
            </div>
          </div>}
        </div>
      </AbsoluteFill>
    </Stage>
  );
};

/* 12: CTA */
const CTA: React.FC<{ t: number }> = ({ t }) => {
  const pulse = 1 + Math.sin(t * 6) * 0.03;
  return (
    <Stage warm>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 46, paddingTop: 150 }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, ...rise(t, SC[12][0]) }}>
          <Logo size={220} />
          <div style={{ fontFamily: H, fontSize: 120, color: BRAND }}>توقّع</div>
        </div>
        <div style={{ transform: `scale(${pulse})`, background: BRAND, color: "#fff", fontFamily: H, fontSize: 64, padding: "28px 64px", borderRadius: 50, boxShadow: "0 20px 36px rgba(36,69,200,.4)", opacity: t >= w(12, 1) ? 1 : 0 }}>ادخل جرّبه دلوقتي ✨</div>
        <div dir="rtl" style={{ fontFamily: H, fontSize: 44, color: INK, textAlign: "center", opacity: t >= w(12, 5) ? 1 : 0 }}>قبل امتحانك الجاي<br/><span style={{ color: BRAND }}>👆 اللينك في البايو</span></div>
      </AbsoluteFill>
    </Stage>
  );
};

/* ═══ captions: 1–2 words, white w/ black stroke, one yellow (longest) ═══ */
const Top: React.FC<{ t: number }> = ({ t }) => {
  if (t < SC[1][0]) return null;
  const line = L25.find((l) => t >= l.from - 0.05 && t <= l.to + 0.2);
  if (!line) return null;
  const ws = line.words;
  const idx = ws.findIndex((x) => t < x[2]);
  const cur = idx === -1 ? ws.length - 1 : idx;
  const start = Math.floor(cur / 2) * 2;
  const chunk = ws.slice(start, start + 2);
  const key = chunk.reduce((b, x, i) => (x[0].length > chunk[b][0].length ? i : b), 0);
  return (
    <AbsoluteFill style={{ alignItems: "center", paddingTop: 150, pointerEvents: "none" }}>
      <div dir="rtl" style={{ fontFamily: H, fontWeight: 900, fontSize: 88, lineHeight: 1.1, display: "flex", gap: 20, WebkitTextStroke: "12px #000", paintOrder: "stroke fill", scale: interpolate(pop(t, chunk[0][1], 14), [0, 1], [1.14, 1]) }}>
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

export const Ep25: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {at(t, 0) && <Hook t={t} />}
      {at(t, 1) && <Hours t={t} />}
      {at(t, 2) && <Smart t={t} />}
      {(at(t, 3) || at(t, 4)) && <Blind t={t} />}
      {at(t, 5) && <Exam t={t} />}
      {at(t, 6) && <Turn t={t} />}
      {at(t, 7) && <Upload t={t} />}
      {at(t, 8) && <Points t={t} />}
      {at(t, 9) && <Ask t={t} />}
      {(at(t, 10) || at(t, 11)) && <BeforeAfter t={t} />}
      {t >= SC[12][0] && <CTA t={t} />}
      <Top t={t} />

      <Audio src={staticFile("ep25-voice.mp3")} />
      <Sequence name="bed" from={0} durationInFrames={sfx(END)}><Audio src={staticFile("sfx/pad.wav")} loop volume={0.06} /></Sequence>

      <S at={0} name="cinematic-slam-big" v={0.5} />
      <S at={0.05} name="impact-heavy-soft" v={0.4} />
      <S at={SC[1][0]} name="swish-medium" v={0.32} />
      <S at={w(1, 3)} name="whoosh-fast-soft" v={0.35} />
      <S at={SC[2][0]} name="swish-soft" v={0.3} />
      <S at={w(2, 2)} name="writing-scribble" v={0.5} />
      <S at={SC[3][0]} name="swish-medium" v={0.32} />
      <S at={w(4, 2)} name="writing-marker-draw" v={0.45} />
      <S at={w(4, 5)} name="writing-marker-draw" v={0.5} />
      <S at={SC[5][0]} name="whoosh-medium-soft" v={0.32} />
      <S at={w(5, 3)} name="notification-error-soft" v={0.4} />
      <S at={w(5, 6)} name="notification-error-soft" v={0.4} />
      <S at={SC[6][0] - 0.05} name="reverse-whoosh-medium-strong" v={0.4} />
      <S at={SC[6][0]} name="notification-success-flourish" v={0.5} />
      <S at={SC[7][0]} name="swish-medium" v={0.3} />
      <S at={w(7, 4)} name="digital-scan-subtle" v={0.4} />
      <S at={SC[8][0]} name="pop-medium-in" v={0.38} />
      <S at={w(8, 1)} name="pop-small-in" v={0.35} />
      <S at={w(8, 1) + 0.5} name="pop-small-in" v={0.35} />
      <S at={w(8, 1) + 1.0} name="pop-small-in" v={0.35} />
      <S at={SC[9][0]} name="swish-soft" v={0.3} />
      <S at={w(9, 7)} name="notification-message-in-soft" v={0.4} />
      <S at={SC[10][0]} name="swish-medium" v={0.3} />
      <S at={SC[11][0]} name="notification-success-warm" v={0.42} />
      <S at={SC[12][0]} name="notification-success-fanfare" v={0.42} />
      <S at={w(12, 1)} name="pop-large-in" v={0.4} />
    </AbsoluteFill>
  );
};
