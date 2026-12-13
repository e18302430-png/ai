import { Audio } from "@remotion/media";
import { loadFont } from "@remotion/fonts";
import React from "react";
import { AbsoluteFill, Img, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { f, wordsOf } from "../timeline";
import { ease, Logo, pop, shake } from "../ui";
import { L14, S14, VOICE14 } from "./timeline";

/*
 * Episode 14 «ممنوع تدخل الامتحان!» — Baccalaureate, 40 s. Bright, loud, hard cuts: every scene is a flat
 * high-contrast colour with one giant keyword that lands on the spoken word (no dark water, no tiny props).
 * Mother loop: the reason you can be banned is hidden (████) from frame 1 and revealed in the last 7 s:
 * 60% of each subject's assessments (minister's decision, 2026/27). Facts only from news of the ministry's
 * decisions; no fee, no month, no grade promise. The last frame cuts back to the first so the Reel loops.
 */

const ARABIC = "U+0600-06FF, U+0750-077F, U+08A0-08FF, U+200C-200E, U+FB50-FDFF, U+FE70-FEFC";
await Promise.all([
  loadFont({ family: "Heavy", url: staticFile("fonts/cairo-latin-900-normal.woff2"), weight: "900" }),
  loadFont({ family: "Heavy", url: staticFile("fonts/cairo-arabic-900-normal.woff2"), weight: "900", unicodeRange: ARABIC }),
]);
const H = "Heavy, sans-serif";

const RED = "#E5262B";
const YEL = "#FFD400";
const INK = "#0E0E12";
const PAPER = "#FFF8E6";
const GREEN = "#1FBF5B";
const BLUE = "#2445C8";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ar = (n: number | string) => String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);

const useAbs = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return frame / fps;
};
const inS = (t: number, k: keyof typeof S14) => t >= S14[k][0] && t < S14[k][1];

/** Every hard cut lands with a punch-in. */
const Punch: React.FC<{ t: number; at: number; children: React.ReactNode; bg: string }> = ({ t, at, children, bg }) => (
  <AbsoluteFill style={{ background: bg, overflow: "hidden" }}>
    <AbsoluteFill style={{ scale: interpolate(t, [at, at + 0.22], [1.14, 1], clamp), translate: shake(t, at, 14, 0.25) }}>{children}</AbsoluteFill>
  </AbsoluteFill>
);

const Txt: React.FC<{ children: React.ReactNode; size?: number; color?: string; style?: React.CSSProperties }> = ({ children, size = 130, color = INK, style }) => (
  <div dir="rtl" lang="ar" style={{ fontFamily: H, fontWeight: 900, fontSize: size, lineHeight: 1.12, color, textAlign: "center", ...style }}>{children}</div>
);

/** Pops in at second `at` (scale from big, tiny shake). */
const Hit: React.FC<{ t: number; at: number; children: React.ReactNode; from?: number; style?: React.CSSProperties }> = ({ t, at, children, from = 1.8, style }) => (
  <div style={{ opacity: t >= at ? 1 : 0, scale: t >= at ? interpolate(pop(t, at, 10), [0, 1], [from, 1]) : 0, translate: shake(t, at + 0.05, 9, 0.25), ...style }}>{children}</div>
);

