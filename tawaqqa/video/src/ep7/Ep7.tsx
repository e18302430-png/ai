import { Audio } from "@remotion/media";
import React from "react";
import { AbsoluteFill, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Captions } from "../Captions";
import { f } from "../timeline";
import { ar, Background, BODY, C, Card, Center, DISPLAY, ease, Grain, Icon, Logo, Marker, pop, Rtl, SceneFade, shake, useT } from "../ui";
import { L7, remainingAt, S7, VOICE7 } from "./timeline";

/*
 * Episode 7 «معاك ٨ ساعات… ومش فاهم المادة» — the champion hook unchanged («معاك ٨ ساعات» + countdown
 * from frame 0). The one change: the comment question lives INSIDE the video (~55%), with an empty
 * «__:__» box waiting. Mother loop: «الساعة السابعة هتنقذك» — its block is locked «؟» on the bar the
 * whole time and opens only in the last seconds (write from memory = retrieval practice, Roediger &
 * Karpicke 2006). The last frame matches the first so the Reel loops.
 */

const useAbs = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return frame / fps;
};
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const MYSTERY = 6; // the 7th hour

const PLAN: { h: string; t: string; icon: React.ComponentProps<typeof Icon>["name"] }[] = [
  { h: "١", t: "امتحانات السنين اللي فاتت", icon: "repeat" },
  { h: "٢–٤", t: "افهم الأسئلة اللي اتكررت بس", icon: "brain" },
  { h: "٥", t: "اشرحها بصوت عالي", icon: "mic" },
  { h: "٦", t: "اللي مالحقتوش… سيبه", icon: "x" },
  { h: "٧", t: "ورقة فاضية: اكتب وحِل من دماغك", icon: "check" },
  { h: "٨", t: "نام", icon: "moon" },
];

/* ═════════════ HUD: the 8-hour countdown + the hour bar with the locked 7th hour ═════════════ */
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

const HourBar: React.FC<{ t: number; leftH: number; open?: number; width?: number }> = ({ t, leftH, open = 0, width = 100 }) => (
  <div dir="rtl" style={{ display: "flex", gap: 10 }}>
    {Array.from({ length: 8 }).map((_, i) => {
      const fill = clamp01(8 - leftH - i);
      const m = i === MYSTERY;
      return (
        <div key={i} style={{ position: "relative", width, height: 30, borderRadius: 15, background: "rgba(255,255,255,0.1)", overflow: "hidden", border: m ? `2px solid ${C.hl}` : "none", boxShadow: m ? `0 0 ${18 + Math.sin(t * 5) * 8}px ${C.hl}88` : "none" }}>
          <div style={{ position: "absolute", insetInlineStart: 0, top: 0, bottom: 0, width: `${(m ? open : fill) * 100}%`, background: m ? C.hl : C.brandLight }} />
          {m && open < 0.5 && <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", fontSize: 22, fontWeight: 700, color: C.hl, fontFamily: DISPLAY }}>؟</div>}
        </div>
      );
    })}
  </div>
);

const Hud: React.FC = () => {
  const t = useAbs();
  if (t > 45.3) return null;
  const toTop = ease(t, 2.6, 0.5);
  const gone = ease(t, 44.85, 0.4);
  const slam = ease(t, 0, 0.2);
  const y = interpolate(toTop, [0, 1], [-330, -720]);
  const size = interpolate(toTop, [0, 1], [190, 108]);
  const red = t >= 38.3 && t < 40.1 ? 0.5 + 0.5 * Math.sin(t * 12) : 0;
  const color = red ? `rgb(255,${Math.round(90 + 165 * (1 - red))},${Math.round(82 + 173 * (1 - red))})` : C.ink;
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: 1 - gone }}>
      <div style={{ translate: `0px ${y}px`, display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={{ scale: interpolate(slam, [0, 1], [2.2, 1]) * (1 + red * 0.04), translate: shake(t, 0.05, 22), textShadow: `0 0 ${40 + red * 60}px ${red ? C.bad : C.brandLight}66` }}>
          <Digits s={remainingAt(t)} size={size} color={color} />
        </div>
        <div style={{ marginTop: 22, opacity: ease(t, 2.9, 0.4) }}>
          <HourBar t={t} leftH={remainingAt(t) / 3600} />
        </div>
      </div>
    </AbsoluteFill>
  );
};

const Chapter: React.FC<{ t: number; from: number; label: string; color?: string }> = ({ t, from, label, color = C.hl }) => (
  <AbsoluteFill style={{ alignItems: "center", paddingTop: 440 }}>
    <Rtl style={{ fontSize: 66, fontWeight: 700, color: C.bg, background: color, padding: "10px 44px", borderRadius: 999, scale: pop(t, from, 10), boxShadow: `0 16px 50px ${color}55` }}>{label}</Rtl>
  </AbsoluteFill>
);

