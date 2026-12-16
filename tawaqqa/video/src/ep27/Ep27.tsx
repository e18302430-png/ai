import { Audio } from "@remotion/media";
import { loadFont } from "@remotion/fonts";
import React from "react";
import { AbsoluteFill, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { f } from "../timeline";
import { Logo, pop, shake } from "../ui";
import { L27, VOICE27 } from "./timeline";

/*
 * Episode 27 «استنى ✋ مش عارف تذاكر إيه؟» (script: .claude/youtube/scripts/ep27-sales.txt). Ibrahim (16 Dec):
 * clear, not complicated, the goal is SALES, the hook must be clear. Hook = «استنى!» (our best hook) + the plain
 * problem. Flow: problem → توقّع → phone demo (upload → top points → questions with solutions → Egyptian chat) →
 * share → «طب بكام؟ الترم كله ٢٠ جنيه» → 7-day refund → try free without sign-up → comment → CTA.
 * Every claim is in the platform's code (TERM_EGP = 20, TrustCard «ضمان استرجاع 7 أيام · جرّب ببلاش»).
 */

const ARABIC = "U+0600-06FF, U+0750-077F, U+08A0-08FF, U+200C-200E, U+FB50-FDFF, U+FE70-FEFC";
await Promise.all([
  loadFont({ family: "Heavy", url: staticFile("fonts/cairo-latin-900-normal.woff2"), weight: "900" }),
  loadFont({ family: "Heavy", url: staticFile("fonts/cairo-arabic-900-normal.woff2"), weight: "900", unicodeRange: ARABIC }),
]);
const H = "Heavy, sans-serif";
const EMO = "Noto Color Emoji";
const RED = "#E23744";
const GREEN = "#1E9E55";
const INK = "#1B1B22";
const BRAND = "#2445C8";
const YEL = "#FFD43B";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

const p = (i: number) => L27[i];
const w = (i: number, k = 0) => L27[i].words[Math.min(k, L27[i].words.length - 1)][1];
const END = VOICE27 + 1.0;
const float = (t: number, s: number, r = 1, d = 6) => ({ transform: `translate(${Math.sin(t * 1.6 + s) * d}px, ${Math.cos(t * 1.3 + s) * d}px) rotate(${Math.sin(t * 1.1 + s) * r}deg)` });
const rise = (t: number, a: number, from = 80) => ({ opacity: interpolate(t, [a, a + 0.2], [0, 1], clamp), transform: `translateY(${interpolate(pop(t, a, 13), [0, 1], [from, 0])}px)` });
const slam = (t: number, a: number, from = 2.4) => ({ opacity: t >= a ? 1 : 0, scale: interpolate(pop(t, a, 12), [0, 1], [from, 1]) });
const STROKE = { WebkitTextStroke: "12px #000", paintOrder: "stroke fill" } as const;

const Emo: React.FC<{ e: string; size?: number; style?: React.CSSProperties }> = ({ e, size = 180, style }) => <div style={{ fontFamily: EMO, fontSize: size, lineHeight: 1, ...style }}>{e}</div>;

const Stage: React.FC<{ children: React.ReactNode; tone?: "light" | "blue" | "dark" | "green"; t: number; hit?: number }> = ({ children, tone = "light", t, hit }) => {
  const bg = {
    light: "radial-gradient(ellipse at 50% 30%, #F6F4EE 0%, #E6E1D6 60%, #CFC8BA 100%)",
    blue: "radial-gradient(ellipse at 50% 28%, #EEF2FF 0%, #D5E0FB 55%, #B4C6F3 100%)",
    dark: "radial-gradient(ellipse at 50% 40%, #3A1016 0%, #170609 70%, #000 100%)",
    green: "radial-gradient(ellipse at 50% 35%, #F0FFF5 0%, #CDEFD9 60%, #A4DDB9 100%)",
  }[tone];
  return (
    <AbsoluteFill style={{ background: bg, overflow: "hidden", translate: hit !== undefined ? shake(t, hit, 22, 0.4) : undefined }}>
      {tone !== "dark" && <AbsoluteFill style={{ backgroundImage: "repeating-linear-gradient(0deg, transparent 0 78px, rgba(35,64,142,.05) 78px 80px)" }} />}
      {children}
    </AbsoluteFill>
  );
};
const Flash: React.FC<{ t: number; at: number; color?: string }> = ({ t, at, color = "#fff" }) => (
  <AbsoluteFill style={{ background: color, opacity: interpolate(t, [at, at + 0.12], [0.9, 0], clamp) * (t >= at ? 1 : 0), pointerEvents: "none" }} />
);

const Phone: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ width: 660, height: 1140, borderRadius: 72, background: "#0E1016", padding: 20, boxShadow: "0 36px 60px rgba(0,0,0,.4)" }}>
    <div dir="rtl" style={{ width: "100%", height: "100%", borderRadius: 54, background: "#F5F7FF", overflow: "hidden", display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "26px 30px", background: "#fff", borderBottom: "2px solid #E7ECFB" }}>
        <Logo size={64} /><div style={{ fontFamily: H, fontSize: 50, color: BRAND }}>توقّع</div>
      </div>
      <div style={{ flex: 1, padding: 30, display: "flex", flexDirection: "column", gap: 22 }}>{children}</div>
    </div>
  </div>
);
const Card: React.FC<{ children: React.ReactNode; bg?: string; color?: string; style?: React.CSSProperties; align?: string }> = ({ children, bg = "#fff", color = INK, style, align = "flex-end" }) => (
  <div style={{ alignSelf: align, maxWidth: "88%", background: bg, color, fontFamily: H, fontSize: 36, lineHeight: 1.4, padding: "18px 24px", borderRadius: 26, boxShadow: "0 8px 18px rgba(20,30,80,.08)", ...style }}>{children}</div>
);