const Hl: React.FC<{ children: React.ReactNode; bg?: string; color?: string }> = ({ children, bg = YEL, color = INK }) => (
  <span style={{ background: bg, color, padding: "0 22px", borderRadius: 18, boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone" }}>{children}</span>
);

/** The hidden reason (████) — the mother loop, opened in frame 1. */
const Hidden: React.FC<{ t: number; w?: number }> = ({ t, w = 760 }) => (
  <div style={{ width: w, height: 110, borderRadius: 20, background: INK, position: "relative", overflow: "hidden", boxShadow: "0 18px 50px rgba(0,0,0,.35)" }}>
    <div style={{ position: "absolute", inset: 0, background: `repeating-linear-gradient(90deg, #2a2a33 0 ${18 + 6 * Math.sin(t * 9)}px, #15151b 0 40px)`, opacity: 0.85 }} />
    <div dir="rtl" style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", fontFamily: H, fontWeight: 900, fontSize: 56, color: YEL, letterSpacing: 2 }}>🔒 السبب</div>
  </div>
);

const Stamp: React.FC<{ t: number; at: number; text: string; size?: number; rot?: number; color?: string }> = ({ t, at, text, size = 120, rot = -10, color = RED }) => (
  <div dir="rtl" style={{ display: "inline-block", fontFamily: H, fontWeight: 900, fontSize: size, color, border: `${size * 0.09}px solid ${color}`, borderRadius: size * 0.22, padding: `0 ${size * 0.3}px`, rotate: `${rot}deg`, opacity: t >= at ? 1 : 0, scale: t >= at ? interpolate(pop(t, at, 9), [0, 1], [2.6, 1]) : 0, translate: shake(t, at + 0.06, 16, 0.3), background: "rgba(255,255,255,.08)" }}>{text}</div>
);

const NoSign: React.FC<{ size: number; color?: string; stroke?: number }> = ({ size, color = "#fff", stroke = 60 }) => (
  <svg width={size} height={size} viewBox="0 0 400 400">
    <circle cx="200" cy="200" r={200 - stroke / 2} fill="none" stroke={color} strokeWidth={stroke} />
    <line x1="80" y1="80" x2="320" y2="320" stroke={color} strokeWidth={stroke} strokeLinecap="round" />
  </svg>
);

/* ═══ 1. «ممنوع تدخل الامتحان!» ═══ */
const Hook: React.FC<{ t: number }> = ({ t }) => (
  <Punch t={t} at={0} bg={RED}>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: 0.18 }}><NoSign size={1000} /></AbsoluteFill>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 40, paddingBottom: 160 }}>
      <Txt size={250} color="#fff" style={{ textShadow: "0 14px 0 rgba(0,0,0,.25)", scale: interpolate(t, [0, 0.18], [1.5, 1], clamp) }}>ممنوع</Txt>
      <Hit t={t} at={0.45}><Txt size={110} color="#fff">تدخل الامتحان!</Txt></Hit>
      <div style={{ marginTop: 30, opacity: ease(t, 0.75, 0.2) }}><Hidden t={t} /></div>
    </AbsoluteFill>
  </Punch>
);

/* ═══ 2. «أيوه إنت… لو إنت بكالوريا» ═══ */
const You: React.FC<{ t: number }> = ({ t }) => (
  <Punch t={t} at={S14.you[0]} bg={YEL}>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 30, paddingBottom: 220 }}>
      <Txt size={300} style={{ lineHeight: 1 }}>إنت</Txt>
      <div style={{ fontSize: 220, lineHeight: 1, translate: `${Math.sin(t * 14) * 18}px 0`, fontFamily: "Noto Color Emoji" }}>👉</div>
      <Hit t={t} at={2.2}><Txt size={110}><Hl bg={INK} color={YEL}>🎓 بكالوريا</Hl></Txt></Hit>
    </AbsoluteFill>
  </Punch>
);

/* ═══ 3. «ده قرار وزير التعليم» ═══ */
const Decree: React.FC<{ t: number }> = ({ t }) => (
  <Punch t={t} at={S14.decree[0]} bg={PAPER}>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 200 }}>
      <Txt size={92} style={{ marginBottom: 40, opacity: 1 - ease(t, 3.85, 0.15) * 0.6 }}>مش كلامي…</Txt>
      <div style={{ width: 860, padding: "56px 50px", background: "#fff", borderRadius: 30, boxShadow: "0 30px 80px rgba(0,0,0,.18)", border: `6px solid ${INK}`, position: "relative", translate: `0 ${(1 - ease(t, 3.9, 0.3)) * 400}px`, opacity: ease(t, 3.9, 0.2) }}>
        <Txt size={60} color="#666">📜 قرار رسمي</Txt>
        <div style={{ height: 6, background: INK, margin: "26px 0", borderRadius: 3 }} />
        <Txt size={104}>وزير التعليم</Txt>
        <Txt size={46} color="#555" style={{ marginTop: 26 }}>للعام الدراسي {ar("2026/2027")}</Txt>
        <div style={{ position: "absolute", left: -40, bottom: -80 }}><Stamp t={t} at={4.45} text="رسمي" size={80} rot={-14} /></div>
      </div>
      <Txt size={36} color="#777" style={{ marginTop: 90, opacity: ease(t, 4.5, 0.3) }}>المصدر: أخبار اليوم · الوطن</Txt>
    </AbsoluteFill>
  </Punch>
);