/* ═════════════ 1. HOOK ═════════════ */
const HookLook: React.FC<{ t: number }> = ({ t }) => {
  const pulse = 0.5 + 0.5 * Math.sin(t * 7.4);
  return (
    <>
      <AbsoluteFill style={{ background: "#06070B" }} />
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 42%, ${C.bad}${Math.round(30 + pulse * 40).toString(16)}, transparent 60%)` }} />
    </>
  );
};
const Hook: React.FC = () => {
  const [s, e] = S7.hook;
  const t = useT(s);
  return (
    <SceneFade t={t} from={s} to={e} inD={0.01}>
      <HookLook t={t} />
      <Center style={{ paddingTop: 220 }}>
        <Rtl style={{ textAlign: "center" }}>
          <div style={{ fontSize: 110, fontWeight: 700, opacity: ease(t, 0.12, 0.25), translate: `0px ${(1 - ease(t, 0.12, 0.3)) * 30}px` }}>معاك ٨ ساعات.</div>
          <div style={{ marginTop: 50, display: "inline-flex", alignItems: "center", gap: 18, fontSize: 60, fontWeight: 700, background: C.card2, border: `3px solid ${C.bad}`, padding: "16px 40px", borderRadius: 999, scale: pop(t, 1.45, 11), opacity: t > 1.45 ? 1 : 0, translate: shake(t, 1.9, 10) }}>
            <Icon name="book" size={62} color={C.bad} /> ومش فاهم المادة 🤯
          </div>
        </Rtl>
      </Center>
    </SceneFade>
  );
};

/* ═════════════ 2. MOTHER LOOP: the 7th hour, locked ═════════════ */
const Loop: React.FC = () => {
  const [s, e] = S7.loop;
  const t = useT(s);
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background tint="#5B4A00" intensity={0.8} />
      <Center style={{ paddingTop: 160 }}>
        <Rtl style={{ textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 40 }}>
          <div style={{ fontSize: 76, fontWeight: 700, opacity: ease(t, 2.9, 0.3) }}>الساعة السابعة…</div>
          <div style={{ position: "relative", width: 520, height: 300, borderRadius: 40, background: C.card2, border: `4px solid ${C.hl}`, display: "grid", placeItems: "center", scale: pop(t, 3.1, 10), boxShadow: `0 0 ${60 + Math.sin(t * 5) * 20}px ${C.hl}66`, translate: shake(t, 3.9, 10) }}>
            <Icon name="lock" size={140} color={C.hl} />
            <div style={{ position: "absolute", bottom: 22, fontSize: 40, fontWeight: 700, color: C.hl, letterSpacing: 4 }}>███████</div>
          </div>
          <div style={{ fontSize: 66, fontWeight: 700, color: C.hl, opacity: ease(t, 3.83, 0.3) }}>هي اللي هتنقذك</div>
          <div style={{ fontSize: 46, color: C.muted, opacity: ease(t, 4.97, 0.3) }}>🔒 هتتفتح في آخر الفيديو</div>
        </Rtl>
      </Center>
    </SceneFade>
  );
};

/* ═════════════ 3. THE TRAP: page one → lost ═════════════ */
const Trap: React.FC = () => {
  const [s, e] = S7.trap;
  const t = useT(s);
  const prog = interpolate(t, [7.2, 8.8], [0, 0.25], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const stamp = 9.0;
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background tint="#7A2230" intensity={0.8} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 560 }}>
        <Rtl style={{ fontSize: 58, fontWeight: 700, opacity: ease(t, 6.4, 0.3) }}>لو فتحت الكتاب من ص ١…</Rtl>
        <div dir="rtl" style={{ display: "flex", gap: 14, marginTop: 50, flexWrap: "wrap", width: 900, justifyContent: "center" }}>
          {Array.from({ length: 20 }).map((_, i) => {
            const done = prog * 20 > i;
            const lost = !done && t > stamp;
            return (
              <div key={i} style={{ width: 150, height: 110, borderRadius: 16, background: done ? C.brandLight : lost ? `${C.bad}33` : C.card2, border: `2px solid ${lost ? C.bad : C.line}`, display: "grid", placeItems: "center", fontSize: 30, fontWeight: 700, color: done ? C.bg : C.muted, fontFamily: DISPLAY }}>
                {lost ? "✕" : `ص ${ar(i * 20 + 1)}`}
              </div>
            );
          })}
        </div>
        <Rtl style={{ marginTop: 50, background: C.bad, color: "#fff", fontSize: 72, fontWeight: 700, padding: "18px 50px", borderRadius: 999, rotate: "-3deg", scale: pop(t, stamp, 9), opacity: t > stamp ? 1 : 0, translate: shake(t, stamp, 14) }}>
          إنت كده خسرت
        </Rtl>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 4. HOUR 1: don't open the book — past exams, mark the repeat ═════════════ */
const H1: React.FC = () => {
  const [s, e] = S7.h1;
  const t = useT(s);
  const papers = 12.46;
  const rep = 14.2;
  const syllabus = 16.63;
  const rest = 17.87;
  const years = ["٢٠٢٢", "٢٠٢٣", "٢٠٢٤"];
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background tint="#2C7A63" intensity={0.8} />
      <Chapter t={t} from={10.24} label="الساعة ١" />
      {/* the closed book */}
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 640, opacity: ease(t, 10.9, 0.3) * (1 - ease(t, papers, 0.3)) }}>
        <div style={{ position: "relative" }}>
          <Icon name="book" size={300} color={C.muted} />
          <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", scale: pop(t, 11.3, 8), opacity: t > 11.3 ? 1 : 0 }}><Icon name="x" size={320} color={C.bad} /></div>
        </div>
        <Rtl style={{ fontSize: 64, fontWeight: 700, marginTop: 30 }}>ماتفتحش الكتاب</Rtl>
      </AbsoluteFill>
      {/* past exams, the repeated question lights up in all three */}
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 600, opacity: ease(t, papers, 0.3) }}>
        <div dir="rtl" style={{ display: "flex", gap: 28 }}>
          {years.map((y, i) => {
            const p = pop(t, papers + 0.1 + i * 0.2, 13);
            return (
              <div key={y} style={{ position: "relative", width: 290, height: 420, background: "#F3EFE4", borderRadius: 22, padding: 26, boxSizing: "border-box", boxShadow: "0 30px 70px rgba(0,0,0,.5)", translate: `0px ${(1 - p) * 900}px`, rotate: `${(i - 1) * 3}deg` }}>
                <Rtl style={{ color: "#1A1D27", fontSize: 32, fontWeight: 700, marginBottom: 24 }}>امتحان {y}</Rtl>
                {[0, 1, 2, 3, 4].map((r) => {
                  const hl = r === (i === 1 ? 1 : i === 2 ? 3 : 2) ? ease(t, rep + i * 0.25, 0.4) : 0;
                  return (
                    <div key={r} style={{ position: "relative", height: 18, borderRadius: 9, marginBottom: 40, background: "#D6D0C0", width: `${90 - ((r + i) % 3) * 15}%` }}>
                      <div style={{ position: "absolute", inset: -9, borderRadius: 14, background: C.hl, opacity: hl, width: `${hl * 108}%` }} />
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
        <Rtl style={{ marginTop: 60, display: "flex", alignItems: "center", gap: 20, background: C.hl, color: C.bg, fontSize: 54, fontWeight: 700, padding: "18px 42px", borderRadius: 999, scale: pop(t, syllabus, 9), opacity: t > syllabus ? 1 : 0 }}>
          <Icon name="repeat" size={58} color={C.bg} /> ده منهجك الليلة
        </Rtl>
        <Rtl style={{ marginTop: 30, fontSize: 52, fontWeight: 700, color: C.muted, border: `3px dashed ${C.muted}`, padding: "10px 36px", borderRadius: 999, scale: pop(t, rest, 9), opacity: t > rest ? 1 : 0 }}>
          والباقي؟ 🤐
        </Rtl>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 5. EARLY SHARE ═════════════ */
const Share: React.FC = () => {
  const [s, e] = S7.share;
  const t = useT(s);
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background intensity={0.9} />
      <Center style={{ paddingTop: 200 }}>
        <Rtl style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 40, textAlign: "center" }}>
          <div style={{ width: 760, padding: "34px 40px", borderRadius: 40, background: C.card2, border: `4px solid ${C.brandLight}`, display: "flex", alignItems: "center", gap: 26, scale: pop(t, 19.4, 10), boxSizing: "border-box" }}>
            <div style={{ width: 130, height: 130, borderRadius: 65, background: C.brand, display: "grid", placeItems: "center", fontSize: 70, flex: "none" }}>🧑‍🎓</div>
            <div style={{ textAlign: "start" }}>
              <div style={{ fontSize: 50, fontWeight: 700 }}>صاحبك</div>
              <div style={{ fontSize: 40, color: C.bad, fontWeight: 700 }}>امتحانه بكرة ⏰</div>
            </div>
            <div style={{ marginInlineStart: "auto", width: 110, height: 110, borderRadius: 55, background: C.hl, display: "grid", placeItems: "center", scale: 1 + Math.max(0, Math.sin((t - 20.2) * 7)) * 0.1 }}>
              <Icon name="send" size={60} color={C.bg} />
            </div>
          </div>
          <div style={{ fontSize: 56, fontWeight: 700, opacity: ease(t, 21.34, 0.3) }}>قبل ما يفتح ص ١ 📖</div>
        </Rtl>
      </Center>
    </SceneFade>
  );
};

/* ═════════════ 6. HOURS 2–4: understand only those — and Tawaqqa explains in Egyptian ═════════════ */
const H2: React.FC = () => {
  const [s, e] = S7.h2;
  const t = useT(s);
  const ask = 25.82;
  const up = 26.51;
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background />
      <Chapter t={t} from={23.0} label="الساعة ٢–٤" />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 600, opacity: 1 - ease(t, up, 0.3) }}>
        <Rtl style={{ fontSize: 60, fontWeight: 700, marginBottom: 34 }}>افهم دول بس</Rtl>
        <div style={{ display: "grid", gap: 22, width: 920 }}>
          {["سؤال اتكرر ٣ مرات", "سؤال اتكرر مرتين", "سؤال اتكرر مرتين"].map((q, i) => {
            const a = ease(t, 24.4 + i * 0.3, 0.3);
            return (
              <div key={i} dir="rtl" style={{ height: 120, display: "flex", alignItems: "center", gap: 22, padding: "0 30px", borderRadius: 30, background: i === 0 ? `${C.hl}22` : C.card, border: `3px solid ${i === 0 ? C.hl : C.line}`, opacity: a, translate: `${(1 - a) * 60}px 0px`, fontFamily: BODY }}>
                <div style={{ width: 70, height: 70, borderRadius: 20, background: i === 0 ? C.hl : C.brand, color: i === 0 ? C.bg : C.ink, display: "grid", placeItems: "center", fontSize: 40, fontWeight: 700, flex: "none" }}>{ar(i + 1)}</div>
                <div style={{ flex: 1, fontSize: 42, fontWeight: 700 }}>{q}</div>
              </div>
            );
          })}
        </div>
        <Rtl style={{ marginTop: 40, fontSize: 70, fontWeight: 700, color: C.bad, scale: pop(t, ask, 9), opacity: t > ask ? 1 : 0 }}>ومش فاهم؟ 😵</Rtl>
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 600, opacity: ease(t, up, 0.3) }}>
        <div style={{ width: 620, height: 980, borderRadius: 70, background: "#0D0F17", border: "10px solid #2A2E3D", padding: 36, boxSizing: "border-box", scale: pop(t, up, 12), display: "flex", flexDirection: "column", gap: 24 }}>
          <Rtl style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 40, fontWeight: 700 }}><Logo size={70} /> توقّع</Rtl>
          <Rtl style={{ alignSelf: "flex-end", background: C.brand, padding: "18px 26px", borderRadius: 28, fontSize: 34, opacity: ease(t, 26.9, 0.3) }}>📄 الملزمة.pdf</Rtl>
          <Rtl style={{ alignSelf: "flex-end", background: C.brand, padding: "18px 26px", borderRadius: 28, fontSize: 38, opacity: ease(t, 27.2, 0.3) }}>مش فاهم السؤال ده 😩</Rtl>
          <Rtl style={{ background: C.card2, padding: "24px 30px", borderRadius: 28, fontSize: 42, lineHeight: 1.6, fontFamily: BODY, opacity: ease(t, 27.83, 0.35), translate: `0px ${(1 - ease(t, 27.83, 0.35)) * 30}px` }}>
            بص يا سيدي، الفكرة ببساطة 👇
            <div style={{ marginTop: 14, display: "grid", gap: 12 }}>
              {["١. الفكرة في سطرين", "٢. مثال محلول", "٣. أشهر غلطة"].map((x, i) => <div key={x} style={{ opacity: ease(t, 28.1 + i * 0.2, 0.25) }}>{x}</div>)}
            </div>
            <div style={{ marginTop: 14 }}><Marker p={ease(t, 28.6, 0.4)}><span style={{ color: ease(t, 28.6, 0.4) > 0.5 ? C.bg : C.ink, fontWeight: 700 }}>بالمصري، خطوة بخطوة</span></Marker></div>
          </Rtl>
        </div>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 7. HOUR 5: explain it out loud — to the chair ═════════════ */
const H5: React.FC = () => {
  const [s, e] = S7.h5;
  const t = useT(s);
  const chair = 31.64;
  const lost = 32.41;
  return (
    <SceneFade t={t} from={s} to={e} outD={0.15}>
      <Background tint="#3B2C7A" intensity={0.8} />
      <Chapter t={t} from={29.14} label="الساعة ٥" />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 620 }}>
        <div dir="rtl" style={{ display: "flex", alignItems: "flex-end", gap: 60 }}>
          <div style={{ fontSize: 220, translate: `0px ${Math.sin(t * 6) * 6}px`, opacity: ease(t, 30.0, 0.3) }}>🗣️</div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, scale: pop(t, chair, 9), opacity: t > chair ? 1 : 0 }}>
            <div style={{ fontSize: 40, fontWeight: 700, background: C.card2, padding: "10px 26px", borderRadius: 24 }}>🎧 بيسمعك</div>
            <div style={{ fontSize: 240 }}>🪑</div>
          </div>
        </div>
        <Rtl style={{ marginTop: 40, fontSize: 56, fontWeight: 700, opacity: ease(t, 30.0, 0.3) }}>اشرح بصوت عالي</Rtl>
        <Card style={{ marginTop: 40, padding: "24px 40px", border: `3px solid ${C.bad}`, opacity: ease(t, lost, 0.3), translate: shake(t, lost + 0.2, 10), display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ fontSize: 50 }}>😬</div>
          <div style={{ fontSize: 46, fontWeight: 700 }}>اتلخبطت؟ = <span style={{ color: C.bad }}>لسه مافهمتش</span></div>
        </Card>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 8. IN-VIDEO COMMENT QUESTION: «استنى… امتحانك الساعة كام؟ __:__» ═════════════ */
const Comment: React.FC = () => {
  const [s, e] = S7.comment;
  const t = useT(s);
  const blink = Math.floor(t * 2.5) % 2;
  return (
    <SceneFade t={t} from={s} to={e} inD={0.08}>
      <AbsoluteFill style={{ background: "#06070B" }} />
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 45%, ${C.hl}30, transparent 60%)` }} />
      <Center>
        <Rtl style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 40 }}>
          <div style={{ fontSize: 150, fontWeight: 700, scale: pop(t, 34.4, 8), translate: shake(t, 34.45, 16) }}>استنى ✋</div>
          <div style={{ fontSize: 76, fontWeight: 700, opacity: ease(t, 35.0, 0.25) }}>امتحانك الساعة كام؟</div>
          <div dir="ltr" style={{ display: "flex", alignItems: "center", gap: 18, fontFamily: DISPLAY, fontWeight: 700, fontSize: 150, color: C.hl, scale: pop(t, 35.5, 10), opacity: t > 35.5 ? 1 : 0 }}>
            <span style={{ borderBottom: `10px solid ${C.hl}`, width: 190, height: 170, display: "inline-block", opacity: blink ? 1 : 0.35 }} />
            :
            <span style={{ borderBottom: `10px solid ${C.hl}`, width: 190, height: 170, display: "inline-block", opacity: blink ? 1 : 0.35 }} />
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 18, background: C.card2, border: `3px solid ${C.hl}`, borderRadius: 30, padding: "20px 36px", fontSize: 52, opacity: ease(t, 36.12, 0.3) }}>
            💬 <span style={{ fontWeight: 700 }}>اكتب الرقم بس في الكومنت</span> 👇
          </div>
        </Rtl>
      </Center>
    </SceneFade>
  );
};

