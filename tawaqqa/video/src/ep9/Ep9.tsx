import { Audio } from "@remotion/media";
import React from "react";
import { AbsoluteFill, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Captions } from "../Captions";
import { f } from "../timeline";
import { ar, Background, BODY, C, Card, Center, DISPLAY, ease, Grain, Icon, Logo, Marker, pop, Rtl, SceneFade, shake, useT } from "../ui";
import { L9, remainingAt, S9, VOICE9 } from "./timeline";

/*
 * Episode 9 «أول سؤال… مش هتعرف تحلّه» — a shock hook aimed at the viewer (his own exam, question 1
 * hidden ████, heartbeat), then the champion's countdown. Mother loop: «حاجة واحدة… هقولهالك في الآخر»
 * — the hidden question 1 opens in the last seconds as a question that repeated in three past papers.
 * Every other door closes one by one (the book's maths, the teacher at 3 AM, friends asleep, comparing
 * five years tonight), and one stays open: «الساعة تلاتة الفجر؟ توقّع صاحي». No grade promise, no leak:
 * the past papers are the student's own uploads. The last frame matches the first so the Reel loops.
 */

const useAbs = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return frame / fps;
};
const PAPER = "#F3EFE4";
const INK = "#1A1D27";

/* ═════════════ shared: the exam paper with question 1 hidden ═════════════ */
const ExamPaper: React.FC<{ t: number; reveal?: number; scale?: number }> = ({ t, reveal = 0, scale = 1 }) => (
  <div style={{ width: 760 * scale, height: 1000 * scale, background: PAPER, borderRadius: 22 * scale, padding: `${56 * scale}px ${54 * scale}px`, boxSizing: "border-box", boxShadow: "0 40px 90px rgba(0,0,0,.6)", rotate: "-2deg", fontFamily: BODY }}>
    <Rtl style={{ display: "flex", justifyContent: "space-between", color: INK, fontSize: 34 * scale, fontWeight: 700 }}>
      <span>امتحان آخر العام</span><span style={{ color: "#8A8578" }}>الزمن: ٣ ساعات</span>
    </Rtl>
    <div style={{ height: 3, background: "#CFC8B6", margin: `${26 * scale}px 0` }} />
    <Rtl style={{ color: INK, fontSize: 46 * scale, fontWeight: 700, marginBottom: 18 * scale }}>السؤال الأول:</Rtl>
    <div style={{ position: "relative", minHeight: 170 * scale }}>
      <Rtl style={{ color: INK, fontSize: 40 * scale, lineHeight: 1.6, opacity: reveal }}>
        <Marker p={reveal}><span style={{ fontWeight: 700 }}>اشرح الفكرة دي مع مثال</span></Marker>
        <div style={{ marginTop: 12 * scale, fontSize: 32 * scale, color: "#2C7A63", fontWeight: 700 }}>✓ جه في ٢٠٢٢ و٢٠٢٣ و٢٠٢٤</div>
      </Rtl>
      <div style={{ position: "absolute", inset: 0, display: "grid", gap: 14 * scale, opacity: 1 - reveal }}>
        {[96, 84, 60].map((w, i) => <div key={i} style={{ height: 40 * scale, width: `${w}%`, marginInlineStart: "auto", background: INK, borderRadius: 6, opacity: 0.92 + 0.08 * Math.sin(t * 9 + i) }} />)}
      </div>
    </div>
    {[2, 3, 4].map((n) => (
      <div key={n} style={{ marginTop: 40 * scale }}>
        <Rtl style={{ color: "#8A8578", fontSize: 34 * scale, fontWeight: 700 }}>السؤال {ar(n)}:</Rtl>
        {[88, 70].map((w, i) => <div key={i} style={{ height: 16 * scale, width: `${w}%`, marginInlineStart: "auto", marginTop: 16 * scale, background: "#D6D0C0", borderRadius: 8 }} />)}
      </div>
    ))}
  </div>
);

/* ═════════════ HUD: the countdown to 9 AM (appears at «بص الساعة») ═════════════ */
const Digits: React.FC<{ s: number; size: number; color: string }> = ({ s, size, color }) => {
  const v = Math.max(0, Math.floor(s));
  const txt = `${String(Math.floor(v / 3600)).padStart(2, "0")}:${String(Math.floor((v % 3600) / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`;
  return (
    <div dir="ltr" style={{ display: "flex", fontFamily: DISPLAY, fontWeight: 700, fontSize: size, color, lineHeight: 1 }}>
      {[...txt].map((ch, i) => <span key={i} style={{ display: "inline-block", width: ch === ":" ? size * 0.32 : size * 0.6, textAlign: "center" }}>{ch}</span>)}
    </div>
  );
};
const Hud: React.FC = () => {
  const t = useAbs();
  if (t < 21.4 || t > 101.1) return null;
  const toTop = ease(t, 23.2, 0.5);
  const y = interpolate(toTop, [0, 1], [-260, -760]);
  const size = interpolate(toTop, [0, 1], [200, 96]);
  const red = t >= 37.1 && t < 39.8 ? 0.5 + 0.5 * Math.sin(t * 12) : 0;
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: ease(t, 21.45, 0.15) * (1 - ease(t, 100.8, 0.3)) }}>
      <div style={{ translate: `0px ${y}px`, display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
        <Rtl style={{ fontSize: 34, color: C.muted, fontWeight: 700 }}>⏰ الامتحان الساعة ٩ الصبح</Rtl>
        <div style={{ scale: pop(t, 21.47, 9) * (1 + red * 0.05), translate: shake(t, 23.13, 14), textShadow: `0 0 ${40 + red * 60}px ${red ? C.bad : C.brandLight}66` }}>
          <Digits s={remainingAt(t)} size={size} color={red ? C.bad : C.ink} />
        </div>
      </div>
    </AbsoluteFill>
  );
};