/* ═══ 4. the hidden reason — «هقولهالك في الآخر» ═══ */
const Secret: React.FC<{ t: number }> = ({ t }) => (
  <Punch t={t} at={S14.secret[0]} bg={INK}>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 60, paddingBottom: 220 }}>
      <Txt size={110} color="#fff">السبب <Hl>حاجة واحدة</Hl></Txt>
      <div style={{ scale: 1.15 + 0.03 * Math.sin(t * 7) }}><Hidden t={t} w={820} /></div>
      <Hit t={t} at={6.85}><Txt size={76} color={YEL}>🔒 في آخر الفيديو</Txt></Hit>
    </AbsoluteFill>
  </Punch>
);

/* ═══ 5. three things in 10 seconds ═══ */
const Three: React.FC<{ t: number }> = ({ t }) => {
  const left = Math.max(0, 10 - Math.floor((t - 8.16) * 4));
  return (
    <Punch t={t} at={S14.three[0]} bg="#fff">
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 40, paddingBottom: 220 }}>
        <Txt size={420} color={RED} style={{ lineHeight: 1 }}>{ar(3)}</Txt>
        <Txt size={110}>حاجات في</Txt>
        <Hit t={t} at={9.5}><Txt size={130}><Hl>⏱️ {ar(left)} ثواني</Hl></Txt></Hit>
      </AbsoluteFill>
    </Punch>
  );
};

const Num: React.FC<{ n: number }> = ({ n }) => (
  <div style={{ width: 230, height: 230, borderRadius: "50%", background: RED, display: "grid", placeItems: "center", boxShadow: "0 20px 50px rgba(229,38,43,.45)" }}>
    <Txt size={170} color="#fff" style={{ lineHeight: 1 }}>{ar(n)}</Txt>
  </div>
);

/** Top bar during the three facts: which one we're on. */
const Progress: React.FC<{ t: number }> = ({ t }) => {
  if (t < S14.one[0] || t >= S14.tri[1]) return null;
  const cur = t < S14.two[0] ? 1 : t < S14.tri[0] ? 2 : 3;
  return (
    <AbsoluteFill style={{ alignItems: "center", paddingTop: 120 }}>
      <div dir="rtl" style={{ display: "flex", gap: 16 }}>
        {[1, 2, 3].map((i) => <div key={i} style={{ width: 200, height: 22, borderRadius: 11, background: i <= cur ? RED : "rgba(0,0,0,.15)" }} />)}
      </div>
    </AbsoluteFill>
  );
};

/* ═══ 6. one: first cohort — zero past papers ═══ */
const One: React.FC<{ t: number }> = ({ t }) => (
  <Punch t={t} at={S14.one[0]} bg={PAPER}>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 40, paddingBottom: 220 }}>
      <Num n={1} />
      <Txt size={120}>إنت <Hl>أول دفعة</Hl></Txt>
      <Hit t={t} at={12.65}>
        <div style={{ width: 760, padding: "40px 40px", borderRadius: 30, background: "#fff", border: `6px dashed ${INK}`, display: "grid", gap: 10 }}>
          <Txt size={52} color="#555">📂 امتحانات السنين اللي فاتت</Txt>
          <Txt size={170} color={RED} style={{ lineHeight: 1.1 }}>صفر</Txt>
        </div>
      </Hit>
    </AbsoluteFill>
  </Punch>
);