/* ═════════════ 9. HOUR 6 — THE TWIST: what you didn't get to… leave it ═════════════ */
const H6: React.FC = () => {
  const [s, e] = S7.h6;
  const t = useT(s);
  const leave = 41.3;
  const fresh = 42.44;
  const fly = ease(t, leave, 0.9);
  return (
    <SceneFade t={t} from={s} to={e} outD={0.15}>
      <Background tint="#7A2230" intensity={0.85} />
      <Chapter t={t} from={38.33} label="الساعة ٦" color={C.bad} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 600 }}>
        <Rtl style={{ fontSize: 80, fontWeight: 700, opacity: ease(t, 39.26, 0.25) * (1 - ease(t, 40.25, 0.2)), scale: pop(t, 39.26, 9) }}>وهنا الصدمة 😳</Rtl>
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 600, opacity: ease(t, 40.29, 0.25) * (1 - ease(t, fresh, 0.25)) }}>
        <Rtl style={{ fontSize: 60, fontWeight: 700, marginBottom: 40 }}>اللي مالحقتوش…</Rtl>
        <div dir="rtl" style={{ display: "flex", gap: 22, flexWrap: "wrap", width: 900, justifyContent: "center" }}>
          {["فصل ٤", "فصل ٥", "فصل ٦", "فصل ٧"].map((n, i) => (
            <div key={n} style={{ width: 200, height: 250, borderRadius: 20, background: C.card2, border: `2px solid ${C.line}`, display: "grid", placeItems: "center", fontSize: 40, fontWeight: 700, color: C.muted, translate: `${(i - 1.5) * 300 * fly}px ${-900 * fly * (0.6 + i * 0.15)}px`, rotate: `${(i - 1.5) * 40 * fly}deg`, opacity: 1 - fly * 0.6 }}>{n}</div>
          ))}
        </div>
        <Rtl style={{ marginTop: 40, fontSize: 130, fontWeight: 700, color: C.hl, scale: pop(t, leave, 8), opacity: t > leave ? 1 : 0 }}>سيبه.</Rtl>
        <Rtl style={{ fontSize: 60, fontWeight: 700, color: C.muted, opacity: ease(t, 41.89, 0.2) }}>بجد.</Rtl>
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 640, opacity: ease(t, fresh, 0.3) }}>
        <div style={{ position: "relative", width: 700, height: 560 }}>
          {/* what you fixed in your head… */}
          <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}><Icon name="brain" size={420} color={C.brandLight} /></div>
          {/* …a new lesson scrambles it */}
          {Array.from({ length: 14 }).map((_, i) => {
            const k = ease(t, 43.2 + i * 0.05, 0.5);
            return <div key={i} style={{ position: "absolute", left: `${50 + Math.cos(i * 1.7) * 38 * k}%`, top: `${50 + Math.sin(i * 2.3) * 38 * k}%`, width: 26, height: 26, borderRadius: 13, background: C.bad, opacity: k }} />;
          })}
        </div>
        <Card style={{ marginTop: 10, padding: "22px 40px", border: `3px solid ${C.bad}`, display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ fontSize: 46, fontWeight: 700 }}>درس جديد = <span style={{ color: C.bad }}>يلخبط اللي ثبّتّه</span></div>
        </Card>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 10. HOUR 8: sleep ═════════════ */
