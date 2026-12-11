import { Audio } from "@remotion/media";
import React from "react";
import { AbsoluteFill, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Captions } from "../Captions";
import { f } from "../timeline";
import { ar, Background, BODY, C, Card, Center, DISPLAY, ease, Grain, Icon, Logo, Marker, pop, Rtl, SceneFade, shake, useT } from "../ui";
import { L5, remainingAt, S5, VOICE5 } from "./timeline";

/*
 * Episode 5 «معاك ٢٤ ساعة» — the «معاك ٨ ساعات» DNA (the channel's best performer), one change: 24 hours
 * and a whole subject. Countdown from frame 0, a second hook at 4 s («هتخلص نص المنهج بس»), an open loop
 * («آخر ساعة عكس اللي إنت متخيّله»), an early share ask, a save-able plan card, a one-word comment question,
 * and a last frame that matches the first so the Reel loops.
 */

const useAbs = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return frame / fps;
};
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

const BLOCKS = [24, 22, 18, 12, 8, 7, 0];
const PLAN: { h: string; t: string; d: string; icon: React.ComponentProps<typeof Icon>["name"] }[] = [
  { h: "٢٤", t: "رتّب المنهج من الأهم", d: "٢ س", icon: "pdf" },
  { h: "٢٢", t: "الأسئلة اللي بتتكرر", d: "٤ س", icon: "repeat" },
  { h: "١٨", t: "الأهم بس + اسأل نفسك", d: "٦ س", icon: "check" },
  { h: "١٢", t: "امتحان كامل", d: "٤ س", icon: "alarm" },
  { h: "٨", t: "غلطاتك بس", d: "١ س", icon: "x" },
  { h: "٧", t: "نام", d: "٧ س", icon: "moon" },
];