/* ═══ 7. two: four subjects count ═══ */
const Two: React.FC<{ t: number }> = ({ t }) => {
  const tiles: [number, string, string][] = [[16.76, "العربي", "#fff"], [17.05, "التاريخ", "#fff"], [17.3, "اللغة الأجنبية", "#fff"], [17.6, "مادة مسارك", YEL]];
  return (
    <Punch t={t} at={S14.two[0]} bg={BLUE}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 46, paddingBottom: 220 }}>
        <Num n={2} />
        <Txt size={116} color="#fff">المجموع <Hl>{ar(4)} مواد</Hl> بس</Txt>
        <div dir="rtl" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 22, width: 900 }}>
          {tiles.map(([at, name, bg]) => (
            <Hit key={name} t={t} at={at} from={2.2}>
              <div style={{ background: bg, borderRadius: 26, padding: "30px 10px", boxShadow: "0 16px 40px rgba(0,0,0,.25)" }}>
                <Txt size={62}>{name}</Txt>
                <Txt size={40} color="#666">{ar(100)} درجة</Txt>
              </div>
            </Hit>
          ))}
        </div>
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ 8. three: not one chance — the higher grade counts ═══ */
const Tri: React.FC<{ t: number }> = ({ t }) => {
  const best = t >= 22.78;
  return (
    <Punch t={t} at={S14.tri[0]} bg={PAPER}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 40, paddingBottom: 220 }}>
        <Num n={3} />
        <Txt size={108}>مش <Hl>فرصة واحدة</Hl></Txt>
        <div dir="rtl" style={{ display: "flex", gap: 30 }}>
          {[["الفرصة الأولى", "ببلاش ✓", 20.27], ["فرصة تانية", "↻ تدخل تاني", 21.26]].map(([a, b, at], i) => (
            <Hit key={i} t={t} at={at as number}>
              <div style={{ width: 400, padding: "34px 20px", borderRadius: 30, background: "#fff", border: `6px solid ${best ? GREEN : INK}`, boxShadow: "0 18px 40px rgba(0,0,0,.12)" }}>
                <Txt size={54}>{a}</Txt>
                <Txt size={62} color={i === 0 ? GREEN : BLUE}>{b}</Txt>
              </div>
            </Hit>
          ))}
        </div>
        <Hit t={t} at={22.78}><Txt size={78}><Hl bg={GREEN} color="#fff">⬆️ أعلى درجة بتتحسب</Hl></Txt></Hit>
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ 9. share ═══ */
const Share: React.FC<{ t: number }> = ({ t }) => {
  const fly = ease(t, 26.3, 0.5);
  return (
    <Punch t={t} at={S14.share[0]} bg={GREEN}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 50, paddingBottom: 220 }}>
        <Txt size={120} color="#fff">صاحبك بكالوريا؟</Txt>
        <div style={{ width: 300, height: 300, borderRadius: "50%", background: "#fff", display: "grid", placeItems: "center", scale: 1 + 0.06 * Math.sin(t * 9), boxShadow: "0 0 0 24px rgba(255,255,255,.25)" }}>
          <svg width="160" height="160" viewBox="0 0 24 24" style={{ translate: `${fly * 30}px ${-fly * 30}px` }}><path d="M3 11.5 21 3l-8.5 18-2.2-7.3L3 11.5Z" fill={GREEN} /></svg>
        </div>
        <Hit t={t} at={25.9}><Txt size={110}><Hl bg="#fff" color={INK}>ابعتهوله دلوقتي</Hl></Txt></Hit>
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ 10. twist: none of it matters if you're banned ═══ */
const Twist: React.FC<{ t: number }> = ({ t }) => {
  const crash = ease(t, 28.75, 0.5);
  return (
    <Punch t={t} at={S14.twist[0]} bg={INK}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 40, paddingBottom: 220 }}>
        <div dir="rtl" style={{ display: "flex", gap: 20, opacity: 1 - ease(t, 29.7, 0.2) }}>
          {["أول دفعة", "٤ مواد", "فرصتين"].map((x, i) => (
            <div key={x} style={{ padding: "18px 26px", borderRadius: 20, background: "#2a2a33", translate: `0 ${crash * (400 + i * 160)}px`, rotate: `${crash * (i - 1) * 25}deg` }}><Txt size={50} color="#bbb">{x}</Txt></div>
          ))}
        </div>
        <Txt size={110} color="#fff" style={{ opacity: ease(t, 28.75, 0.2) }}>كل ده مش هيفرق…</Txt>
        <Hit t={t} at={29.83}><Stamp t={t} at={29.83} text="لو اتمنعت!" size={140} rot={-8} /></Hit>
      </AbsoluteFill>
      <AbsoluteFill style={{ background: RED, opacity: interpolate(t, [29.83, 29.88, 30.2], [0, 0.55, 0], clamp) }} />
    </Punch>
  );
};