/* scene boundaries by phrase index */
const SCN: [number, number][] = [[0, 0], [1, 1], [2, 2], [3, 3], [4, 5], [6, 7], [8, 10], [11, 11], [12, 15], [16, 18], [19, 20], [21, 23]];
const SC: [number, number][] = SCN.map(([a, b], i) => [i === 0 ? 0 : p(a).from - 0.08, i + 1 < SCN.length ? p(SCN[i + 1][0]).from - 0.08 : END]);
const at = (t: number, i: number) => t >= SC[i][0] && t < SC[i][1];

/* 0: «استنى! ✋ عندك امتحان…» */
const Hook: React.FC<{ t: number }> = ({ t }) => (
  <Stage tone="dark" t={t} hit={0}>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 30 }}>
      <Emo e="✋" size={420} style={{ ...slam(t, 0, 3.2), filter: "drop-shadow(0 20px 40px rgba(226,55,68,.6))" }} />
      <div style={{ fontFamily: H, fontSize: 230, color: "#fff", lineHeight: 1, ...STROKE, ...slam(t, 0.05, 1.8) }}>استنى!</div>
      <div dir="rtl" style={{ fontFamily: H, fontSize: 96, color: YEL, ...STROKE, ...rise(t, w(0, 1)) }}>عندك امتحان…</div>
    </AbsoluteFill>
    <Flash t={t} at={0} color={RED} />
  </Stage>
);

/* 1: «ومش عارف تذاكر إيه؟» */
const Lost: React.FC<{ t: number }> = ({ t }) => (
  <Stage tone="light" t={t} hit={SC[1][0]}>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 40 }}>
      <div style={{ position: "relative", ...slam(t, SC[1][0], 1.6) }}>
        <Emo e="📚" size={360} />
        {[[-230, -120, 0], [200, -170, 0.15], [-170, 170, 0.3], [230, 120, 0.45]].map(([x, y, d], k) => (
          <Emo key={k} e="❓" size={130} style={{ position: "absolute", left: 120 + x, top: 120 + y, ...rise(t, SC[1][0] + 0.1 + d, 40), ...float(t, k, 8, 8) }} />
        ))}
      </div>
      <div dir="rtl" style={{ fontFamily: H, fontSize: 120, lineHeight: 1.1, textAlign: "center", ...STROKE, ...slam(t, SC[1][0] + 0.05, 1.5) }}>
        <span style={{ color: "#fff" }}>مش عارف</span><br /><span style={{ color: RED }}>تذاكر إيه؟</span>
      </div>
    </AbsoluteFill>
  </Stage>
);