const H8: React.FC = () => {
  const [s, e] = S7.h8;
  const t = useT(s);
  return (
    <SceneFade t={t} from={s} to={e} inD={0.2}>
      <AbsoluteFill style={{ background: "linear-gradient(180deg, #0B1230, #05060C)" }} />
      {Array.from({ length: 50 }).map((_, i) => (
        <div key={i} style={{ position: "absolute", left: `${(i * 41) % 100}%`, top: `${(i * 67) % 100}%`, width: 4, height: 4, borderRadius: 4, background: "white", opacity: 0.2 + 0.6 * Math.abs(Math.sin(t * 1.3 + i)) }} />
      ))}
      <Center>
        <Rtl style={{ textAlign: "center" }}>
          <div style={{ fontSize: 60, fontWeight: 700, color: C.muted, opacity: ease(t, 45.0, 0.25) }}>والساعة التامنة؟</div>
          <div style={{ display: "inline-block", marginTop: 20, translate: `0px ${Math.sin(t * 1.6) * 8}px`, scale: pop(t, 45.6, 10) }}><Icon name="moon" size={220} color={C.hl} /></div>
          <div style={{ fontSize: 230, fontWeight: 700, lineHeight: 1.15, textShadow: `0 0 80px ${C.brandLight}88`, opacity: ease(t, 45.66, 0.2) }}>نام.</div>
          <div style={{ fontSize: 56, color: C.muted, marginTop: 20, opacity: ease(t, 46.22, 0.3) }}>ومفيش نقاش.</div>
        </Rtl>
      </Center>
    </SceneFade>
  );
};