/* ═════════════ 1. HOOK: your exam, question 1, hidden ═════════════ */
const Dark: React.FC<{ t: number; color?: string }> = ({ t, color = C.bad }) => {
  const beat = Math.max(0, Math.sin(t * 7.2)) ** 6;
  return (
    <>
      <AbsoluteFill style={{ background: "#05060A" }} />
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 46%, ${color}${Math.round(26 + beat * 60).toString(16).padStart(2, "0")}, transparent 62%)` }} />
    </>
  );
};
const Hook: React.FC = () => {
  const [s, e] = S9.hook;
  const t = useT(s);
  const zoom = interpolate(t, [0, 3.8], [1.0, 1.12]);
  return (
    <SceneFade t={t} from={s} to={e} inD={0.01}>
      <Dark t={t} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 640, scale: zoom }}>
        <ExamPaper t={t} scale={0.95} />
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 210 }}>
        <Rtl style={{ fontSize: 92, fontWeight: 700, textAlign: "center", lineHeight: 1.25, textShadow: "0 8px 40px #000" }}>
          <div>أول سؤال في امتحانك…</div>
          <div style={{ color: C.bad, scale: pop(t, 2.57, 8), opacity: t > 2.57 ? 1 : 0, translate: shake(t, 2.6, 18) }}>مش هتعرف تحلّه.</div>
        </Rtl>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 2. RESCUE: not because you didn't study — you studied the wrong thing ═════════════ */
const Wrong: React.FC = () => {
  const [s, e] = S9.wrong;
  const t = useT(s);
  const x = 6.5;
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background tint="#7A2230" intensity={0.8} />
      <Center style={{ paddingTop: 120 }}>
        <Rtl style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 40, textAlign: "center" }}>
          <div style={{ fontSize: 66, fontWeight: 700, color: C.muted, opacity: ease(t, 3.9, 0.3) }}>مش علشان مذاكرتش…</div>
          <div style={{ position: "relative", scale: pop(t, 4.2, 10) }}>
            <Icon name="book" size={360} color={C.brandLight} />
            <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", scale: interpolate(pop(t, x + 0.6, 8), [0, 1], [2.2, 1]), opacity: t > x + 0.6 ? 1 : 0 }}><Icon name="x" size={380} color={C.bad} /></div>
          </div>
          <div style={{ fontSize: 80, fontWeight: 700, opacity: ease(t, x, 0.3) }}>ذاكرت <span style={{ color: C.bad }}>الحاجة الغلط</span></div>
        </Rtl>
      </Center>
    </SceneFade>
  );
};

/* ═════════════ 3. MOTHER LOOP: one thing, tonight — locked till the end ═════════════ */
const Loop: React.FC = () => {
  const [s, e] = S9.loop;
  const t = useT(s);
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background tint="#5B4A00" intensity={0.85} />
      <Center style={{ paddingTop: 80 }}>
        <Rtl style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 44, textAlign: "center" }}>
          <div style={{ fontSize: 84, fontWeight: 700, opacity: ease(t, 9.9, 0.3) }}>حاجة واحدة… <span style={{ color: C.hl }}>الليلة</span></div>
          <div style={{ position: "relative", width: 760, height: 330, borderRadius: 44, background: C.card2, border: `4px solid ${C.hl}`, display: "grid", placeItems: "center", scale: pop(t, 10.3, 10), boxShadow: `0 0 ${60 + Math.sin(t * 5) * 22}px ${C.hl}66`, translate: shake(t, 11.6, 8) }}>
            <Icon name="lock" size={150} color={C.hl} />
            <div style={{ position: "absolute", bottom: 26, fontSize: 46, fontWeight: 700, color: C.hl, letterSpacing: 6 }}>█████████</div>
          </div>
          <Card style={{ padding: "22px 36px", fontSize: 50, fontWeight: 700, opacity: ease(t, 13.2, 0.4), border: `3px solid ${C.ok}` }}>
            أول سؤال = <span style={{ color: C.ok }}>حاجة شفتها قبل كده</span> 👀
          </Card>
          <div style={{ fontSize: 50, color: C.muted, opacity: ease(t, 19.6, 0.3) }}>🔒 هقولهالك في الآخر</div>
        </Rtl>
      </Center>
    </SceneFade>
  );
};

/* ═════════════ 4. THE CLOCK + page 1 of 400 ═════════════ */
const Clock: React.FC = () => {
  const [s, e] = S9.clock;
  const t = useT(s);
  return (
    <SceneFade t={t} from={s} to={e}>
      <Dark t={t} color={C.brand} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 720, opacity: ease(t, 24.9, 0.3) }}>
        <div style={{ position: "relative", width: 680, height: 820, scale: pop(t, 25.0, 11) }}>
          {[3, 2, 1, 0].map((k) => (
            <div key={k} style={{ position: "absolute", inset: 0, translate: `${k * 14}px ${k * -14}px`, background: k ? "#D9D2C0" : PAPER, borderRadius: 18, boxShadow: "0 20px 50px rgba(0,0,0,.5)" }} />
          ))}
          <div style={{ position: "absolute", inset: 0, padding: 56, boxSizing: "border-box" }}>
            {[90, 96, 80, 92, 70, 88, 94, 60].map((w, i) => <div key={i} style={{ height: 16, width: `${w}%`, marginInlineStart: "auto", marginBottom: 44, background: "#CFC8B6", borderRadius: 8 }} />)}
            <div dir="rtl" style={{ position: "absolute", bottom: 36, left: 0, right: 0, textAlign: "center", fontSize: 44, fontWeight: 700, color: INK, fontFamily: DISPLAY }}>صفحة ١ من ٤٠٠</div>
          </div>
        </div>
        <Rtl style={{ marginTop: 40, fontSize: 96, fontWeight: 700, color: C.hl, scale: pop(t, 28.37, 8), opacity: t > 28.37 ? 1 : 0 }}>صح؟ 🤨</Rtl>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 5. THE MATHS: 400 × 2 min = 800 min → 10:20 > 9:00 ═════════════ */
const Maths: React.FC = () => {
  const [s, e] = S9.math;
  const t = useT(s);
  const finish = 33.5;
  const exam = 37.12;
  const minutes = Math.round(interpolate(t, [31.2, 33.2], [0, 800], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  const row = (label: string, value: string, at: number, color = C.ink) => (
    <div dir="rtl" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 60, fontWeight: 700, padding: "20px 0", borderTop: `2px solid ${C.line}`, opacity: ease(t, at, 0.3), translate: `${(1 - ease(t, at, 0.3)) * -60}px 0px` }}>
      <span style={{ color: C.muted, fontSize: 50 }}>{label}</span>
      <span style={{ fontFamily: DISPLAY, color }}>{value}</span>
    </div>
  );
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background tint="#1B2A6B" intensity={0.9} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 520 }}>
        <Card style={{ width: 900, padding: "20px 48px 30px", boxSizing: "border-box", translate: shake(t, exam + 0.1, 16) }}>
          {row("الصفحات", "٤٠٠", 29.1)}
          {row("كل صفحة", "دقيقتين", 31.1)}
          {row("يعني", `${ar(minutes)} دقيقة`, 31.6, C.brandLight)}
          {row("هتخلص الساعة", "١٠:٢٠", finish, C.bad)}
        </Card>
        <div dir="rtl" style={{ marginTop: 50, display: "flex", alignItems: "center", gap: 40, opacity: t > exam ? 1 : 0, scale: pop(t, exam, 8) }}>
          <div style={{ textAlign: "center" }}>
            <Rtl style={{ fontSize: 44, color: C.muted, fontWeight: 700 }}>الامتحان</Rtl>
            <div style={{ fontSize: 150, fontWeight: 700, fontFamily: DISPLAY, color: C.hl, lineHeight: 1 }}>٩:٠٠</div>
          </div>
          <div style={{ fontSize: 120 }}>🚨</div>
        </div>
        <Rtl style={{ marginTop: 20, fontSize: 62, fontWeight: 700, color: C.bad, opacity: ease(t, 38.4, 0.3) }}>مش هتلحق.</Rtl>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 6. EARLY SHARE ═════════════ */
const Share: React.FC = () => {
  const [s, e] = S9.share;
  const t = useT(s);
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background intensity={0.9} />
      <Center style={{ paddingTop: 200 }}>
        <Rtl style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 40, textAlign: "center" }}>
          <div style={{ width: 800, padding: "34px 40px", borderRadius: 40, background: C.card2, border: `4px solid ${C.brandLight}`, display: "flex", alignItems: "center", gap: 26, scale: pop(t, 39.9, 10), boxSizing: "border-box" }}>
            <div style={{ width: 130, height: 130, borderRadius: 65, background: C.brand, display: "grid", placeItems: "center", fontSize: 70, flex: "none" }}>🧑‍🎓</div>
            <div style={{ textAlign: "start" }}>
              <div style={{ fontSize: 50, fontWeight: 700 }}>صاحبك</div>
              <div style={{ fontSize: 40, color: C.bad, fontWeight: 700 }}>فاتح الكتاب من ص ١ 📖</div>
            </div>
            <div style={{ marginInlineStart: "auto", width: 110, height: 110, borderRadius: 55, background: C.hl, display: "grid", placeItems: "center", scale: 1 + Math.max(0, Math.sin((t - 41) * 7)) * 0.1 }}>
              <Icon name="send" size={60} color={C.bg} />
            </div>
          </div>
          <div style={{ fontSize: 58, fontWeight: 700, opacity: ease(t, 44.36, 0.3) }}>قبل ما يضيّع ليلته 🌙</div>
        </Rtl>
      </Center>
    </SceneFade>
  );
};

/* ═════════════ 7. THE DOORS CLOSE: the teacher at 3 AM, the friends' group ═════════════ */
const Phone: React.FC<{ children: React.ReactNode; title: string; sub?: string }> = ({ children, title, sub }) => (
  <div style={{ width: 640, height: 900, borderRadius: 70, background: "#0D0F17", border: "10px solid #2A2E3D", padding: 34, boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 22 }}>
    <Rtl style={{ display: "flex", alignItems: "center", gap: 16, paddingBottom: 18, borderBottom: `2px solid ${C.line}` }}>
      <div style={{ width: 74, height: 74, borderRadius: 37, background: C.card2, display: "grid", placeItems: "center", fontSize: 40 }}>{title.startsWith("مستر") ? "👨‍🏫" : "👥"}</div>
      <div><div style={{ fontSize: 38, fontWeight: 700 }}>{title}</div>{sub && <div style={{ fontSize: 28, color: C.muted }}>{sub}</div>}</div>
    </Rtl>
    {children}
  </div>
);
const Bubble: React.FC<{ me?: boolean; o: number; children: React.ReactNode }> = ({ me, o, children }) => (
  <Rtl style={{ alignSelf: me ? "flex-start" : "flex-end", maxWidth: "82%", background: me ? C.brand : C.card2, padding: "16px 24px", borderRadius: 26, fontSize: 36, opacity: o, translate: `0px ${(1 - o) * 20}px` }}>{children}</Rtl>
);
const Doors: React.FC = () => {
  const [s, e] = S9.doors;
  const t = useT(s);
  const friends = 54.46;
  const slam = (at: number) => (
    <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", pointerEvents: "none" }}>
      <Rtl style={{ background: C.bad, color: "#fff", fontSize: 70, fontWeight: 700, padding: "14px 46px", borderRadius: 18, rotate: "-8deg", scale: interpolate(pop(t, at, 9), [0, 1], [2, 1]), opacity: t > at ? 1 : 0 }}>مقفول 🔒</Rtl>
    </div>
  );
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background tint="#2A2E3D" intensity={0.9} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 600, opacity: 1 - ease(t, friends, 0.25) }}>
        <div style={{ position: "relative", scale: pop(t, 47.2, 11) }}>
          <Phone title="مستر الكيمياء" sub="آخر ظهور: ٩:١٤ م">
            <Bubble me o={ease(t, 49.4, 0.3)}>يا مستر معلش… مش فاهم السؤال ده 😩</Bubble>
            <Bubble me o={ease(t, 50.6, 0.3)}>حضرتك صاحي؟</Bubble>
            <Rtl style={{ alignSelf: "flex-start", fontSize: 30, color: C.muted, opacity: ease(t, 51.2, 0.3) }}>✓ اتبعت · ٣:٠٠ الفجر</Rtl>
          </Phone>
          {slam(53.2)}
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 600, opacity: ease(t, friends, 0.25) }}>
        <div style={{ position: "relative", scale: pop(t, friends, 11) }}>
          <Phone title="دفعة ٢٠٢٧ 📚" sub="٤٧ عضو">
            <Bubble me o={ease(t, 54.6, 0.3)}>حد فاهم الفصل التالت؟؟</Bubble>
            <Bubble o={ease(t, 55.5, 0.3)}>💤</Bubble>
            <Bubble o={ease(t, 56.5, 0.3)}>ولا أنا والله 😭</Bubble>
            <Bubble o={ease(t, 57.0, 0.3)}>حد يبعت ملخص؟</Bubble>
          </Phone>
          {slam(57.5)}
        </div>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 8. SAME ATTENTION for everything — but the exam isn't ═════════════ */
const Same: React.FC = () => {
  const [s, e] = S9.same;
  const t = useT(s);
  const split = 63.2;
  const k = ease(t, split + 1.2, 0.8);
  const hot = new Set([3, 9, 14]);
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background tint="#7A2230" intensity={0.75} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 520 }}>
        <Rtl style={{ fontSize: 66, fontWeight: 700, color: C.bad, opacity: ease(t, 58.3, 0.3) }}>والأخطر… ⚠️</Rtl>
        <div dir="rtl" style={{ marginTop: 44, display: "grid", gridTemplateColumns: "repeat(5, 150px)", gap: 18 }}>
          {Array.from({ length: 20 }).map((_, i) => {
            const h = hot.has(i);
            const a = ease(t, 59.6 + i * 0.05, 0.25);
            return (
              <div key={i} style={{ height: 120, borderRadius: 16, display: "grid", placeItems: "center", fontSize: 30, fontWeight: 700, fontFamily: DISPLAY, opacity: a * (h ? 1 : 1 - k * 0.75), background: h && k > 0.2 ? C.hl : C.card2, color: h && k > 0.2 ? C.bg : C.muted, border: `2px solid ${h && k > 0.2 ? C.hl : C.line}`, scale: h ? 1 + k * 0.12 : 1, boxShadow: h && k > 0.2 ? `0 0 40px ${C.hl}77` : "none" }}>
                {h && k > 0.2 ? "🔥" : `فصل ${ar(i + 1)}`}
              </div>
            );
          })}
        </div>
        <Rtl style={{ marginTop: 44, fontSize: 52, fontWeight: 700, opacity: ease(t, split, 0.3), textAlign: "center" }}>
          الامتحان مش بيسأل في كل حاجة <span style={{ color: C.hl }}>بنفس الاهتمام</span>
        </Rtl>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 9. THE TWIST: the doctor doesn't write it from zero — questions come back ═════════════ */
const Twist: React.FC = () => {
  const [s, e] = S9.twist;
  const t = useT(s);
  const papers = 70.25;
  const back = 76.65;
  const years = ["٢٠٢٢", "٢٠٢٣", "٢٠٢٤"];
  return (
    <SceneFade t={t} from={s} to={e}>
      <Dark t={t} color={C.hl} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: 1 - ease(t, papers, 0.25) }}>
        <Rtl style={{ fontSize: 150, fontWeight: 700, scale: pop(t, 68.7, 7), translate: shake(t, 68.75, 22), textShadow: `0 0 80px ${C.hl}66` }}>وهنا الصدمة 😳</Rtl>
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 470, opacity: ease(t, papers, 0.3) }}>
        <Rtl style={{ fontSize: 56, fontWeight: 700, textAlign: "center", marginBottom: 40 }}>الدكتور مش بيألّف من <span style={{ color: C.hl }}>الصفر</span></Rtl>
        <div dir="rtl" style={{ display: "flex", gap: 28 }}>
          {years.map((y, i) => {
            const p = pop(t, papers + 0.6 + i * 0.25, 13);
            return (
              <div key={y} style={{ width: 290, height: 470, background: PAPER, borderRadius: 22, padding: 26, boxSizing: "border-box", boxShadow: "0 30px 70px rgba(0,0,0,.5)", translate: `0px ${(1 - p) * 900}px`, rotate: `${(i - 1) * 3}deg` }}>
                <Rtl style={{ color: INK, fontSize: 32, fontWeight: 700, marginBottom: 24 }}>امتحان {y}</Rtl>
                {[0, 1, 2, 3, 4].map((r) => {
                  const hl = r === (i === 1 ? 2 : i === 2 ? 0 : 1) ? ease(t, back + i * 0.3, 0.4) : 0;
                  return (
                    <div key={r} style={{ position: "relative", height: 18, borderRadius: 9, marginBottom: 44, background: "#D6D0C0", width: `${90 - ((r + i) % 3) * 15}%` }}>
                      <div style={{ position: "absolute", inset: -10, borderRadius: 14, background: C.hl, opacity: hl, width: `${hl * 108}%` }} />
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
        <div dir="rtl" style={{ marginTop: 50, display: "flex", gap: 18 }}>
          {[{ x: "بترجع 🔁", at: back }, { x: "بنفس الفكرة", at: 77.71 }, { x: "وأحيانًا بنفس الكلام", at: 78.94 }].map((c) => (
            <Rtl key={c.x} style={{ fontSize: 40, fontWeight: 700, color: C.bg, background: C.hl, padding: "12px 28px", borderRadius: 999, scale: pop(t, c.at, 10), opacity: t > c.at ? 1 : 0 }}>{c.x}</Rtl>
          ))}
        </div>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 10. THE ANSWER WAS THERE — but who compares five years tonight? ═════════════ */
const Answer: React.FC = () => {
  const [s, e] = S9.answer;
  const t = useT(s);
  const who = 84.28;
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background tint="#2A2E3D" intensity={0.9} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 560 }}>
        <div style={{ position: "relative", width: 800, height: 760 }}>
          {Array.from({ length: 14 }).map((_, i) => {
            const fall = ease(t, who + i * 0.08, 0.5);
            return (
              <div key={i} style={{ position: "absolute", left: 160 + ((i * 53) % 260), top: 480 - i * 26 * fall - (1 - fall) * 900, width: 420, height: 300, background: i % 2 ? PAPER : "#E8E1CF", borderRadius: 12, rotate: `${((i * 37) % 30) - 15}deg`, boxShadow: "0 10px 30px rgba(0,0,0,.45)", display: "grid", placeItems: "center", color: "#8A8578", fontSize: 36, fontWeight: 700, fontFamily: DISPLAY }}>
                {`امتحان ${ar(2020 + (i % 5))}`}
              </div>
            );
          })}
          <Rtl style={{ position: "absolute", top: 120, left: 0, right: 0, textAlign: "center", fontSize: 60, fontWeight: 700, opacity: ease(t, 80.7, 0.3) * (1 - ease(t, who, 0.25)) }}>
            الإجابة كانت <span style={{ color: C.hl }}>قدامك</span> طول الوقت 👀
          </Rtl>
        </div>
        <Rtl style={{ fontSize: 70, fontWeight: 700, color: C.bad, scale: pop(t, 87.1, 9), opacity: t > 87.1 ? 1 : 0, translate: shake(t, 87.2, 10) }}>الليلة؟ 😵</Rtl>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 11. TAWAQQA: upload → what repeated, ranked → explains & asks ═════════════ */
const App: React.FC = () => {
  const [s, e] = S9.app;
  const t = useT(s);
  const map = 92.85;
  const quiz = 95.57;
  const rows = [
    { n: "الفكرة اللي جت ٣ سنين", p: 92, c: C.bad },
    { n: "الفكرة اللي جت سنتين", p: 71, c: "#FF8A3D" },
    { n: "فكرة جت مرة", p: 38, c: C.hl },
  ];
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background tint="#1B2A6B" intensity={1} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 470 }}>
        <div style={{ width: 660, height: 1060, borderRadius: 72, background: "#0D0F17", border: "10px solid #2A2E3D", padding: 36, boxSizing: "border-box", scale: pop(t, 87.9, 12), display: "flex", flexDirection: "column", gap: 22 }}>
          <Rtl style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 42, fontWeight: 700 }}><Logo size={72} /> توقّع</Rtl>
          <div dir="rtl" style={{ display: "flex", gap: 12, flexWrap: "wrap", opacity: 1 - ease(t, map, 0.3) }}>
            {["امتحان ٢٠٢٢.pdf", "امتحان ٢٠٢٣.pdf", "امتحان ٢٠٢٤.pdf", "الملزمة.pdf"].map((x, i) => (
              <Rtl key={x} style={{ background: C.brand, padding: "14px 20px", borderRadius: 20, fontSize: 30, opacity: ease(t, 88.6 + i * 0.4, 0.3), scale: pop(t, 88.6 + i * 0.4, 12) }}>📄 {x}</Rtl>
            ))}
          </div>
          <div style={{ display: "grid", gap: 18, opacity: ease(t, map, 0.3) }}>
            <Rtl style={{ fontSize: 34, color: C.muted, fontWeight: 700 }}>🔮 اللي اتكرر · من الأكتر للأقل</Rtl>
            {rows.map((r, i) => {
              const g = ease(t, map + 0.3 + i * 0.35, 0.6);
              return (
                <div key={r.n} style={{ background: C.card2, borderRadius: 22, padding: "18px 22px" }}>
                  <Rtl style={{ display: "flex", justifyContent: "space-between", fontSize: 32, fontWeight: 700 }}><span>{r.n}</span><span style={{ color: r.c, fontFamily: DISPLAY }}>{ar(Math.round(r.p * g))}٪</span></Rtl>
                  <div style={{ height: 16, borderRadius: 8, background: "rgba(255,255,255,.08)", marginTop: 12, overflow: "hidden" }}><div dir="rtl" style={{ height: "100%", width: `${r.p * g}%`, background: r.c, borderRadius: 8, marginInlineStart: "auto" }} /></div>
                </div>
              );
            })}
          </div>
          <Rtl style={{ background: C.card2, padding: "20px 24px", borderRadius: 24, fontSize: 34, lineHeight: 1.6, opacity: ease(t, quiz, 0.3) }}>
            🧑‍🏫 بص يا سيدي، بالمصري… <div style={{ marginTop: 10, color: C.hl, fontWeight: 700 }}>✍️ سؤال ١ من ٥: جاوب 👇</div>
          </Rtl>
        </div>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 12. 3 AM — TAWAQQA IS AWAKE ═════════════ */
const Awake: React.FC = () => {
  const [s, e] = S9.awake;
  const t = useT(s);
  return (
    <SceneFade t={t} from={s} to={e} inD={0.15}>
      <AbsoluteFill style={{ background: "linear-gradient(180deg, #0B1230, #05060C)" }} />
      {Array.from({ length: 50 }).map((_, i) => (
        <div key={i} style={{ position: "absolute", left: `${(i * 41) % 100}%`, top: `${(i * 67) % 100}%`, width: 4, height: 4, borderRadius: 4, background: "white", opacity: 0.2 + 0.6 * Math.abs(Math.sin(t * 1.3 + i)) }} />
      ))}
      <Center>
        <Rtl style={{ textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 30 }}>
          <div style={{ fontSize: 170, fontWeight: 700, fontFamily: DISPLAY, color: C.muted, opacity: ease(t, 98.1, 0.25) }}>٣:٠٠</div>
          <div style={{ scale: pop(t, 100.17, 8), filter: `drop-shadow(0 0 ${50 + Math.sin(t * 4) * 20}px ${C.brandLight})` }}><Logo size={260} /></div>
          <div style={{ fontSize: 120, fontWeight: 700, opacity: ease(t, 100.17, 0.2) }}>توقّع <span style={{ color: C.hl }}>صاحي</span>.</div>
        </Rtl>
      </Center>
    </SceneFade>
  );
};

/* ═════════════ 13. CLOSE THE MOTHER LOOP: question 1 opens — it repeated three years ═════════════ */
const Reveal: React.FC = () => {
  const [s, e] = S9.reveal;
  const t = useT(s);
  const open = ease(t, 102.2, 0.8);
  return (
    <SceneFade t={t} from={s} to={e} inD={0.2}>
      <Dark t={t} color={C.ok} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 200 }}>
        <Rtl style={{ fontSize: 64, fontWeight: 700, opacity: ease(t, 101.2, 0.3) }}>الحاجة الواحدة 🔓</Rtl>
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 380 }}>
        <ExamPaper t={t} reveal={open} scale={0.92} />
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 1400 }}>
        <Rtl style={{ fontSize: 76, fontWeight: 700, color: C.bg, background: C.hl, padding: "18px 50px", borderRadius: 999, rotate: "-3deg", scale: pop(t, 103.86, 8), opacity: t > 103.86 ? 1 : 0, boxShadow: `0 20px 60px ${C.hl}66` }}>ذاكر اللي اتكرر الأول</Rtl>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 14. COMMENT «__» + THE PLAN CARD (save) → back to the first frame (loop) ═════════════ */
const PLAN = [
  { t: "ارفع امتحاناتك القديمة + الملزمة", i: "pdf" as const },
  { t: "ذاكر اللي اتكرر الأول", i: "repeat" as const },
  { t: "اختبر نفسك (٥ أسئلة)", i: "check" as const },
  { t: "نام", i: "moon" as const },
];
const Cta: React.FC = () => {
  const [s, e] = S9.cta;
  const t = useT(s);
  const card = 112.03;
  const blink = Math.floor(t * 2.5) % 2;
  const loop = ease(t, VOICE9 + 1.0, 0.25);
  return (
    <SceneFade t={t} from={s} to={e + 1} inD={0.15}>
      <Background intensity={1.1} />
      <Center style={{ opacity: (1 - ease(t, card, 0.3)) * (1 - loop) }}>
        <Rtl style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 40 }}>
          <div style={{ fontSize: 110, fontWeight: 700, scale: pop(t, 107.3, 8) }}>امتحانك إمتى؟</div>
          <div style={{ fontSize: 160, fontWeight: 700, color: C.hl, scale: pop(t, 107.8, 10) }}>
            <span style={{ display: "inline-block", width: 420, borderBottom: `12px solid ${C.hl}`, opacity: blink ? 1 : 0.35 }}>&nbsp;</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 18, background: C.card2, border: `3px solid ${C.hl}`, borderRadius: 30, padding: "20px 36px", fontSize: 54, opacity: ease(t, 108.2, 0.3) }}>
            💬 <span style={{ fontWeight: 700 }}>اكتب اليوم بس في الكومنت</span> 👇
          </div>
        </Rtl>
      </Center>
      <Center style={{ opacity: ease(t, card, 0.3) * (1 - loop) }}>
        <Rtl style={{ fontSize: 64, fontWeight: 700, marginBottom: 26, textAlign: "center" }}>خطة الليلة 🌙</Rtl>
        <Card style={{ width: 940, padding: "18px 34px", boxSizing: "border-box" }}>
          {PLAN.map((p, i) => {
            const a = ease(t, card + 0.15 + i * 0.15, 0.3);
            const star = i === 1;
            return (
              <div key={p.t} style={{ display: "flex", alignItems: "center", gap: 22, padding: "20px 0", borderTop: i ? `2px solid ${C.line}` : "none", opacity: a, translate: `${(1 - a) * -50}px 0px` }}>
                <div style={{ width: 70, flex: "none", fontSize: 44, fontWeight: 700, color: star ? C.hl : C.brandLight, fontFamily: DISPLAY, textAlign: "center" }}>{ar(i + 1)}</div>
                <Icon name={p.i} size={48} color={star ? C.hl : C.ink} />
                <div style={{ flex: 1, fontSize: 44, fontWeight: 700, color: star ? C.hl : C.ink }}>{p.t}</div>
              </div>
            );
          })}
        </Card>
        <Rtl style={{ marginTop: 30, fontSize: 58, fontWeight: 700, color: C.bg, background: C.hl, padding: "14px 44px", borderRadius: 999, rotate: "-3deg", scale: pop(t, 113.0, 9), opacity: t > 113.0 ? 1 : 0 }}>احفظها 🔖</Rtl>
        <Rtl style={{ marginTop: 26, display: "flex", alignItems: "center", gap: 14, fontSize: 36, color: C.muted, opacity: ease(t, 113.4, 0.3) }}>
          <Logo size={56} /> توقّع · tawaqqa.gaddedhaeg.com
        </Rtl>
      </Center>
      {/* the last frames match the first, so the Reel loops seamlessly */}
      <AbsoluteFill style={{ opacity: loop }}>
        <Dark t={0} />
        <AbsoluteFill style={{ alignItems: "center", paddingTop: 640 }}><ExamPaper t={0} scale={0.95} /></AbsoluteFill>
      </AbsoluteFill>
    </SceneFade>
  );
};

const scene = (k: keyof typeof S9) => ({ from: f(S9[k][0]), durationInFrames: f(S9[k][1]) - f(S9[k][0]) });
const sfx = (sec: number) => f(Math.max(0, sec));
const K = (name: string) => staticFile(`sfx/kit/${name}.mp3`);

export const Ep9: React.FC = () => {
  const t = useAbs();
  // Tension builds to the twist, drops for the app (hope), warms at «توقّع صاحي».
  const bed = interpolate(t, [0, 40, 68], [0.45, 0.6, 0.9], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) * (t > 87.8 ? 0 : 1);
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <Sequence name="Hook: question 1" {...scene("hook")}><Hook /></Sequence>
      <Sequence name="Rescue: the wrong thing" {...scene("wrong")}><Wrong /></Sequence>
      <Sequence name="Loop: one thing" {...scene("loop")}><Loop /></Sequence>
      <Sequence name="Clock: page 1 of 400" {...scene("clock")}><Clock /></Sequence>
      <Sequence name="Maths 10:20 > 9:00" {...scene("math")}><Maths /></Sequence>
      <Sequence name="Share" {...scene("share")}><Share /></Sequence>
      <Sequence name="Doors close" {...scene("doors")}><Doors /></Sequence>
      <Sequence name="Same attention" {...scene("same")}><Same /></Sequence>
      <Sequence name="Twist: questions come back" {...scene("twist")}><Twist /></Sequence>
      <Sequence name="Answer was there" {...scene("answer")}><Answer /></Sequence>
      <Sequence name="Tawaqqa" {...scene("app")}><App /></Sequence>
      <Sequence name="3 AM awake" {...scene("awake")}><Awake /></Sequence>
      <Sequence name="Reveal question 1" {...scene("reveal")}><Reveal /></Sequence>
      <Sequence name="Comment + plan" {...scene("cta")}><Cta /></Sequence>

      <Hud />
      <Captions lines={L9} />
      <Grain />

      <Audio src={staticFile("ep9-voice.mp3")} />

      <Sequence name="sfx heartbeat" from={0} durationInFrames={sfx(87.8)}><Audio src={staticFile("sfx/heart.wav")} loop volume={bed * 0.85} /></Sequence>
      <Sequence name="sfx clock" from={sfx(21.47)} durationInFrames={sfx(87.8 - 21.47)}><Audio src={staticFile("sfx/clock.wav")} loop volume={bed * 0.45} /></Sequence>
      <Sequence name="sfx slam hook" from={0}><Audio src={K("cinematic-slam-big")} volume={0.8} /></Sequence>
      <Sequence name="sfx hit «مش هتعرف»" from={sfx(2.57)}><Audio src={K("impact-heavy-hard")} volume={0.7} /></Sequence>
      <Sequence name="sfx X book" from={sfx(7.1)}><Audio src={staticFile("sfx/wrong.wav")} volume={0.5} /></Sequence>
      <Sequence name="sfx lock" from={sfx(10.3)}><Audio src={K("zip-in-medium")} volume={0.55} /></Sequence>
      <Sequence name="sfx clock in" from={sfx(21.47)}><Audio src={K("whoosh-medium-hard")} volume={0.55} /></Sequence>
      <Sequence name="sfx 12h" from={sfx(23.13)}><Audio src={K("impact-medium-hard")} volume={0.55} /></Sequence>
      <Sequence name="sfx pages" from={sfx(25.0)}><Audio src={K("swish-medium")} volume={0.5} /></Sequence>
      <Sequence name="sfx typing maths" from={sfx(31.1)}><Audio src={K("keyboard-typing-quick-medium")} volume={0.45} /></Sequence>
      <Sequence name="sfx 10:20" from={sfx(33.5)}><Audio src={K("notification-error-clear")} volume={0.5} /></Sequence>
      <Sequence name="sfx alarm 9:00" from={sfx(37.12)}><Audio src={K("cinematic-metal-big")} volume={0.6} /></Sequence>
      <Sequence name="sfx share" from={sfx(39.9)}><Audio src={K("pop-medium-in")} volume={0.6} /></Sequence>
      <Sequence name="sfx send" from={sfx(41.0)}><Audio src={K("swish-soft")} volume={0.45} /></Sequence>
      <Sequence name="sfx phone teacher" from={sfx(47.2)}><Audio src={K("whoosh-fast-medium")} volume={0.5} /></Sequence>
      {[49.4, 50.6].map((s) => <Sequence key={s} name={`sfx msg ${s}`} from={sfx(s)}><Audio src={K("pop-small-bubble")} volume={0.5} /></Sequence>)}
      <Sequence name="sfx door 1" from={sfx(53.2)}><Audio src={K("impact-deep-hard")} volume={0.7} /></Sequence>
      <Sequence name="sfx phone friends" from={sfx(54.46)}><Audio src={K("whoosh-fast-medium")} volume={0.5} /></Sequence>
      {[54.6, 55.5, 56.5, 57.0].map((s) => <Sequence key={s} name={`sfx grp ${s}`} from={sfx(s)}><Audio src={K("pop-small-bubble")} volume={0.45} /></Sequence>)}
      <Sequence name="sfx door 2" from={sfx(57.5)}><Audio src={K("impact-deep-hard")} volume={0.7} /></Sequence>
      <Sequence name="sfx warning" from={sfx(58.3)}><Audio src={K("notification-attention-clear")} volume={0.4} /></Sequence>
      <Sequence name="sfx hot chapters" from={sfx(64.4)}><Audio src={K("riser-1s-strong")} volume={0.5} /></Sequence>
      <Sequence name="sfx riser twist" from={sfx(66.6)}><Audio src={K("riser-2s-strong")} volume={0.6} /></Sequence>
      <Sequence name="sfx TWIST" from={sfx(68.7)}><Audio src={K("cinematic-thunder-big")} volume={0.8} /></Sequence>
      {[70.85, 71.1, 71.35].map((s) => <Sequence key={s} name={`sfx paper ${s}`} from={sfx(s)}><Audio src={K("swish-hard")} volume={0.45} /></Sequence>)}
      {[76.65, 77.71, 78.94].map((s) => <Sequence key={s} name={`sfx back ${s}`} from={sfx(s)}><Audio src={K("impact-light-firm")} volume={0.55} /></Sequence>)}
      <Sequence name="sfx pile" from={sfx(84.28)}><Audio src={K("whoosh-slow-hard")} volume={0.5} /></Sequence>
      <Sequence name="sfx «الليلة؟»" from={sfx(87.1)}><Audio src={K("impact-medium-firm")} volume={0.55} /></Sequence>
      <Sequence name="sfx app in" from={sfx(87.9)}><Audio src={K("sting-tech-short")} volume={0.55} /></Sequence>
      {[88.6, 89.0, 89.4, 89.8].map((s) => <Sequence key={s} name={`sfx file ${s}`} from={sfx(s)}><Audio src={K("pop-small-in")} volume={0.45} /></Sequence>)}
      <Sequence name="sfx ranks" from={sfx(93.15)}><Audio src={K("notification-success-sparkle")} volume={0.45} /></Sequence>
      <Sequence name="sfx quiz" from={sfx(95.57)}><Audio src={K("notification-success-pluck")} volume={0.45} /></Sequence>
      <Sequence name="sfx 3 AM" from={sfx(98.1)}><Audio src={staticFile("sfx/chime.wav")} volume={0.45} /></Sequence>
      <Sequence name="sfx awake sting" from={sfx(100.17)}><Audio src={K("sting-warm-short")} volume={0.6} /></Sequence>
      <Sequence name="sfx riser reveal" from={sfx(101.2)}><Audio src={K("riser-1s-soft")} volume={0.5} /></Sequence>
      <Sequence name="sfx unlock" from={sfx(102.2)}><Audio src={K("notification-success-ding-ding")} volume={0.55} /></Sequence>
      <Sequence name="sfx rule" from={sfx(103.86)}><Audio src={K("impact-medium-firm")} volume={0.55} /></Sequence>
      <Sequence name="sfx comment" from={sfx(107.3)}><Audio src={K("pop-large-in")} volume={0.55} /></Sequence>
      <Sequence name="sfx card" from={sfx(112.03)}><Audio src={K("swish-medium")} volume={0.5} /></Sequence>
      <Sequence name="sfx save" from={sfx(113.0)}><Audio src={K("notification-success-warm")} volume={0.5} /></Sequence>
      <Sequence name="sfx slam loop" from={sfx(VOICE9 + 1.0)}><Audio src={K("cinematic-slam-big")} volume={0.55} /></Sequence>
    </AbsoluteFill>
  );
};