/* ═════════════ HUD: the 24-hour countdown ═════════════ */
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
  if (t > 50.4) return null;
  // Big in the hook and at «فاضل سبعة», small at the top in between.
  const toTop = ease(t, 4.1, 0.5) * (1 - ease(t, 47.4, 0.45));
  const red = t >= 47.4 && t < 49.8 ? 0.5 + 0.5 * Math.sin(t * 12) : 0;
  const gone = ease(t, 49.7, 0.6);
  const slam = ease(t, 0, 0.2);
  const y = interpolate(toTop, [0, 1], [-300, -700]);
  const size = interpolate(toTop, [0, 1], [170, 112]);
  const color = red ? `rgb(255,${Math.round(90 + 165 * (1 - red))},${Math.round(82 + 173 * (1 - red))})` : C.ink;
  const leftH = remainingAt(t) / 3600;
  const barIn = ease(t, 8.2, 0.5);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: 1 - gone, filter: `blur(${gone * 14}px)` }}>
      <div style={{ translate: `0px ${y}px`, display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={{ scale: interpolate(slam, [0, 1], [2.2, 1]) * (1 + red * 0.04), translate: shake(t, 0.05, 22), textShadow: `0 0 ${40 + red * 60}px ${red ? C.bad : C.brandLight}66` }}>
          <Digits s={remainingAt(t)} size={size} color={color} />
        </div>
        {/* the plan bar: one block per step, the last one is the mystery */}
        <div dir="rtl" style={{ display: "flex", gap: 10, marginTop: 22, opacity: barIn }}>
          {BLOCKS.slice(0, -1).map((b, i) => {
            const next = BLOCKS[i + 1];
            const fill = clamp01((b - leftH) / (b - next));
            const last = i === BLOCKS.length - 2;
            return (
              <div key={b} style={{ position: "relative", width: 124, height: 26, borderRadius: 13, background: "rgba(255,255,255,0.1)", overflow: "hidden", border: last ? `2px solid ${C.hl}` : "none", boxShadow: last ? `0 0 ${18 + Math.sin(t * 5) * 8}px ${C.hl}88` : "none" }}>
                <div style={{ position: "absolute", insetInlineStart: 0, top: 0, bottom: 0, width: `${fill * 100}%`, background: C.brandLight }} />
                {last && <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", fontSize: 20, fontWeight: 700, color: C.hl, fontFamily: DISPLAY }}>؟</div>}
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const Chapter: React.FC<{ t: number; from: number; label: string; color?: string }> = ({ t, from, label, color = C.hl }) => (
  <AbsoluteFill style={{ alignItems: "center", paddingTop: 430 }}>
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
  const [s, e] = S5.hook;
  const t = useT(s);
  return (
    <SceneFade t={t} from={s} to={e} inD={0.01}>
      <HookLook t={t} />
      <Center style={{ paddingTop: 200 }}>
        <Rtl style={{ textAlign: "center" }}>
          <div style={{ fontSize: 100, fontWeight: 700, opacity: ease(t, 0.15, 0.25), translate: `0px ${(1 - ease(t, 0.15, 0.3)) * 30}px` }}>معاك ٢٤ ساعة.</div>
          <div style={{ marginTop: 50, display: "inline-flex", alignItems: "center", gap: 18, fontSize: 54, fontWeight: 700, background: C.card2, border: `3px solid ${C.bad}`, padding: "14px 36px", borderRadius: 999, scale: pop(t, 1.74, 11), opacity: t > 1.74 ? 1 : 0 }}>
            <Icon name="book" size={58} color={C.bad} /> ومادة كاملة
          </div>
          <div style={{ marginTop: 40, display: "flex", alignItems: "center", justifyContent: "center", gap: 24, opacity: ease(t, 2.8, 0.3), translate: shake(t, 3.6, 12) }}>
            <div style={{ position: "relative" }}>
              <Icon name="book" size={110} color={C.muted} />
              <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", scale: pop(t, 3.6, 8), opacity: t > 3.6 ? 1 : 0 }}><Icon name="x" size={120} color={C.bad} /></div>
            </div>
            <div style={{ fontSize: 60, fontWeight: 700, color: C.muted }}>ولا صفحة اتذاكرت</div>
          </div>
        </Rtl>
      </Center>
    </SceneFade>
  );
};

/* ═════════════ 2. THE TRAP (second hook): page one → half the syllabus ═════════════ */
const Trap: React.FC = () => {
  const [s, e] = S5.trap;
  const t = useT(s);
  const prog = interpolate(t, [4.5, 6.6], [0, 0.5], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const stamp = 6.5;
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background tint="#7A2230" intensity={0.8} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 560 }}>
        <Rtl style={{ fontSize: 58, fontWeight: 700, opacity: ease(t, 4.4, 0.3) }}>لو بدأت من الصفحة ١ زي كل الناس…</Rtl>
        <div dir="rtl" style={{ display: "flex", gap: 14, marginTop: 50, flexWrap: "wrap", width: 900, justifyContent: "center" }}>
          {Array.from({ length: 20 }).map((_, i) => {
            const done = prog * 20 > i;
            const lost = i >= 10 && t > stamp;
            return (
              <div key={i} style={{ width: 150, height: 110, borderRadius: 16, background: done ? C.brandLight : lost ? `${C.bad}33` : C.card2, border: `2px solid ${lost ? C.bad : C.line}`, display: "grid", placeItems: "center", fontSize: 30, fontWeight: 700, color: done ? C.bg : C.muted, fontFamily: DISPLAY }}>
                {lost ? "✕" : `ص ${ar(i * 20 + 1)}`}
              </div>
            );
          })}
        </div>
        <Rtl style={{ marginTop: 50, display: "flex", alignItems: "center", gap: 18, background: C.bad, color: "#fff", fontSize: 62, fontWeight: 700, padding: "18px 46px", borderRadius: 999, rotate: "-3deg", scale: pop(t, stamp, 9), opacity: t > stamp ? 1 : 0, translate: shake(t, stamp, 14) }}>
          هتخلص نص المنهج بس
        </Rtl>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 3. PROMISE: the plan with a mystery last block + the early share ask ═════════════ */
const PlanRows: React.FC<{ t: number; reveal: number; appearAt: number; spread?: number; highlightLast?: number; showDur?: boolean }> = ({ t, reveal, appearAt, spread = 0.2, highlightLast = 0, showDur }) => (
  <Card style={{ width: 920, padding: "22px 34px", boxSizing: "border-box" }}>
    {PLAN.map((p, i) => {
      const a = ease(t, appearAt + i * spread, 0.3);
      const last = i === PLAN.length - 1;
      const hidden = last ? 1 - reveal : 0;
      return (
        <div key={p.h} style={{ display: "flex", alignItems: "center", gap: 20, padding: "14px 0", borderTop: i ? `2px solid ${C.line}` : "none", opacity: a, translate: `${(1 - a) * -50}px 0px`, scale: last ? 1 + highlightLast * 0.06 : 1 }}>
          <div style={{ width: 150, flex: "none", fontSize: 30, whiteSpace: "nowrap", fontWeight: 700, color: last ? C.hl : C.brandLight, fontFamily: DISPLAY }}>فاضل {p.h}</div>
          <Icon name={last && hidden > 0.5 ? "lock" : p.icon} size={44} color={last ? C.hl : C.ink} />
          <div style={{ flex: 1, fontSize: 40, fontWeight: 700, filter: `blur(${hidden * 12}px)`, color: last ? C.hl : C.ink }}>{last && hidden > 0.5 ? "؟؟؟؟" : p.t}</div>
          {showDur && <div style={{ fontSize: 30, color: C.muted }}>{p.d}</div>}
          {last && highlightLast > 0 && <div style={{ fontSize: 28, fontWeight: 700, color: C.bg, background: C.hl, padding: "4px 16px", borderRadius: 999, opacity: highlightLast }}>عكس المتوقع</div>}
        </div>
      );
    })}
  </Card>
);

const Promise_: React.FC = () => {
  const [s, e] = S5.promise;
  const t = useT(s);
  const share = 12.0;
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background intensity={0.7} />
      <Center style={{ paddingTop: 220 }}>
        <div style={{ scale: interpolate(ease(t, 9.5, 0.6), [0, 1], [1, 1.03]), opacity: 1 - ease(t, share, 0.3) * 0.55 }}>
          <PlanRows t={t} reveal={0} appearAt={8.2} highlightLast={ease(t, 10.4, 0.3)} />
        </div>
      </Center>
      {/* early, specific share ask */}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-end", paddingBottom: 470 }}>
        <Rtl style={{ display: "flex", alignItems: "center", gap: 20, background: C.card2, border: `3px solid ${C.brandLight}`, padding: "20px 34px", borderRadius: 32, fontSize: 46, fontWeight: 700, scale: pop(t, share, 10), opacity: t > share ? 1 : 0, translate: `0px ${Math.sin(t * 3) * 5}px` }}>
          <Icon name="send" size={54} color={C.brandLight} /> ابعتها لصاحبك اللي امتحانه معاك
        </Rtl>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 4. 24 → 22: upload, ranked most-important first ═════════════ */
const H24: React.FC = () => {
  const [s, e] = S5.h24;
  const t = useT(s);
  const pts = ["أهم ٣ مواضيع في المادة", "اللي الدكتور كرره", "اللي عليه درجات كتير", "الباقي… بعدين"];
  const filesIn = (k: number) => ease(t, 15.9 + k * 0.3, 0.4);
  return (
    <SceneFade t={t} from={s} to={e} outD={0.12}>
      <Background />
      <Chapter t={t} from={14.74} label="فاضل ٢٤ ساعة" />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 600, opacity: 1 - ease(t, 17.4, 0.3) }}>
        <Rtl style={{ display: "flex", gap: 26 }}>
          {["محاضرة ١", "محاضرة ٢", "محاضرة ٣"].map((n, k) => (
            <div key={n} style={{ width: 240, height: 300, borderRadius: 26, background: C.card2, border: `2px solid ${C.line}`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14, translate: `0px ${(1 - filesIn(k)) * -700}px`, rotate: `${(k - 1) * 5 * (1 - filesIn(k))}deg` }}>
              <Icon name="pdf" size={100} color="#FF6B6B" />
              <div style={{ fontSize: 36, fontWeight: 700 }}>{n}</div>
            </div>
          ))}
        </Rtl>
        <Rtl style={{ marginTop: 40, display: "flex", alignItems: "center", gap: 18, fontSize: 48, fontWeight: 700, opacity: ease(t, 16.6, 0.3) }}>
          <Logo size={80} /> توقّع بيرتّب…
        </Rtl>
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 600, opacity: ease(t, 17.5, 0.35) }}>
        <Rtl style={{ fontSize: 60, fontWeight: 700, marginBottom: 30 }}>من الأهم… للأقل</Rtl>
        <div style={{ display: "grid", gap: 20, width: 920 }}>
          {pts.map((p, i) => {
            const a = ease(t, 17.7 + i * 0.35, 0.3);
            const dim = i === 3;
            return (
              <div key={p} dir="rtl" style={{ height: 120, display: "flex", alignItems: "center", gap: 22, padding: "0 30px", borderRadius: 30, background: i === 0 ? `${C.hl}22` : C.card, border: `3px solid ${i === 0 ? C.hl : C.line}`, opacity: a * (dim ? 0.5 : 1), translate: `${(1 - a) * 60}px 0px`, fontFamily: BODY }}>
                <div style={{ width: 70, height: 70, borderRadius: 20, background: i === 0 ? C.hl : C.brand, color: i === 0 ? C.bg : C.ink, display: "grid", placeItems: "center", fontSize: 40, fontWeight: 700, flex: "none" }}>{ar(i + 1)}</div>
                <div style={{ flex: 1, fontSize: 42, fontWeight: 700 }}>{p}</div>
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 5. 22 → 18: past exams, the repeats go first ═════════════ */
const H22: React.FC = () => {
  const [s, e] = S5.h22;
  const t = useT(s);
  const years = ["٢٠٢٢", "٢٠٢٣", "٢٠٢٤"];
  const rep = 22.7;
  const start = 25.03;
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background tint="#2C7A63" intensity={0.8} />
      <Chapter t={t} from={19.92} label="فاضل ٢٢ ساعة" />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 600 }}>
        <div dir="rtl" style={{ display: "flex", gap: 28 }}>
          {years.map((y, i) => {
            const p = pop(t, 21.2 + i * 0.25, 13);
            return (
              <div key={y} style={{ position: "relative", width: 290, height: 420, background: "#F3EFE4", borderRadius: 22, padding: 26, boxSizing: "border-box", boxShadow: "0 30px 70px rgba(0,0,0,.5)", translate: `0px ${(1 - p) * 900}px`, rotate: `${(i - 1) * 3}deg` }}>
                <Rtl style={{ color: "#1A1D27", fontSize: 32, fontWeight: 700, marginBottom: 24 }}>امتحان {y}</Rtl>
                {[0, 1, 2, 3, 4].map((r) => {
                  const hl = r === (i === 1 ? 1 : i === 2 ? 3 : 2) ? ease(t, rep + i * 0.2, 0.4) : 0;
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
        <Rtl style={{ marginTop: 60, display: "flex", alignItems: "center", gap: 20, background: C.hl, color: C.bg, fontSize: 52, fontWeight: 700, padding: "18px 40px", borderRadius: 999, scale: pop(t, rep + 0.8, 9), opacity: t > rep + 0.8 && t < start ? 1 : 0 }}>
          <Icon name="repeat" size={58} color={C.bg} /> بتتكرر كل سنة
        </Rtl>
        <Rtl style={{ marginTop: -96, display: "flex", alignItems: "center", gap: 20, background: C.ok, color: C.bg, fontSize: 52, fontWeight: 700, padding: "18px 40px", borderRadius: 999, scale: pop(t, start, 9), opacity: t > start ? 1 : 0 }}>
          ابدأ من هنا… مش من ص ١
        </Rtl>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 6. 18 → 12: the most important only, Tawaqqa asks you after each part ═════════════ */
const H18: React.FC = () => {
  const [s, e] = S5.h18;
  const t = useT(s);
  const wrongAt = 32.4;
  const fixAt = 33.1;
  const opts = ["صفر°", "٣٧°", "١٠٠°"];
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background />
      <Chapter t={t} from={27.27} label="فاضل ١٨ ساعة" />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 560 }}>
        <Card style={{ width: 920, padding: "34px 44px", boxSizing: "border-box", scale: pop(t, 29.5, 14), translate: shake(t, wrongAt, 14) }}>
          <div style={{ fontSize: 34, color: C.muted, marginBottom: 14 }}>خلّصت الجزء ده؟ توقّع بيسألك عليه</div>
          <div style={{ fontSize: 46, fontWeight: 700, fontFamily: DISPLAY, lineHeight: 1.35, marginBottom: 24 }}>الإنزيم بيشتغل أحسن في درجة حرارة…؟</div>
          {opts.map((o, i) => {
            const wrong = i === 2 && t >= wrongAt;
            const right = i === 1 && t >= fixAt + 1;
            return (
              <div key={o} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 42, padding: "14px 30px", marginBottom: 14, borderRadius: 24, border: `3px solid ${wrong ? C.bad : right ? C.ok : C.line}`, background: wrong ? `${C.bad}26` : right ? `${C.ok}26` : C.card, opacity: ease(t, 30.3 + i * 0.2, 0.3) }}>
                <span>{o}</span>
                {wrong && <Icon name="x" size={50} color={C.bad} />}
                {right && <Icon name="check" size={50} color={C.ok} />}
              </div>
            );
          })}
        </Card>
        <Rtl style={{ marginTop: 26, display: "flex", alignItems: "flex-start", gap: 20, width: 920, opacity: ease(t, fixAt, 0.35), translate: `0px ${(1 - ease(t, fixAt, 0.35)) * 40}px` }}>
          <Logo size={100} />
          <div style={{ flex: 1, fontSize: 36, lineHeight: 1.5, fontFamily: BODY, background: C.card2, border: `3px solid ${C.brandLight}`, padding: "18px 28px", borderRadius: 30, borderStartStartRadius: 8 }}>
            بص بطريقة أسهل: الإنزيم زي البيضة 🍳 الحرارة العالية بتبوّظه. الصح <b>٣٧°</b>… زي حرارة جسمك.
          </div>
        </Rtl>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 7. 12 → 8: the big mistake — everyone keeps reading new pages; you close the book ═════════════ */
const H12: React.FC = () => {
  const [s, e] = S5.h12;
  const t = useT(s);
  const crowd = 38.84;
  const no = 40.16;
  const close = 40.84;
  const exam = 41.86;
  const strike = ease(t, no, 0.35);
  return (
    <SceneFade t={t} from={s} to={e} outD={0.12}>
      <Background tint="#7A2230" intensity={0.7} />
      <Chapter t={t} from={35.48} label="فاضل ١٢ ساعة" color={C.bad} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 590 }}>
        <Rtl style={{ fontSize: 60, fontWeight: 700, textAlign: "center", lineHeight: 1.35, opacity: ease(t, 36.4, 0.3) * (1 - ease(t, close, 0.3)) }}>
          وهنا أغلب الناس بتغلط
          <br />
          <Marker p={ease(t, 37.4, 0.5)}><span style={{ color: ease(t, 37.4, 0.5) > 0.5 ? C.bg : C.ink }}>الغلطة الكبيرة</span></Marker>
        </Rtl>
        <div style={{ position: "relative", marginTop: 50, opacity: ease(t, crowd, 0.3) * (1 - ease(t, close, 0.3)) }}>
          <Card style={{ width: 900, padding: "28px 40px", boxSizing: "border-box", display: "flex", alignItems: "center", gap: 22, opacity: 1 - strike * 0.5 }}>
            <Icon name="book" size={70} color={C.muted} />
            <div style={{ fontSize: 46, fontWeight: 700, color: C.muted }}>بيكمّلوا مذاكرة صفحات جديدة</div>
          </Card>
          <div style={{ position: "absolute", top: "50%", right: 30, height: 12, width: `${strike * 840}px`, background: C.bad, borderRadius: 6, rotate: "-3deg" }} />
        </div>
        <Rtl style={{ marginTop: 40, fontSize: 120, fontWeight: 700, color: C.hl, scale: pop(t, no, 10), opacity: t > no ? 1 - ease(t, close, 0.3) : 0 }}>إنت لأ.</Rtl>
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 600, opacity: ease(t, close, 0.3) }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20, fontSize: 54, fontWeight: 700 }} dir="rtl">
          <Icon name="book" size={80} color={C.ink} /> اقفل الكتاب
        </div>
        <div style={{ position: "relative", marginTop: 40, width: 640, height: 720, background: "#F3EFE4", borderRadius: 26, padding: 44, boxSizing: "border-box", rotate: "-2deg", scale: pop(t, exam, 12), opacity: t > exam ? 1 : 0, boxShadow: "0 30px 70px rgba(0,0,0,.5)" }}>
          <Rtl style={{ color: "#1A1D27", fontSize: 40, fontWeight: 700 }}>امتحان كامل</Rtl>
          <Rtl style={{ color: "#5B6070", fontSize: 30, marginTop: 8 }}>من محاضراتك إنت · ساعتين</Rtl>
          {[0, 1, 2, 3, 4, 5].map((r) => <div key={r} style={{ height: 18, borderRadius: 9, background: "#D6D0C0", marginTop: 46, width: `${88 - (r % 3) * 14}%` }} />)}
          <div style={{ position: "absolute", bottom: 40, left: 40, rotate: "-12deg", border: `6px solid ${C.ok}`, color: C.ok, borderRadius: 16, padding: "6px 20px", fontSize: 54, fontWeight: 700, fontFamily: DISPLAY, scale: interpolate(pop(t, exam + 1.2, 9), [0, 1], [2, 1]), opacity: t > exam + 1.2 ? 1 : 0 }}>٨٢٪</div>
        </div>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 8. 8 → 7: only your mistakes ═════════════ */
const H8: React.FC = () => {
  const [s, e] = S5.h8;
  const t = useT(s);
  const strike = ease(t, 46.5, 0.4);
  const mistakes = ["حرارة الإنزيم", "سؤال الرسمة", "قانون السرعة"];
  return (
    <SceneFade t={t} from={s} to={e} outD={0.12}>
      <Background />
      <Chapter t={t} from={44.22} label="فاضل ٨ ساعات" />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 600 }}>
        <Card style={{ width: 920, padding: "34px 40px", boxSizing: "border-box", border: `3px solid ${C.ok}`, opacity: ease(t, 45.1, 0.3), scale: pop(t, 45.1, 13) }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 46, fontWeight: 700, color: C.ok, marginBottom: 16 }}><Icon name="check" size={52} color={C.ok} /> راجع اللي غلطت فيه بس</div>
          {mistakes.map((m, i) => (
            <div key={m} style={{ fontSize: 40, padding: "12px 0", opacity: ease(t, 45.5 + i * 0.25, 0.3) }}>
              <Marker p={ease(t, 45.6 + i * 0.25, 0.4)}><span style={{ color: ease(t, 45.6 + i * 0.25, 0.4) > 0.5 ? C.bg : C.ink, fontWeight: 700 }}>{m}</span></Marker>
            </div>
          ))}
        </Card>
        <div style={{ position: "relative", marginTop: 40, opacity: ease(t, 46.4, 0.25) }}>
          <Card style={{ width: 920, padding: "30px 40px", boxSizing: "border-box", opacity: 1 - strike * 0.5 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 46, fontWeight: 700, color: C.muted }}><Icon name="book" size={56} color={C.muted} /> المنهج كله</div>
          </Card>
          <div style={{ position: "absolute", top: "50%", right: 30, height: 12, width: `${strike * 860}px`, background: C.bad, borderRadius: 6, rotate: "-3deg" }} />
        </div>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 9. «فاضل سبعة… ودي الساعة اللي هتفرق» … «نام.» ═════════════ */
const Last: React.FC = () => {
  const [s, e] = S5.last;
  const t = useT(s);
  const sleep = ease(t, 49.7, 0.6);
  return (
    <SceneFade t={t} from={s} to={e} inD={0.12} outD={0.35}>
      <AbsoluteFill style={{ background: "#040509" }} />
      <AbsoluteFill style={{ background: "linear-gradient(180deg, #0B1230, #05060C)", opacity: sleep }} />
      {Array.from({ length: 50 }).map((_, i) => (
        <div key={i} style={{ position: "absolute", left: `${(i * 41) % 100}%`, top: `${(i * 67) % 100}%`, width: 4, height: 4, borderRadius: 4, background: "white", opacity: sleep * (0.2 + 0.6 * Math.abs(Math.sin(t * 1.3 + i))) }} />
      ))}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 300 }}>
        <Rtl style={{ fontSize: 78, fontWeight: 700, opacity: ease(t, 48.3, 0.3) * (1 - sleep) }}>ودي الساعة اللي هتفرق…</Rtl>
      </AbsoluteFill>
      <Center>
        <Rtl style={{ textAlign: "center", opacity: sleep }}>
          <div style={{ display: "inline-block", scale: interpolate(sleep, [0, 1], [0.6, 1]), translate: `0px ${Math.sin(t * 1.6) * 8}px` }}>
            <Icon name="moon" size={230} color={C.hl} />
          </div>
          <div style={{ fontSize: 260, fontWeight: 700, lineHeight: 1.15, textShadow: `0 0 80px ${C.brandLight}88` }}>نام.</div>
          <div style={{ fontSize: 64, color: C.muted, marginTop: 50, opacity: ease(t, 50.36, 0.35) }}>أيوه… ٧ ساعات.</div>
        </Rtl>
      </Center>
    </SceneFade>
  );
};

/* ═════════════ 10. Why sleep ═════════════ */
const Sleep: React.FC = () => {
  const [s, e] = S5.sleep;
  const t = useT(s);
  const nodes = [[0, -150], [130, -60], [110, 110], [-120, 100], [-140, -70], [10, 20]];
  const link = ease(t, 51.7, 1.4);
  const jitter = t > 55.3 ? Math.sin(t * 40) * 6 : 0;
  return (
    <SceneFade t={t} from={s} to={e} inD={0.35}>
      <AbsoluteFill style={{ background: "linear-gradient(180deg, #0B1230, #05060C)" }} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 300 }}>
        <div style={{ position: "relative", width: 520, height: 520 }}>
          <svg width={520} height={520} viewBox="-260 -260 520 520" style={{ position: "absolute" }}>
            {nodes.map((a, i) => nodes.slice(i + 1).map((b, j) => {
              const k = clamp01(link * 1.6 - (i + j) * 0.12);
              return <line key={`${i}-${j}`} x1={a[0]} y1={a[1]} x2={a[0] + (b[0] - a[0]) * k} y2={a[1] + (b[1] - a[1]) * k} stroke={C.hl} strokeWidth={4} opacity={0.75} />;
            }))}
            {nodes.map((n, i) => <circle key={i} cx={n[0]} cy={n[1]} r={14 + Math.sin(t * 3 + i) * 3} fill={C.hl} opacity={ease(t, 51.5 + i * 0.1, 0.3)} />)}
          </svg>
          <Center><Icon name="brain" size={300} color={C.brandLight} /></Center>
        </div>
        <Rtl style={{ fontSize: 62, fontWeight: 700, textAlign: "center", lineHeight: 1.4, marginTop: 10, opacity: ease(t, 51.6, 0.4) }}>
          مخك بيثبّت كل اللي ذاكرته
          <br />
          <Marker p={ease(t, 53.56, 0.5)}><span style={{ color: ease(t, 53.56, 0.5) > 0.5 ? C.bg : C.ink }}>وإنت نايم</span></Marker>
        </Rtl>
        <Card style={{ marginTop: 60, padding: "26px 40px", display: "flex", alignItems: "center", gap: 22, opacity: ease(t, 54.35, 0.35), border: `3px solid ${C.bad}` }}>
          <div style={{ fontSize: 56 }}>☕</div>
          <div style={{ fontSize: 46, fontWeight: 700 }}>السهر للصبح =</div>
          <div style={{ fontSize: 52, fontWeight: 700, color: C.bad, filter: `blur(${2 + Math.abs(jitter) * 0.5}px)`, translate: `${jitter}px 0px` }}>لجنة مشوّشة</div>
        </Card>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 11. The plan to save + CTA ═════════════ */
const Plan: React.FC = () => {
  const [s, e] = S5.plan;
  const t = useT(s);
  const cta = ease(t, 58.8, 0.4);
  const q = "فاضلّي كام ساعة؟";
  const typed = Math.round(interpolate(t, [60.35, 61.1], [0, q.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  return (
    <SceneFade t={t} from={s} to={e} outD={0.15}>
      <Background intensity={1.1} />
      <Center style={{ opacity: 1 - cta, scale: interpolate(cta, [0, 1], [1, 0.9]) }}>
        <Rtl style={{ fontSize: 62, fontWeight: 700, marginBottom: 26, textAlign: "center" }}>خطة الـ ٢٤ ساعة</Rtl>
        <PlanRows t={t} reveal={1} appearAt={56.9} spread={0.15} showDur />
        <Rtl style={{ marginTop: 30, fontSize: 52, fontWeight: 700, color: C.bg, background: C.hl, padding: "14px 40px", borderRadius: 999, rotate: "-3deg", scale: pop(t, 57.9, 9), opacity: t > 57.9 ? 1 : 0 }}>احفظها لليلة امتحانك 🔖</Rtl>
      </Center>
      <Center style={{ opacity: cta }}>
        <Rtl style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
          <Logo size={280} style={{ scale: pop(t, 58.9, 10), translate: `0px ${Math.sin(t * 2.4) * 8}px` }} />
          <div style={{ fontSize: 130, fontWeight: 700, marginTop: 6 }}>توقّع</div>
          <div style={{ marginTop: 44, width: 880, display: "flex", alignItems: "center", gap: 20, background: C.card2, border: `3px solid ${C.brandLight}`, borderRadius: 999, padding: "22px 26px 22px 40px", boxSizing: "border-box", opacity: ease(t, 59.6, 0.3) }}>
            <div style={{ flex: 1, fontSize: 52, fontFamily: BODY, textAlign: "right" }}>
              {q.slice(0, typed)}
              <span style={{ opacity: typed < q.length ? Math.floor(t * 3) % 2 : 0 }}>▍</span>
            </div>
            <div style={{ width: 96, height: 96, borderRadius: 48, background: typed >= q.length ? C.hl : C.brand, display: "grid", placeItems: "center", scale: typed >= q.length ? 1 + Math.max(0, Math.sin((t - 61.1) * 8)) * 0.1 : 1 }}>
              <Icon name="send" size={50} color={typed >= q.length ? C.bg : C.ink} />
            </div>
          </div>
          <div style={{ marginTop: 26, fontSize: 46, fontWeight: 700, color: C.hl, opacity: ease(t, 61.34, 0.3) }}>خطتك بالدقيقة… من ملفاتك إنت</div>
          <div style={{ marginTop: 18, fontSize: 40, color: C.muted, fontFamily: BODY, direction: "ltr" }}>tawaqqa.gaddedhaeg.com</div>
        </Rtl>
      </Center>
    </SceneFade>
  );
};

/* ═════════════ 12. One-word comment question → back to the first frame (loop) ═════════════ */
const Comment: React.FC = () => {
  const [s, e] = S5.comment;
  const t = useT(s);
  const loop = ease(t, VOICE5 + 0.7, 0.25);
  return (
    <SceneFade t={t} from={s} to={e + 1} inD={0.2}>
      <Background intensity={0.8} />
      <Center style={{ opacity: 1 - loop }}>
        <Rtl style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 34 }}>
          <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.3, scale: pop(t, 63.5, 11) }}>امتحانك الجاي<br />بعد كام يوم؟</div>
          <div style={{ display: "flex", alignItems: "center", gap: 18, background: C.card2, border: `3px solid ${C.hl}`, borderRadius: 30, padding: "22px 34px", fontSize: 50, opacity: ease(t, 64.4, 0.3) }}>
            💬 <span style={{ fontWeight: 700 }}>اكتب الرقم بس</span> 👇
          </div>
        </Rtl>
      </Center>
      {/* the last frames match the first, so the Reel loops seamlessly */}
      <AbsoluteFill style={{ opacity: loop }}>
        <HookLook t={0} />
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
          <div style={{ translate: "0px -300px" }}><Digits s={24 * 3600} size={170} color={C.ink} /></div>
        </AbsoluteFill>
      </AbsoluteFill>
    </SceneFade>
  );
};

const scene = (k: keyof typeof S5) => ({ from: f(S5[k][0]), durationInFrames: f(S5[k][1]) - f(S5[k][0]) });
const sfx = (sec: number) => f(Math.max(0, sec));

export const Ep5: React.FC = () => {
  const t = useAbs();
  // Tension bed: heartbeat + clock grow louder until «ودي الساعة اللي هتفرق», then silence for «نام.».
  const bed = interpolate(t, [0, 35, 48.3], [0.35, 0.55, 0.95], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <Sequence name="Hook" {...scene("hook")}><Hook /></Sequence>
      <Sequence name="Trap" {...scene("trap")}><Trap /></Sequence>
      <Sequence name="Promise" {...scene("promise")}><Promise_ /></Sequence>
      <Sequence name="24h" {...scene("h24")}><H24 /></Sequence>
      <Sequence name="22h" {...scene("h22")}><H22 /></Sequence>
      <Sequence name="18h" {...scene("h18")}><H18 /></Sequence>
      <Sequence name="12h" {...scene("h12")}><H12 /></Sequence>
      <Sequence name="8h" {...scene("h8")}><H8 /></Sequence>
      <Sequence name="7h sleep" {...scene("last")}><Last /></Sequence>
      <Sequence name="Why sleep" {...scene("sleep")}><Sleep /></Sequence>
      <Sequence name="Plan + CTA" {...scene("plan")}><Plan /></Sequence>
      <Sequence name="Comment" {...scene("comment")}><Comment /></Sequence>

      <Hud />
      <Captions lines={L5} />
      <Grain />

      <Audio src={staticFile("ep5-voice.mp3")} />

      <Sequence name="sfx heartbeat" from={0} durationInFrames={sfx(49.6)}><Audio src={staticFile("sfx/heart.wav")} loop volume={bed * 0.8} /></Sequence>
      <Sequence name="sfx clock" from={0} durationInFrames={sfx(49.6)}><Audio src={staticFile("sfx/clock.wav")} loop volume={bed * 0.45} /></Sequence>
      <Sequence name="sfx boom hook" from={0}><Audio src={staticFile("sfx/boom.wav")} volume={0.9} /></Sequence>
      <Sequence name="sfx chip" from={sfx(1.74)}><Audio src={staticFile("sfx/pop.wav")} volume={0.6} /></Sequence>
      <Sequence name="sfx zero" from={sfx(3.6)}><Audio src={staticFile("sfx/wrong.wav")} volume={0.35} /></Sequence>
      <Sequence name="sfx half" from={sfx(6.5)}><Audio src={staticFile("sfx/alert.wav")} volume={0.45} /></Sequence>
      <Sequence name="sfx share" from={sfx(12.0)}><Audio src={staticFile("sfx/pop.wav")} volume={0.5} /></Sequence>
      {[14.7, 19.9, 27.25, 35.45, 44.2].map((s) => (
        <Sequence key={s} name={`sfx whoosh ${s}`} from={sfx(s)}><Audio src={staticFile("sfx/whoosh.wav")} volume={0.5} /></Sequence>
      ))}
      {[17.7, 18.05, 18.4, 18.75].map((s) => (
        <Sequence key={s} name={`sfx pop list ${s}`} from={sfx(s)}><Audio src={staticFile("sfx/pop.wav")} volume={0.35} /></Sequence>
      ))}
      <Sequence name="sfx repeat" from={sfx(23.5)}><Audio src={staticFile("sfx/ding.wav")} volume={0.35} /></Sequence>
      <Sequence name="sfx start here" from={sfx(25.03)}><Audio src={staticFile("sfx/ding.wav")} volume={0.4} /></Sequence>
      <Sequence name="sfx wrong" from={sfx(32.4)}><Audio src={staticFile("sfx/wrong.wav")} volume={0.5} /></Sequence>
      <Sequence name="sfx right" from={sfx(34.1)}><Audio src={staticFile("sfx/ding.wav")} volume={0.4} /></Sequence>
      <Sequence name="sfx no" from={sfx(40.16)}><Audio src={staticFile("sfx/boom.wav")} volume={0.45} /></Sequence>
      <Sequence name="sfx exam" from={sfx(41.86)}><Audio src={staticFile("sfx/shutter.wav")} volume={0.4} /></Sequence>
      <Sequence name="sfx score" from={sfx(43.06)}><Audio src={staticFile("sfx/ding.wav")} volume={0.4} /></Sequence>
      <Sequence name="sfx riser" from={sfx(46.6)}><Audio src={staticFile("sfx/riser.wav")} volume={0.6} /></Sequence>
      <Sequence name="sfx chime sleep" from={sfx(49.7)}><Audio src={staticFile("sfx/chime.wav")} volume={0.45} /></Sequence>
      <Sequence name="sfx pad sleep" from={sfx(49.7)} durationInFrames={sfx(7)}><Audio src={staticFile("sfx/pad.wav")} volume={0.28} /></Sequence>
      <Sequence name="sfx save" from={sfx(57.9)}><Audio src={staticFile("sfx/pop.wav")} volume={0.5} /></Sequence>
      <Sequence name="sfx logo" from={sfx(58.9)}><Audio src={staticFile("sfx/intro-lock.mp3")} volume={0.4} /></Sequence>
      {[60.4, 60.6, 60.8, 61.0].map((s) => (
        <Sequence key={s} name={`sfx type ${s}`} from={sfx(s)}><Audio src={staticFile("sfx/tick.wav")} volume={0.4} /></Sequence>
      ))}
      <Sequence name="sfx comment" from={sfx(63.5)}><Audio src={staticFile("sfx/pop.wav")} volume={0.5} /></Sequence>
    </AbsoluteFill>
  );
};