/* ═════════════ 11. CLOSE THE MOTHER LOOP: the 7th hour opens — a blank paper, from memory ═════════════ */
const Reveal: React.FC = () => {
  const [s, e] = S7.reveal;
  const t = useT(s);
  const open = ease(t, 48.1, 0.8);
  const paper = 50.62;
  const write = 51.48;
  const solve = 53.56;
  return (
    <SceneFade t={t} from={s} to={e} inD={0.2}>
      <Background tint="#5B4A00" intensity={1} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 260 }}>
        <Rtl style={{ fontSize: 62, fontWeight: 700, opacity: ease(t, 47.4, 0.3), marginBottom: 26 }}>الساعة السابعة 🔓</Rtl>
        <HourBar t={t} leftH={0} open={open} width={104} />
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 520, opacity: ease(t, 49.48, 0.3) * (1 - ease(t, paper, 0.3)) }}>
        <div style={{ position: "relative" }}>
          <Icon name="book" size={300} color={C.muted} />
          <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", scale: pop(t, 49.9, 8), opacity: t > 49.9 ? 1 : 0 }}><Icon name="lock" size={180} color={C.hl} /></div>
        </div>
        <Rtl style={{ fontSize: 66, fontWeight: 700, marginTop: 20 }}>اقفل كل حاجة</Rtl>
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 500, opacity: ease(t, paper, 0.3) }}>
        <div style={{ position: "relative", width: 720, height: 900, background: "#FBF7EE", borderRadius: 18, padding: "60px 56px", boxSizing: "border-box", rotate: "-2deg", scale: pop(t, paper, 12), boxShadow: "0 30px 70px rgba(0,0,0,.5)", backgroundImage: "repeating-linear-gradient(to bottom, transparent 0 69px, #DCE5F3 69px 71px)" }}>
          <Rtl style={{ color: "#1A1D27", fontSize: 40, fontWeight: 700 }}>من دماغي ✍️</Rtl>
          {[0, 1, 2, 3, 4].map((r) => {
            const w = ease(t, write + r * 0.35, 0.45);
            return <div key={r} style={{ height: 14, borderRadius: 7, background: "#2B3BD1", marginTop: 56, width: `${w * (86 - (r % 3) * 14)}%`, marginInlineStart: "auto" }} />;
          })}
          <div style={{ position: "absolute", bottom: 50, left: 50, rotate: "-12deg", border: `7px solid ${C.ok}`, color: C.ok, borderRadius: 16, padding: "6px 24px", fontSize: 64, fontWeight: 700, fontFamily: BODY, scale: interpolate(pop(t, solve, 9), [0, 1], [2, 1]), opacity: t > solve ? 1 : 0 }}>وحِلّه ✓</div>
        </div>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 12. THE PROOF: retrieval beats re-reading (no invented numbers — bars only) ═════════════ */