/* 2: three pains */
const Pains: React.FC<{ t: number }> = ({ t }) => {
  const items: [string, string, number][] = [["📚", "الملزمة تقيلة", w(2, 0)], ["⏰", "الوقت قليل", w(2, 2)], ["🤯", "وكله شكله مهم!", w(2, 4)]];
  return (
    <Stage tone="light" t={t}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 46, paddingTop: 160 }}>
        {items.map(([e, x, a], k) => (
          <div key={k} dir="rtl" style={{ display: "flex", alignItems: "center", gap: 26, width: 860, background: "#fff", borderRadius: 40, padding: "28px 40px", boxShadow: "0 18px 30px rgba(0,0,0,.14)", borderRight: `14px solid ${RED}`, ...rise(t, a) }}>
            <Emo e={e} size={130} /><div style={{ fontFamily: H, fontSize: 76, color: INK }}>{x}</div>
          </div>
        ))}
      </AbsoluteFill>
    </Stage>
  );
};

/* 3: «الحل اسمه توقّع» */
const Turn: React.FC<{ t: number }> = ({ t }) => (
  <Stage tone="blue" t={t}>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 20 }}>
      <div style={{ fontFamily: H, fontSize: 80, color: INK, ...rise(t, SC[3][0]) }}>الحل اسمه</div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, ...slam(t, w(3, 2), 0.3) }}>
        <Logo size={300} />
        <div style={{ fontFamily: H, fontSize: 170, color: BRAND }}>توقّع</div>
      </div>
    </AbsoluteFill>
    <Flash t={t} at={w(3, 2)} />
  </Stage>
);

/* 4: upload */
const Upload: React.FC<{ t: number }> = ({ t }) => {
  const scan = interpolate(t, [p(5).from, p(5).to + 0.2], [0, 1], clamp);
  return (
    <Stage tone="blue" t={t}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 140 }}>
        <div style={rise(t, SC[4][0])}>
          <Phone>
            <Card align="center" bg="#EAF0FF" color={BRAND} style={{ textAlign: "center", maxWidth: "100%", fontSize: 40 }}>ارفع ملزمتك أو محاضرتك</Card>
            <div style={{ position: "relative", border: `4px dashed ${BRAND}`, borderRadius: 28, padding: "36px 20px", display: "flex", flexDirection: "column", alignItems: "center", gap: 16, background: "#fff", overflow: "hidden" }}>
              <div style={{ display: "flex", gap: 40 }}>
                <div style={{ textAlign: "center", ...rise(t, p(5).from, 40) }}><Emo e="📸" size={120} /><div style={{ fontFamily: H, fontSize: 36, color: INK }}>صورة</div></div>
                <div style={{ textAlign: "center", ...rise(t, w(5, 2), 40) }}><Emo e="📄" size={120} /><div style={{ fontFamily: H, fontSize: 36, color: INK }}>PDF</div></div>
              </div>
              {t >= p(5).from && <div style={{ position: "absolute", left: 0, right: 0, top: `${scan * 100}%`, height: 8, background: `linear-gradient(90deg,transparent,${BRAND},transparent)`, boxShadow: `0 0 26px ${BRAND}` }} />}
            </div>
            {t >= w(5, 2) && <Card align="center" bg={BRAND} color="#fff" style={{ textAlign: "center" }}>🔎 بيحلّل…</Card>}
          </Phone>
        </div>
      </AbsoluteFill>
    </Stage>
  );
};

/* 5: top points */
const Points: React.FC<{ t: number }> = ({ t }) => (
  <Stage tone="blue" t={t}>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 140 }}>
      <Phone>
        <Card align="center" bg="#EAF0FF" color={BRAND} style={{ textAlign: "center", maxWidth: "100%", fontSize: 40 }}>⭐ أهم النقاط — ابدأ بيها</Card>
        {["١. أهم تعريف في الفصل", "٢. القانون اللي بيتكرر", "٣. الفكرة اللي عليها أسئلة كتير"].map((x, k) => (
          <div key={k} style={{ background: "#fff", borderRight: `8px solid ${GREEN}`, borderRadius: 18, padding: "20px 22px", fontFamily: H, fontSize: 36, color: INK, ...rise(t, p(7).from + k * 0.45, 40) }}>{x}</div>
        ))}
      </Phone>
    </AbsoluteFill>
  </Stage>
);