/* ═══ 11. comment: your track ═══ */
const Comment: React.FC<{ t: number }> = ({ t }) => {
  const chips: [number, string][] = [[31.85, "🩺 طب"], [32.1, "⚙️ هندسة"], [32.4, "💼 أعمال"], [32.7, "🎨 آداب"]];
  return (
    <Punch t={t} at={S14.comment[0]} bg={YEL}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 40, paddingBottom: 220 }}>
        <Txt size={110}>💬 اكتب مسارك</Txt>
        <div dir="rtl" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 22, width: 860 }}>
          {chips.map(([at, c]) => <Hit key={c} t={t} at={at} from={2}><div style={{ background: INK, borderRadius: 999, padding: "22px 0" }}><Txt size={72} color={YEL}>{c}</Txt></div></Hit>)}
        </div>
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ 12. upload to توقّع (real app screens) ═══ */
const App: React.FC<{ t: number }> = ({ t }) => {
  const s = S14.app[0];
  const second = t >= 34.9;
  const k = ease(t, second ? 34.9 : s, 0.35);
  return (
    <Punch t={t} at={s} bg="#EEF2FF">
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 130 }}>
        <div dir="rtl" style={{ display: "flex", alignItems: "center", gap: 20 }}><Logo size={110} /><Txt size={96} color={BLUE}>توقّع</Txt></div>
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 140 }}>
        <div style={{ width: 640, height: 1180, borderRadius: 70, background: INK, padding: 18, boxShadow: "0 50px 120px rgba(36,69,200,.35)", translate: `0 ${(1 - k) * 160}px`, scale: interpolate(t, [s, 36.6], [1, 1.07], clamp) }}>
          <Img src={staticFile(second ? "ep14/app-board.png" : "ep14/app-map.png")} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top", borderRadius: 54 }} />
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-end", paddingBottom: 300 }}>
        <Txt size={72} style={{ background: "#fff", padding: "14px 40px", borderRadius: 24, boxShadow: "0 16px 40px rgba(0,0,0,.15)" }}>{second ? "📋 يشرحلك ويعملك خطة" : "🔥 يرتّبلك الأهم"}</Txt>
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ 13. the reveal: 60% of each subject's assessments ═══ */
const Reveal: React.FC<{ t: number }> = ({ t }) => {
  const fill = interpolate(t, [37.45, 39.2], [0, 0.6], { ...clamp, easing: (x) => 1 - (1 - x) ** 3 });
  const banned = t >= 39.89;
  return (
    <Punch t={t} at={S14.reveal[0]} bg={banned ? RED : INK}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 50, paddingBottom: 220 }}>
        <Txt size={96} color={banned ? "#fff" : YEL}>{t < 37.45 ? "الحاجة الواحدة؟" : "🔓 السبب:"}</Txt>
        <div style={{ opacity: ease(t, 37.45, 0.2) }}>
          <div style={{ display: "flex", justifyContent: "center" }}><Txt size={150} color={banned ? RED : INK} style={{ background: banned ? "#fff" : YEL, borderRadius: 26, padding: "0 40px", lineHeight: 1.25 }}>{ar(60)}٪</Txt></div>
          <Txt size={100} color="#fff" style={{ marginTop: 10 }}>من التقييمات</Txt>
          <Txt size={84} color="#fff" style={{ marginTop: 18 }}>في كل مادة</Txt>
        </div>
        <div dir="rtl" style={{ width: 880, height: 90, borderRadius: 45, background: "rgba(255,255,255,.15)", position: "relative", overflow: "visible", opacity: ease(t, 37.5, 0.2) }}>
          <div style={{ position: "absolute", insetBlock: 0, right: 0, width: `${fill * 100}%`, borderRadius: 45, background: banned ? "#fff" : YEL }} />
          <div style={{ position: "absolute", top: -30, bottom: -30, right: "60%", width: 10, background: banned ? INK : RED, borderRadius: 5 }} />
        </div>
        {banned && <Stamp t={t} at={39.89} text="مش هتدخل امتحانها!" size={92} rot={-6} color="#fff" />}
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ 14. CTA: the free calculator ═══ */
const Cta: React.FC<{ t: number }> = ({ t }) => (
  <Punch t={t} at={S14.cta[0]} bg={YEL}>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 40, paddingBottom: 200 }}>
      <Txt size={92}>احسبها لكل مادة</Txt>
      <Txt size={110} color={YEL} style={{ background: INK, borderRadius: 26, padding: "0 46px", lineHeight: 1.25 }}>ببلاش</Txt>
      <Img src={staticFile("ep14/calc.png")} style={{ width: 900, borderRadius: 36, boxShadow: "0 30px 80px rgba(0,0,0,.25)", translate: `0 ${(1 - ease(t, 41.25, 0.35)) * 300}px` }} />
      <Hit t={t} at={42.74}><Txt size={84} color="#fff" style={{ background: INK, padding: "16px 50px", borderRadius: 999 }}>🔗 اللينك في البايو</Txt></Hit>
    </AbsoluteFill>
  </Punch>
);