const Study: React.FC = () => {
  const [s, e] = S7.study;
  const t = useT(s);
  const g = ease(t, 56.9, 1.2);
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background intensity={0.8} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 420 }}>
        <Card style={{ padding: "22px 40px", display: "flex", alignItems: "center", gap: 20, scale: pop(t, 54.3, 10) }}>
          <div style={{ fontSize: 56 }}>🔬</div>
          <Rtl style={{ fontSize: 44, fontWeight: 700 }}>دراسة · جامعة واشنطن</Rtl>
        </Card>
        <Rtl style={{ fontSize: 46, color: C.muted, marginTop: 30, opacity: ease(t, 56.83, 0.3) }}>افتكروا قد إيه… بعد أسبوع</Rtl>
        <div dir="rtl" style={{ display: "flex", alignItems: "flex-end", gap: 90, height: 700, marginTop: 30 }}>
          {[
            { l: "اختبروا نفسهم", h: 560, c: C.ok, at: 55.6 },
            { l: "قروا تاني", h: 360, c: C.muted, at: 56.9 },
          ].map((b) => (
            <div key={b.l} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 20, opacity: ease(t, b.at, 0.3) }}>
              <div style={{ width: 230, height: b.h * g, borderRadius: "28px 28px 8px 8px", background: b.c, boxShadow: `0 0 40px ${b.c}55` }} />
              <Rtl style={{ fontSize: 44, fontWeight: 700 }}>{b.l}</Rtl>
            </div>
          ))}
        </div>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 13. THE PLAN CARD (save) → back to the first frame (loop) ═════════════ */