/* 6: questions + Egyptian chat */
const Ask: React.FC<{ t: number }> = ({ t }) => (
  <Stage tone="blue" t={t}>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 140 }}>
      <Phone>
        <div style={{ background: "#fff", borderRadius: 22, padding: "20px 22px", ...rise(t, SC[6][0], 40) }}>
          <div style={{ fontFamily: H, fontSize: 36, color: INK, marginBottom: 12 }}>❓ سؤال ١</div>
          {["أ) الاختيار الأول", "ب) الاختيار الصح ✓", "ج) الاختيار التالت"].map((x, k) => (
            <div key={k} style={{ fontFamily: H, fontSize: 32, color: k === 1 && t >= w(8, 3) ? GREEN : INK, background: k === 1 && t >= w(8, 3) ? "#E9F7EF" : "#F3F5FB", borderRadius: 14, padding: "10px 18px", marginBottom: 10 }}>{x}</div>
          ))}
          {t >= w(8, 4) && <div style={{ fontFamily: H, fontSize: 30, color: BRAND }}>💡 الشرح: عشان…</div>}
        </div>
        {t >= p(9).from && <Card bg="#DCE4FB" style={rise(t, p(9).from, 30)}>مش فاهم النقطة دي 🤔</Card>}
        {t >= p(10).from + 0.3 && <Card align="flex-start" bg={BRAND} color="#fff" style={rise(t, p(10).from + 0.3, 30)}>ولا يهمك، هشرحهالك بالمصري خطوة خطوة 👇</Card>}
      </Phone>
    </AbsoluteFill>
  </Stage>
);

/* 7: share */
const Share: React.FC<{ t: number }> = ({ t }) => (
  <Stage tone="light" t={t}>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 40 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 40, ...rise(t, SC[7][0]) }}>
        <Emo e="🧑‍🎓" size={220} />
        <Emo e="📲" size={160} style={{ transform: `translateX(${interpolate(t, [SC[7][0] + 0.3, SC[7][0] + 1.2], [0, -60], clamp)}px)` }} />
        <Emo e="🧑‍🎓" size={220} />
      </div>
      <div dir="rtl" style={{ fontFamily: H, fontSize: 104, textAlign: "center", lineHeight: 1.15, ...STROKE, ...slam(t, SC[7][0] + 0.1, 1.4) }}>
        <span style={{ color: "#fff" }}>ابعته لصاحبك</span><br /><span style={{ color: YEL }}>اللي هيمتحن معاك</span>
      </div>
    </AbsoluteFill>
  </Stage>
);

/* 8: price */
const Price: React.FC<{ t: number }> = ({ t }) => {
  const reveal = p(14).from;
  return (
    <Stage tone={t >= reveal ? "green" : "light"} t={t} hit={reveal}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 30 }}>
        {t < p(13).from && <div style={{ fontFamily: H, fontSize: 200, color: "#fff", ...STROKE, ...slam(t, SC[8][0], 1.6) }}>بكام؟ 🤔</div>}
        {t >= p(13).from && <>
          <div style={{ fontFamily: H, fontSize: 96, color: INK, ...rise(t, p(13).from) }}>الترم كله</div>
          {t >= reveal && <div style={{ display: "flex", alignItems: "baseline", gap: 24, ...slam(t, reveal, 2.6) }}>
            <span style={{ fontFamily: H, fontSize: 400, color: GREEN, lineHeight: 1.1, textShadow: "0 10px 0 #fff, 0 22px 30px rgba(0,0,0,.25)" }}>20</span>
            <span style={{ fontFamily: H, fontSize: 120, color: INK }}>جنيه</span>
          </div>}
          {t >= reveal && <div style={{ fontFamily: H, fontSize: 80, color: RED, ...rise(t, reveal + 0.35, 40) }}>بس!</div>}
          {t >= p(15).from && <div dir="rtl" style={{ display: "flex", alignItems: "center", gap: 20, background: "#fff", borderRadius: 30, padding: "20px 36px", boxShadow: "0 14px 26px rgba(0,0,0,.14)", ...rise(t, p(15).from, 40) }}>
            <Emo e="👨‍🏫" size={90} /><div style={{ fontFamily: H, fontSize: 56, color: INK }}>أرخص من حصة درس واحدة</div>
          </div>}
        </>}
      </AbsoluteFill>
      <Flash t={t} at={reveal} />
    </Stage>
  );
};