/** Word-by-word captions in the middle band (above the Reels UI), only where the screen isn't already the words. */
const Caption: React.FC<{ t: number }> = ({ t }) => {
  if (!(["you", "decree", "secret", "three", "one", "share", "twist", "comment"] as const).some((k) => inS(t, k))) return null;
  const line = L14.find((l) => l.caption !== false && t >= l.from - 0.05 && t <= l.to + 0.2);
  if (!line) return null;
  const words = wordsOf(line);
  const idx = words.findIndex((w) => t < w.to);
  const cur = idx === -1 ? words.length - 1 : idx;
  const shown = words.slice(Math.floor(cur / 5) * 5, Math.floor(cur / 5) * 5 + 5);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-end", paddingBottom: 470 }}>
      <div dir="rtl" style={{ maxWidth: 960, textAlign: "center", fontFamily: H, fontWeight: 900, fontSize: 58, lineHeight: 1.4, padding: "12px 30px", borderRadius: 24, background: "rgba(10,10,14,.82)" }}>
        {shown.map((w, i) => <span key={i} style={{ display: "inline-block", marginInline: 8, color: t >= w.from && t < w.to ? YEL : "#fff", opacity: t >= w.from ? 1 : 0.4 }}>{w.text}</span>)}
      </div>
    </AbsoluteFill>
  );
};

const K = (name: string) => staticFile(`sfx/kit/${name}.mp3`);
const sfx = (sec: number) => f(Math.max(0, sec));
const S = ({ at, name, v = 0.5, file }: { at: number; name: string; v?: number; file?: string }) => (
  <Sequence name={`sfx ${name} ${at}`} from={sfx(at)}><Audio src={file ? staticFile(file) : K(name)} volume={v} /></Sequence>
);