const Plan: React.FC = () => {
  const [s, e] = S7.plan;
  const t = useT(s);
  const loop = ease(t, VOICE7 + 0.75, 0.25);
  return (
    <SceneFade t={t} from={s} to={e + 1} inD={0.2}>
      <Background intensity={1.1} />
      <Center style={{ opacity: 1 - loop }}>
        <Rtl style={{ fontSize: 62, fontWeight: 700, marginBottom: 26, textAlign: "center" }}>خطة الـ ٨ ساعات… ومش فاهم</Rtl>
        <Card style={{ width: 940, padding: "18px 34px", boxSizing: "border-box" }}>
          {PLAN.map((p, i) => {
            const a = ease(t, 59.3 + i * 0.14, 0.3);
            const star = i === 4;
            return (
              <div key={p.h} style={{ display: "flex", alignItems: "center", gap: 20, padding: "16px 0", borderTop: i ? `2px solid ${C.line}` : "none", opacity: a, translate: `${(1 - a) * -50}px 0px` }}>
                <div style={{ width: 160, flex: "none", fontSize: 32, whiteSpace: "nowrap", fontWeight: 700, color: star ? C.hl : C.brandLight, fontFamily: DISPLAY }}>الساعة {p.h}</div>
                <Icon name={p.icon} size={44} color={star ? C.hl : C.ink} />
                <div style={{ flex: 1, fontSize: 38, fontWeight: 700, color: star ? C.hl : C.ink }}>{p.t}</div>
              </div>
            );
          })}
        </Card>
        <Rtl style={{ marginTop: 30, fontSize: 56, fontWeight: 700, color: C.bg, background: C.hl, padding: "14px 44px", borderRadius: 999, rotate: "-3deg", scale: pop(t, 60.68, 9), opacity: t > 60.68 ? 1 : 0 }}>احفظها لليلة الامتحان 🔖</Rtl>
        <Rtl style={{ marginTop: 26, display: "flex", alignItems: "center", gap: 14, fontSize: 36, color: C.muted, opacity: ease(t, 61.2, 0.3) }}>
          <Logo size={56} /> توقّع · tawaqqa.gaddedhaeg.com
        </Rtl>
      </Center>
      {/* the last frames match the first, so the Reel loops seamlessly */}
      <AbsoluteFill style={{ opacity: loop }}>
        <HookLook t={0} />
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
          <div style={{ translate: "0px -330px" }}><Digits s={8 * 3600} size={190} color={C.ink} /></div>
        </AbsoluteFill>
      </AbsoluteFill>
    </SceneFade>
  );
};

const scene = (k: keyof typeof S7) => ({ from: f(S7[k][0]), durationInFrames: f(S7[k][1]) - f(S7[k][0]) });
const sfx = (sec: number) => f(Math.max(0, sec));