/* 9: refund + free trial */
const Trust: React.FC<{ t: number }> = ({ t }) => (
  <Stage tone="green" t={t}>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 50, paddingTop: 140 }}>
      <div dir="rtl" style={{ display: "flex", alignItems: "center", gap: 28, width: 880, background: "#fff", borderRadius: 40, padding: "34px 40px", boxShadow: "0 18px 30px rgba(0,0,0,.14)", ...rise(t, SC[9][0]) }}>
        <Emo e="🛡️" size={150} />
        <div><div style={{ fontFamily: H, fontSize: 72, color: GREEN }}>ضمان ٧ أيام</div><div style={{ fontFamily: H, fontSize: 44, color: INK }}>مالقيتش فايدة؟ فلوسك ترجعلك</div></div>
      </div>
      {t >= p(18).from && <div dir="rtl" style={{ display: "flex", alignItems: "center", gap: 28, width: 880, background: "#fff", borderRadius: 40, padding: "34px 40px", boxShadow: "0 18px 30px rgba(0,0,0,.14)", ...rise(t, p(18).from) }}>
        <Emo e="✨" size={150} />
        <div><div style={{ fontFamily: H, fontSize: 72, color: BRAND }}>جرّبه ببلاش</div><div style={{ fontFamily: H, fontSize: 44, color: INK }}>من غير تسجيل</div></div>
      </div>}
    </AbsoluteFill>
  </Stage>
);

/* 10: comment */
const SUBJ = ["عربي", "فيزيا", "كيميا", "أحياء", "رياضة", "تشريح", "محاسبة"];
const Comment: React.FC<{ t: number }> = ({ t }) => {
  const k = Math.floor(Math.max(0, t - p(20).from) * 6) % SUBJ.length;
  return (
    <Stage tone="light" t={t}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 40, paddingTop: 120 }}>
        <Emo e="💬" size={220} style={slam(t, SC[10][0], 1.6)} />
        <div dir="rtl" style={{ fontFamily: H, fontSize: 84, color: INK, textAlign: "center", lineHeight: 1.2, ...rise(t, p(20).from) }}>امتحانك الجاي<br />في أنهي مادة؟</div>
        {t >= p(20).from + 0.3 && <div dir="rtl" style={{ background: "#fff", borderRadius: 30, padding: "20px 40px", fontFamily: H, fontSize: 70, color: BRAND, boxShadow: "0 14px 26px rgba(0,0,0,.14)" }}>✍️ {SUBJ[k]}</div>}
      </AbsoluteFill>
    </Stage>
  );
};

/* 11: CTA */
const CTA: React.FC<{ t: number }> = ({ t }) => {
  const pulse = 1 + Math.sin(t * 6) * 0.035;
  return (
    <Stage tone="blue" t={t}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 44, paddingTop: 130 }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, ...slam(t, SC[11][0], 0.4) }}>
          <Logo size={230} /><div style={{ fontFamily: H, fontSize: 130, color: BRAND }}>توقّع</div>
        </div>
        {t >= p(21).from + 0.4 && <div style={{ scale: pulse, background: BRAND, color: "#fff", fontFamily: H, fontSize: 76, padding: "26px 70px", borderRadius: 50, whiteSpace: "nowrap", boxShadow: "0 20px 36px rgba(36,69,200,.4)", ...rise(t, p(21).from + 0.4, 40) }}>ادخل دلوقتي ✨</div>}
        {t >= p(22).from && <div style={{ fontFamily: H, fontSize: 60, color: BRAND, ...rise(t, p(22).from, 30) }}>👆 اللينك في البايو</div>}
        {t >= p(23).from && <div dir="rtl" style={{ fontFamily: H, fontSize: 56, color: INK, textAlign: "center", ...rise(t, p(23).from, 40) }}>وادخل امتحانك وإنت <span style={{ color: GREEN }}>عارف تذاكر إيه ✅</span></div>}
      </AbsoluteFill>
      <Flash t={t} at={SC[11][0]} />
    </Stage>
  );
};