export const Ep14: React.FC = () => {
  const t = useAbs();
  const loop = t >= VOICE14 + 0.75;
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {loop ? <Hook t={0.3} /> : (
        <>
          {inS(t, "hook") && <Hook t={t} />}
          {inS(t, "you") && <You t={t} />}
          {inS(t, "decree") && <Decree t={t} />}
          {inS(t, "secret") && <Secret t={t} />}
          {inS(t, "three") && <Three t={t} />}
          {inS(t, "one") && <One t={t} />}
          {inS(t, "two") && <Two t={t} />}
          {inS(t, "tri") && <Tri t={t} />}
          {inS(t, "share") && <Share t={t} />}
          {inS(t, "twist") && <Twist t={t} />}
          {inS(t, "comment") && <Comment t={t} />}
          {inS(t, "app") && <App t={t} />}
          {inS(t, "reveal") && <Reveal t={t} />}
          {inS(t, "cta") && <Cta t={t} />}
          <Progress t={t} />
          <Caption t={t} />
        </>
      )}

      <Audio src={staticFile("ep14-voice.mp3")} />
      <Sequence name="bed pulse" from={0} durationInFrames={sfx(28.7)}><Audio src={staticFile("sfx/heart.wav")} loop volume={0.22} /></Sequence>
      <Sequence name="bed tension" from={sfx(36.6)} durationInFrames={sfx(3.3)}><Audio src={K("riser-4s-strong")} volume={0.35} /></Sequence>

      <S at={0} name="cinematic-slam-massive" v={0.75} />
      <S at={0.45} name="impact-heavy-hard" v={0.5} />
      <S at={1.45} name="whoosh-fast-hard" v={0.4} />
      <S at={2.2} name="pop-large-in" v={0.45} />
      <S at={3.05} name="whoosh-fast-medium" v={0.35} />
      <S at={4.45} name="impact-medium-hard" v={0.55} />
      <S at={5.15} name="digital-denied" v={0.4} />
      <S at={6.85} name="zip-in-medium" v={0.4} />
      <S at={8.1} name="whoosh-fast-hard" v={0.4} />
      <Sequence name="sfx clock" from={sfx(8.3)} durationInFrames={sfx(2.4)}><Audio src={K("time-clock-fast")} volume={0.35} /></Sequence>
      <S at={10.75} name="impact-medium-firm" v={0.45} />
      <S at={12.65} name="notification-failure-thud" v={0.45} />
      <S at={14.68} name="impact-medium-firm" v={0.45} />
      {[16.76, 17.05, 17.3, 17.6].map((x) => <S key={x} at={x} name="pop-medium-in" v={0.4} />)}
      <S at={20.22} name="impact-medium-firm" v={0.45} />
      <S at={20.27} name="pop-large-in" v={0.35} />
      <S at={21.26} name="pop-large-in" v={0.35} />
      <S at={22.78} name="notification-success-sparkle" v={0.45} />
      <S at={25.28} name="whoosh-fast-hard" v={0.4} />
      <S at={25.9} name="notification-message-out-clear" v={0.5} />
      <S at={28.63} name="digital-power-down" v={0.45} />
      <S at={29.83} name="cinematic-slam-big" v={0.7} />
      <S at={31.1} name="whoosh-fast-medium" v={0.35} />
      {[31.85, 32.1, 32.4, 32.7].map((x) => <S key={x} at={x} name="pop-small-in" v={0.4} />)}
      <S at={33.03} name="sting-tech-short" v={0.45} />
      <S at={34.9} name="swish-medium" v={0.4} />
      <S at={36.64} name="reverse-whoosh-medium-strong" v={0.4} />
      <S at={37.45} name="digital-decrypt" v={0.45} />
      <S at={39.89} name="cinematic-slam-massive" v={0.75} />
      <S at={41.15} name="whoosh-fast-hard" v={0.4} />
      <S at={42.74} name="notification-success-ding-ding" v={0.45} />
      <S at={VOICE14 + 0.75} name="cinematic-slam-big" v={0.5} />
    </AbsoluteFill>
  );
};