export const Ep7: React.FC = () => {
  const t = useAbs();
  // Tension bed grows until the twist, drops for «استنى» and «نام», returns for the reveal.
  const bed = interpolate(t, [0, 30, 41], [0.35, 0.55, 0.9], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) * (t > 34.35 && t < 38.2 ? 0.25 : 1);
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <Sequence name="Hook" {...scene("hook")}><Hook /></Sequence>
      <Sequence name="Loop: hour 7" {...scene("loop")}><Loop /></Sequence>
      <Sequence name="Trap" {...scene("trap")}><Trap /></Sequence>
      <Sequence name="Hour 1" {...scene("h1")}><H1 /></Sequence>
      <Sequence name="Share" {...scene("share")}><Share /></Sequence>
      <Sequence name="Hours 2-4" {...scene("h2")}><H2 /></Sequence>
      <Sequence name="Hour 5" {...scene("h5")}><H5 /></Sequence>
      <Sequence name="Comment __:__" {...scene("comment")}><Comment /></Sequence>
      <Sequence name="Hour 6 twist" {...scene("h6")}><H6 /></Sequence>
      <Sequence name="Hour 8 sleep" {...scene("h8")}><H8 /></Sequence>
      <Sequence name="Reveal hour 7" {...scene("reveal")}><Reveal /></Sequence>
      <Sequence name="Study" {...scene("study")}><Study /></Sequence>
      <Sequence name="Plan" {...scene("plan")}><Plan /></Sequence>

      <Hud />
      <Captions lines={L7} />
      <Grain />

      <Audio src={staticFile("ep7-voice.mp3")} />

      <Sequence name="sfx heartbeat" from={0} durationInFrames={sfx(44.8)}><Audio src={staticFile("sfx/heart.wav")} loop volume={bed * 0.8} /></Sequence>
      <Sequence name="sfx clock" from={0} durationInFrames={sfx(44.8)}><Audio src={staticFile("sfx/clock.wav")} loop volume={bed * 0.45} /></Sequence>
      <Sequence name="sfx boom hook" from={0}><Audio src={staticFile("sfx/boom.wav")} volume={0.9} /></Sequence>
      <Sequence name="sfx chip" from={sfx(1.45)}><Audio src={staticFile("sfx/pop.wav")} volume={0.6} /></Sequence>
      <Sequence name="sfx lock" from={sfx(3.1)}><Audio src={staticFile("sfx/alert.wav")} volume={0.4} /></Sequence>
      <Sequence name="sfx lost" from={sfx(9.0)}><Audio src={staticFile("sfx/wrong.wav")} volume={0.45} /></Sequence>
      {[10.24, 23.0, 29.14, 38.33].map((s) => (
        <Sequence key={s} name={`sfx whoosh ${s}`} from={sfx(s)}><Audio src={staticFile("sfx/whoosh.wav")} volume={0.5} /></Sequence>
      ))}
      <Sequence name="sfx x book" from={sfx(11.3)}><Audio src={staticFile("sfx/wrong.wav")} volume={0.35} /></Sequence>
      <Sequence name="sfx repeat" from={sfx(14.3)}><Audio src={staticFile("sfx/ding.wav")} volume={0.35} /></Sequence>
      <Sequence name="sfx syllabus" from={sfx(16.63)}><Audio src={staticFile("sfx/pop.wav")} volume={0.5} /></Sequence>
      <Sequence name="sfx share" from={sfx(19.4)}><Audio src={staticFile("sfx/pop.wav")} volume={0.5} /></Sequence>
      <Sequence name="sfx ask" from={sfx(25.82)}><Audio src={staticFile("sfx/wrong.wav")} volume={0.3} /></Sequence>
      <Sequence name="sfx upload" from={sfx(26.51)}><Audio src={staticFile("sfx/shutter.wav")} volume={0.35} /></Sequence>
      <Sequence name="sfx chair" from={sfx(31.64)}><Audio src={staticFile("sfx/pop.wav")} volume={0.45} /></Sequence>
      <Sequence name="sfx stop" from={sfx(34.4)}><Audio src={staticFile("sfx/boom.wav")} volume={0.6} /></Sequence>
      <Sequence name="sfx blank" from={sfx(35.5)}><Audio src={staticFile("sfx/tick.wav")} volume={0.45} /></Sequence>
      <Sequence name="sfx leave" from={sfx(41.3)}><Audio src={staticFile("sfx/boom.wav")} volume={0.45} /></Sequence>
      <Sequence name="sfx scramble" from={sfx(43.2)}><Audio src={staticFile("sfx/alert.wav")} volume={0.35} /></Sequence>
      <Sequence name="sfx chime sleep" from={sfx(45.6)}><Audio src={staticFile("sfx/chime.wav")} volume={0.45} /></Sequence>
      <Sequence name="sfx riser reveal" from={sfx(47.0)}><Audio src={staticFile("sfx/riser.wav")} volume={0.55} /></Sequence>
      <Sequence name="sfx unlock" from={sfx(48.1)}><Audio src={staticFile("sfx/ding.wav")} volume={0.5} /></Sequence>
      <Sequence name="sfx paper" from={sfx(50.62)}><Audio src={staticFile("sfx/shutter.wav")} volume={0.35} /></Sequence>
      {[51.5, 51.85, 52.2, 52.55, 52.9].map((s) => (
        <Sequence key={s} name={`sfx write ${s}`} from={sfx(s)}><Audio src={staticFile("sfx/tick.wav")} volume={0.3} /></Sequence>
      ))}
      <Sequence name="sfx solved" from={sfx(53.56)}><Audio src={staticFile("sfx/ding.wav")} volume={0.45} /></Sequence>
      <Sequence name="sfx save" from={sfx(60.68)}><Audio src={staticFile("sfx/pop.wav")} volume={0.5} /></Sequence>
      <Sequence name="sfx boom loop" from={sfx(VOICE7 + 0.75)}><Audio src={staticFile("sfx/boom.wav")} volume={0.5} /></Sequence>
    </AbsoluteFill>
  );
};