/* captions: 2 words, white with black stroke, the longest yellow (not during hook/price/share where big text is the caption) */
const QUIET = [0, 1, 7, 8, 10];
const Top: React.FC<{ t: number }> = ({ t }) => {
  const scene = SC.findIndex(([a, b]) => t >= a && t < b);
  if (QUIET.includes(scene)) return null;
  const line = L27.find((l) => t >= l.from - 0.05 && t <= l.to + 0.2);
  if (!line) return null;
  const ws = line.words;
  const idx = ws.findIndex((x) => t < x[2]);
  const cur = idx === -1 ? ws.length - 1 : idx;
  const start = Math.floor(cur / 2) * 2;
  const chunk = ws.slice(start, start + 2);
  const key = chunk.reduce((b, x, i) => (x[0].length > chunk[b][0].length ? i : b), 0);
  return (
    <AbsoluteFill style={{ alignItems: "center", paddingTop: 130, pointerEvents: "none" }}>
      <div dir="rtl" style={{ fontFamily: H, fontSize: 86, lineHeight: 1.1, display: "flex", gap: 20, ...STROKE, scale: interpolate(pop(t, chunk[0][1], 14), [0, 1], [1.14, 1]) }}>
        {chunk.map(([x], i) => <span key={i} style={{ color: i === key ? YEL : "#fff" }}>{x.replace(/[.،…:«»]/g, "")}</span>)}
      </div>
    </AbsoluteFill>
  );
};

const K = (name: string) => staticFile(`sfx/kit/${name}.mp3`);
const S = ({ at: a, name, v = 0.45 }: { at: number; name: string; v?: number }) => (
  <Sequence name={`sfx ${name} ${a.toFixed(2)}`} from={f(Math.max(0, a))}><Audio src={K(name)} volume={v} /></Sequence>
);

export const Ep27: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {at(t, 0) && <Hook t={t} />}
      {at(t, 1) && <Lost t={t} />}
      {at(t, 2) && <Pains t={t} />}
      {at(t, 3) && <Turn t={t} />}
      {at(t, 4) && <Upload t={t} />}
      {at(t, 5) && <Points t={t} />}
      {at(t, 6) && <Ask t={t} />}
      {at(t, 7) && <Share t={t} />}
      {at(t, 8) && <Price t={t} />}
      {at(t, 9) && <Trust t={t} />}
      {at(t, 10) && <Comment t={t} />}
      {t >= SC[11][0] && <CTA t={t} />}
      <Top t={t} />

      <Audio src={staticFile("ep27-voice.mp3")} />
      <Sequence name="bed" from={0} durationInFrames={f(END)}><Audio src={staticFile("sfx/pad.wav")} loop volume={0.05} /></Sequence>

      <S at={0} name="cinematic-slam-massive" v={0.55} />
      <S at={0.02} name="boom-hit-strong" v={0.4} />
      <S at={w(0, 1)} name="whoosh-fast-medium" v={0.3} />
      <S at={SC[1][0]} name="impact-heavy-firm" v={0.45} />
      <S at={w(2, 0)} name="pop-medium-in" v={0.35} />
      <S at={w(2, 2)} name="time-clock-fast" v={0.3} />
      <S at={w(2, 4)} name="notification-error-soft" v={0.35} />
      <S at={SC[3][0]} name="reverse-whoosh-medium-strong" v={0.4} />
      <S at={w(3, 2)} name="notification-success-flourish" v={0.5} />
      <S at={SC[4][0]} name="swish-medium" v={0.3} />
      <S at={p(5).from} name="digital-scan-subtle" v={0.4} />
      <S at={SC[5][0]} name="swish-soft" v={0.3} />
      <S at={p(7).from} name="pop-small-in" v={0.35} />
      <S at={p(7).from + 0.45} name="pop-small-in" v={0.35} />
      <S at={p(7).from + 0.9} name="pop-small-in" v={0.35} />
      <S at={w(8, 3)} name="notification-success-pluck" v={0.4} />
      <S at={p(9).from} name="notification-message-out-soft" v={0.4} />
      <S at={p(10).from + 0.3} name="notification-message-in-soft" v={0.4} />
      <S at={SC[7][0]} name="whoosh-medium-medium" v={0.35} />
      <S at={SC[8][0]} name="riser-1s-strong" v={0.35} />
      <S at={p(14).from} name="money-register" v={0.5} />
      <S at={p(14).from} name="boom-hit-medium" v={0.35} />
      <S at={p(15).from} name="pop-medium-in" v={0.35} />
      <S at={SC[9][0]} name="sting-warm-short" v={0.4} />
      <S at={p(18).from} name="shimmer-short-sparkle" v={0.4} />
      <S at={SC[10][0]} name="notification-message-in-clear" v={0.4} />
      <S at={SC[11][0]} name="notification-success-fanfare" v={0.45} />
      <S at={p(22).from} name="pop-large-in" v={0.4} />
    </AbsoluteFill>
  );
};
