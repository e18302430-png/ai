import { Audio } from "@remotion/media";
import React from "react";
import { AbsoluteFill, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Captions } from "../Captions";
import { f, wordsOf } from "../timeline";
import { ar, Background, BODY, C, Card, Center, DISPLAY, ease, Grain, Icon, Logo, Marker, pop, Rtl, SceneFade, shake, useT } from "../ui";
import { L2, remainingAt, S2, VOICE2 } from "./timeline";

const at = (i: number, w = 0) => wordsOf(L2[i])[w].from;
const useAbs = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return frame / fps;
};
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

const PLAN: { h: string; t: string; d: string; icon: React.ComponentProps<typeof Icon>["name"] }[] = [
  { h: "١", t: "أهم النقط بالترتيب", d: "٦٠ د", icon: "pdf" },
  { h: "٢–٣", t: "امتحانات السنين اللي فاتت", d: "١٢٠ د", icon: "repeat" },
  { h: "٤", t: "اختبر نفسك", d: "٦٠ د", icon: "check" },
  { h: "٥", t: "استريح + بودكاست", d: "٦٠ د", icon: "headphones" },
  { h: "٦–٧", t: "راجع غلطاتك بس", d: "١٢٠ د", icon: "x" },
  { h: "٨", t: "نام", d: "٦٠ د", icon: "moon" },
];

/* ═════════════ HUD: the countdown that runs the whole episode ═════════════ */
const Digits: React.FC<{ s: number; size: number; color: string }> = ({ s, size, color }) => {
  const v = Math.max(0, Math.floor(s));
  const txt = (`${Math.floor(v / 3600)}:${String(Math.floor((v % 3600) / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`);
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
  if (t > 41.3) return null;
  // Hero (center) in the hook and at «والساعة الأخيرة؟», small at the top in between.
  const toTop = ease(t, 4.2, 0.6) * (1 - ease(t, 38.5, 0.45));
  const lastRed = t >= 38.5 && t < 39.94 ? 0.5 + 0.5 * Math.sin(t * 12) : 0;
  const gone = ease(t, 39.9, 0.6);
  const slam = ease(t, 0, 0.2);
  const y = interpolate(toTop, [0, 1], [-260, -700]);
  const size = interpolate(toTop, [0, 1], [190, 118]);
  const color = lastRed ? `rgb(255,${Math.round(90 + 165 * (1 - lastRed))},${Math.round(82 + 173 * (1 - lastRed))})` : C.ink;
  const filled = clamp01((8 * 3600 - remainingAt(t)) / 3600 / 8);
  const barIn = ease(t, 5.5, 0.5);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: 1 - gone, filter: `blur(${gone * 14}px)` }}>
      <div style={{ translate: `0px ${y}px`, display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={{ scale: interpolate(slam, [0, 1], [2.2, 1]) * (1 + lastRed * 0.04), translate: shake(t, 0.05, 22), textShadow: `0 0 ${40 + lastRed * 60}px ${lastRed ? C.bad : C.brandLight}66` }}>
          <Digits s={remainingAt(t)} size={size} color={color} />
        </div>
        {/* the 8-hour plan bar: the last block is the mystery */}
        <div dir="rtl" style={{ display: "flex", gap: 10, marginTop: 22, opacity: barIn * (t < 38.5 ? 1 : 0.9) }}>
          {Array.from({ length: 8 }).map((_, i) => {
            const fill = clamp01(filled * 8 - i);
            const last = i === 7;
            return (
              <div key={i} style={{ position: "relative", width: 96, height: 26, borderRadius: 13, background: "rgba(255,255,255,0.1)", overflow: "hidden", border: last ? `2px solid ${C.hl}` : "none", boxShadow: last ? `0 0 ${18 + Math.sin(t * 5) * 8}px ${C.hl}88` : "none" }}>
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
const Hook: React.FC = () => {
  const [s, e] = S2.hook;
  const t = useT(s);
  const pulse = 0.5 + 0.5 * Math.sin(t * 7.4);
  return (
    <SceneFade t={t} from={s} to={e} inD={0.01}>
      <AbsoluteFill style={{ background: "#06070B" }} />
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 42%, ${C.bad}${Math.round(30 + pulse * 40).toString(16)}, transparent 60%)` }} />
      <Center style={{ paddingTop: 160 }}>
        <Rtl style={{ textAlign: "center" }}>
          <div style={{ fontSize: 96, fontWeight: 700, opacity: ease(t, 0.15, 0.25), translate: `0px ${(1 - ease(t, 0.15, 0.3)) * 30}px` }}>معاك ٨ ساعات.</div>
          <div style={{ marginTop: 50, display: "inline-flex", alignItems: "center", gap: 18, fontSize: 52, fontWeight: 700, background: C.card2, border: `3px solid ${C.bad}`, padding: "14px 36px", borderRadius: 999, scale: pop(t, 1.55, 11), opacity: t > 1.55 ? 1 : 0 }}>
            <Icon name="alarm" size={58} color={C.bad} /> الامتحان ٩ الصبح
          </div>
          <div style={{ marginTop: 40, display: "flex", alignItems: "center", justifyContent: "center", gap: 24, opacity: ease(t, 2.7, 0.3), translate: shake(t, 3.5, 12) }}>
            <div style={{ position: "relative" }}>
              <Icon name="book" size={120} color={C.muted} />
              <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", scale: pop(t, 3.45, 8), opacity: t > 3.45 ? 1 : 0 }}><Icon name="x" size={130} color={C.bad} /></div>
            </div>
            <div style={{ fontSize: 60, fontWeight: 700, color: C.muted }}>الكتاب لسه مقفول</div>
          </div>
        </Rtl>
      </Center>
    </SceneFade>
  );
};

/* ═════════════ 2. PROMISE: the plan, with a mystery last hour ═════════════ */
const PlanRows: React.FC<{ t: number; reveal: number; appearAt: number; spread?: number; highlightLast?: number; showDur?: boolean }> = ({ t, reveal, appearAt, spread = 0.22, highlightLast = 0, showDur }) => (
  <Card style={{ width: 920, padding: "26px 36px", boxSizing: "border-box" }}>
    {PLAN.map((p, i) => {
      const a = ease(t, appearAt + i * spread, 0.3);
      const last = i === PLAN.length - 1;
      const hidden = last ? 1 - reveal : clamp01(1 - reveal * 1.5);
      return (
        <div key={p.h} style={{ display: "flex", alignItems: "center", gap: 22, padding: "16px 0", borderTop: i ? `2px solid ${C.line}` : "none", opacity: a, translate: `${(1 - a) * -50}px 0px`, scale: last ? 1 + highlightLast * 0.06 : 1 }}>
          <div style={{ width: 170, flex: "none", fontSize: 30, whiteSpace: "nowrap", fontWeight: 700, color: last ? C.hl : C.brandLight, fontFamily: DISPLAY }}>الساعة {p.h}</div>
          <Icon name={last && hidden > 0.5 ? "lock" : p.icon} size={46} color={last ? C.hl : C.ink} />
          <div style={{ flex: 1, fontSize: 40, fontWeight: 700, filter: `blur(${hidden * 12}px)`, color: last ? C.hl : C.ink }}>{last && hidden > 0.5 ? "؟؟؟؟" : p.t}</div>
          {showDur && <div style={{ fontSize: 30, color: C.muted }}>{p.d}</div>}
          {last && highlightLast > 0 && <div style={{ fontSize: 30, fontWeight: 700, color: C.bg, background: C.hl, padding: "4px 16px", borderRadius: 999, opacity: highlightLast }}>هتفرق</div>}
        </div>
      );
    })}
  </Card>
);

const Promise_: React.FC = () => {
  const [s, e] = S2.promise;
  const t = useT(s);
  const zoom = ease(t, 7.2, 0.6);
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background intensity={0.7} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 470 }}>
        <Rtl style={{ fontSize: 110, fontWeight: 700, color: C.brandLight, opacity: Math.min(ease(t, 4.6, 0.25), 1 - ease(t, 5.4, 0.3) * 0.75), scale: pop(t, 4.6, 12) }}>متقلقش.</Rtl>
      </AbsoluteFill>
      <Center style={{ paddingTop: 300 }}>
        <div style={{ scale: interpolate(zoom, [0, 1], [1, 1.04]) }}>
          <PlanRows t={t} reveal={0} appearAt={5.6} highlightLast={ease(t, 8.95, 0.3)} />
        </div>
      </Center>
    </SceneFade>
  );
};

/* ═════════════ 3. HOUR 1: key points, ranked ═════════════ */
const H1: React.FC = () => {
  const [s, e] = S2.h1;
  const t = useT(s);
  const pts = ["تعريف الإنزيم ووظيفته", "الفرق بين النوعين", "مراحل التفاعل (الرسمة)", "العوامل اللي بتأثر عليه"];
  const up = ease(t, 16.05, 0.4); // «فوق»: the doctor's repeated point climbs to #1
  const order = (i: number) => (i === 2 ? interpolate(up, [0, 1], [2, 0]) : i < 2 ? i + up : i);
  const filesIn = (k: number) => ease(t, 11.3 + k * 0.35, 0.45);
  return (
    <SceneFade t={t} from={s} to={e} outD={0.12}>
      <Background />
      <Chapter t={t} from={10.3} label="الساعة ١" />
      {/* files dropping in */}
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 600, opacity: 1 - ease(t, 12.8, 0.3) }}>
        <Rtl style={{ display: "flex", gap: 26 }}>
          {["محاضرة ١", "محاضرة ٢", "محاضرة ٣"].map((n, k) => (
            <div key={n} style={{ width: 240, height: 300, borderRadius: 26, background: C.card2, border: `2px solid ${C.line}`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14, translate: `0px ${(1 - filesIn(k)) * -700}px`, rotate: `${(k - 1) * 5 * (1 - filesIn(k))}deg` }}>
              <Icon name="pdf" size={100} color="#FF6B6B" />
              <div style={{ fontSize: 36, fontWeight: 700 }}>{n}</div>
            </div>
          ))}
        </Rtl>
        <Rtl style={{ marginTop: 40, display: "flex", alignItems: "center", gap: 18, fontSize: 48, fontWeight: 700, opacity: ease(t, 12.2, 0.3) }}>
          <Logo size={80} /> توقّع بيقرا…
        </Rtl>
      </AbsoluteFill>
      {/* ranked list */}
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 600, opacity: ease(t, 12.9, 0.35) }}>
        <Rtl style={{ fontSize: 60, fontWeight: 700, marginBottom: 30 }}>أهم النقط — بالترتيب</Rtl>
        <div style={{ position: "relative", width: 920, height: 4 * 150 }}>
          {pts.map((p, i) => {
            const star = i === 2;
            const a = ease(t, 13.1 + i * 0.3, 0.3);
            return (
              <div key={p} dir="rtl" style={{ position: "absolute", left: 0, right: 0, top: order(i) * 150, height: 128, display: "flex", alignItems: "center", gap: 22, padding: "0 30px", borderRadius: 30, background: star && t > 15.1 ? `${C.hl}22` : C.card, border: `3px solid ${star && t > 15.1 ? C.hl : C.line}`, opacity: a, fontFamily: BODY, zIndex: star ? 2 : 1, scale: star ? 1 + Math.sin(Math.PI * up) * 0.06 : 1 }}>
                <div style={{ width: 70, height: 70, borderRadius: 20, background: star && up > 0.5 ? C.hl : C.brand, color: star && up > 0.5 ? C.bg : C.ink, display: "grid", placeItems: "center", fontSize: 40, fontWeight: 700, flex: "none" }}>{ar(Math.round(order(i)) + 1)}</div>
                <div style={{ flex: 1, fontSize: 42, fontWeight: 700 }}>{p}</div>
                {star && <div style={{ fontSize: 30, fontWeight: 700, color: C.bg, background: C.hl, padding: "6px 18px", borderRadius: 999, opacity: ease(t, 15.15, 0.3), scale: pop(t, 15.15, 9) }}>الدكتور قالها ٣ مرات</div>}
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 4. HOURS 2–3: past exams repeat ═════════════ */
const H23: React.FC = () => {
  const [s, e] = S2.h23;
  const t = useT(s);
  const years = ["٢٠٢٢", "٢٠٢٣", "٢٠٢٤"];
  const solved = 20.15;
  const rep = at(15, 2);
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background tint="#2C7A63" intensity={0.8} />
      <Chapter t={t} from={17.05} label="الساعة ٢–٣" />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 600 }}>
        <div dir="rtl" style={{ display: "flex", gap: 28 }}>
          {years.map((y, i) => {
            const p = pop(t, 18.4 + i * 0.25, 13);
            return (
              <div key={y} style={{ position: "relative", width: 290, height: 420, background: "#F3EFE4", borderRadius: 22, padding: 26, boxSizing: "border-box", boxShadow: "0 30px 70px rgba(0,0,0,.5)", translate: `0px ${(1 - p) * 900}px`, rotate: `${(i - 1) * 3}deg` }}>
                <Rtl style={{ color: "#1A1D27", fontSize: 32, fontWeight: 700, marginBottom: 24 }}>امتحان {y}</Rtl>
                {[0, 1, 2, 3, 4].map((r) => {
                  const hl = r === (i === 1 ? 1 : i === 2 ? 3 : 2) ? ease(t, rep + i * 0.15, 0.4) : 0;
                  return (
                    <div key={r} style={{ position: "relative", height: 18, borderRadius: 9, marginBottom: 40, background: "#D6D0C0", width: `${90 - ((r + i) % 3) * 15}%` }}>
                      <div style={{ position: "absolute", inset: -9, borderRadius: 14, background: C.hl, opacity: hl, width: `${hl * 108}%` }} />
                    </div>
                  );
                })}
                <div dir="rtl" style={{ position: "absolute", bottom: 22, left: 22, opacity: t > solved + i * 0.2 ? 1 : 0, scale: interpolate(pop(t, solved + i * 0.2, 9), [0, 1], [2, 1]), rotate: "-10deg", border: `5px solid ${C.ok}`, color: C.ok, borderRadius: 14, padding: "4px 14px", fontSize: 30, fontWeight: 700, fontFamily: DISPLAY }}>اتحلّ ✓</div>
              </div>
            );
          })}
        </div>
        <Rtl style={{ marginTop: 70, display: "flex", alignItems: "center", gap: 20, background: C.hl, color: C.bg, fontSize: 56, fontWeight: 700, padding: "20px 44px", borderRadius: 999, scale: pop(t, rep + 0.5, 9), opacity: t > rep + 0.5 ? 1 : 0 }}>
          <Icon name="repeat" size={62} color={C.bg} /> السؤال ده بيتكرر كل سنة
        </Rtl>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 5. HOUR 4: quiz, a mistake, explained simpler ═════════════ */
const H4: React.FC = () => {
  const [s, e] = S2.h4;
  const t = useT(s);
  const wrongAt = 27.3;
  const fixAt = 28.2;
  const opts = ["صفر°", "٣٧°", "١٠٠°"];
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background />
      <Chapter t={t} from={23.6} label="الساعة ٤" />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 560 }}>
        <Card style={{ width: 920, padding: "34px 44px", boxSizing: "border-box", scale: pop(t, 24.5, 14), translate: shake(t, wrongAt, 14) }}>
          <div style={{ fontSize: 34, color: C.muted, marginBottom: 14 }}>من محاضرتك إنت · سؤال ٤</div>
          <div style={{ fontSize: 46, fontWeight: 700, fontFamily: DISPLAY, lineHeight: 1.35, marginBottom: 24 }}>الإنزيم بيشتغل أحسن في درجة حرارة…؟</div>
          {opts.map((o, i) => {
            const wrong = i === 2 && t >= wrongAt;
            const right = i === 1 && t >= fixAt + 0.6;
            return (
              <div key={o} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 42, padding: "14px 30px", marginBottom: 14, borderRadius: 24, border: `3px solid ${wrong ? C.bad : right ? C.ok : C.line}`, background: wrong ? `${C.bad}26` : right ? `${C.ok}26` : C.card, opacity: ease(t, 25.6 + i * 0.2, 0.3) }}>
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

/* ═════════════ 6. HOUR 5: rest + podcast ═════════════ */
const H5: React.FC = () => {
  const [s, e] = S2.h5;
  const t = useT(s);
  const breathe = 1 + Math.sin(t * 2.2) * 0.06;
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background tint="#1F8A8A" intensity={0.8} />
      <Chapter t={t} from={30.15} label="الساعة ٥" color="#5FD3C6" />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 640 }}>
        <div style={{ width: 380, height: 380, borderRadius: "50%", background: "radial-gradient(circle, #5FD3C655, transparent 70%)", display: "grid", placeItems: "center", scale: breathe }}>
          <Icon name="headphones" size={200} color={C.ink} />
        </div>
        <Rtl style={{ fontSize: 92, fontWeight: 700, marginTop: 10, opacity: ease(t, 31.2, 0.3), scale: pop(t, 31.2, 12) }}>استريح 😌</Rtl>
        <div style={{ display: "flex", alignItems: "center", gap: 9, height: 140, marginTop: 30, opacity: ease(t, 32.0, 0.3) }}>
          {Array.from({ length: 30 }).map((_, i) => (
            <div key={i} style={{ width: 13, borderRadius: 7, height: 140 * (0.2 + 0.8 * Math.abs(Math.sin(t * 4.6 + i * 0.6) * Math.cos(t * 1.7 + i * 0.3))), background: "#5FD3C6" }} />
          ))}
        </div>
        <Rtl style={{ marginTop: 30, fontSize: 50, color: C.ink, opacity: ease(t, 33.45, 0.3) }}>المحاضرة بودكاست… وإنت بتاكل 🍽️</Rtl>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 7. HOURS 6–7: only your mistakes ═════════════ */
const H67: React.FC = () => {
  const [s, e] = S2.h67;
  const t = useT(s);
  const strike = ease(t, 37.5, 0.4);
  const mistakes = ["حرارة الإنزيم", "مراحل التفاعل", "سؤال الجدول"];
  return (
    <SceneFade t={t} from={s} to={e} outD={0.12}>
      <Background />
      <Chapter t={t} from={34.4} label="الساعة ٦–٧" />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 600 }}>
        <Card style={{ width: 920, padding: "34px 40px", boxSizing: "border-box", border: `3px solid ${C.ok}`, opacity: ease(t, 35.8, 0.35), scale: pop(t, 35.8, 13) }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 46, fontWeight: 700, color: C.ok, marginBottom: 16 }}><Icon name="check" size={52} color={C.ok} /> اللي غلطت فيه بس</div>
          {mistakes.map((m, i) => (
            <div key={m} style={{ fontSize: 40, padding: "12px 0", opacity: ease(t, 36.3 + i * 0.25, 0.3) }}>
              <Marker p={ease(t, 36.4 + i * 0.25, 0.4)}><span style={{ color: ease(t, 36.4 + i * 0.25, 0.4) > 0.5 ? C.bg : C.ink, fontWeight: 700 }}>{m}</span></Marker>
            </div>
          ))}
        </Card>
        <div style={{ position: "relative", marginTop: 40, opacity: ease(t, 37.4, 0.25) }}>
          <Card style={{ width: 920, padding: "30px 40px", boxSizing: "border-box", opacity: 1 - strike * 0.5 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 46, fontWeight: 700, color: C.muted }}><Icon name="book" size={56} color={C.muted} /> المنهج كله · ٢٠٠ صفحة</div>
          </Card>
          <div style={{ position: "absolute", top: "50%", right: 30, height: 12, width: `${strike * 860}px`, background: C.bad, borderRadius: 6, rotate: "-3deg" }} />
        </div>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 8. «والساعة الأخيرة؟» … «نام.» ═════════════ */
const Last: React.FC = () => {
  const [s, e] = S2.last;
  const t = useT(s);
  const sleep = ease(t, 39.94, 0.7);
  return (
    <SceneFade t={t} from={s} to={e} inD={0.12} outD={0.35}>
      <AbsoluteFill style={{ background: "#040509" }} />
      <AbsoluteFill style={{ background: "linear-gradient(180deg, #0B1230, #05060C)", opacity: sleep }} />
      {Array.from({ length: 50 }).map((_, i) => (
        <div key={i} style={{ position: "absolute", left: `${(i * 41) % 100}%`, top: `${(i * 67) % 100}%`, width: 4, height: 4, borderRadius: 4, background: "white", opacity: sleep * (0.2 + 0.6 * Math.abs(Math.sin(t * 1.3 + i))) }} />
      ))}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 340 }}>
        <Rtl style={{ fontSize: 84, fontWeight: 700, opacity: ease(t, 38.62, 0.3) * (1 - sleep) }}>والساعة الأخيرة؟</Rtl>
      </AbsoluteFill>
      <Center>
        <Rtl style={{ textAlign: "center", opacity: sleep }}>
          <div style={{ display: "inline-block", scale: interpolate(sleep, [0, 1], [0.6, 1]), translate: `0px ${Math.sin(t * 1.6) * 8}px` }}>
            <Icon name="moon" size={230} color={C.hl} />
          </div>
          <div style={{ fontSize: 260, fontWeight: 700, lineHeight: 1.15, textShadow: `0 0 80px ${C.brandLight}88`, letterSpacing: 0 }}>نام.</div>
          <div style={{ fontSize: 64, color: C.muted, marginTop: 10, opacity: ease(t, 40.8, 0.4) }}>أيوه… نام.</div>
        </Rtl>
      </Center>
    </SceneFade>
  );
};

/* ═════════════ 9. Why sleep ═════════════ */
const Sleep: React.FC = () => {
  const [s, e] = S2.sleep;
  const t = useT(s);
  const nodes = [[0, -150], [130, -60], [110, 110], [-120, 100], [-140, -70], [10, 20]];
  const link = ease(t, 42.4, 1.4);
  const jitter = t > 44.6 ? Math.sin(t * 40) * 6 : 0;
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
            {nodes.map((n, i) => <circle key={i} cx={n[0]} cy={n[1]} r={14 + Math.sin(t * 3 + i) * 3} fill={C.hl} opacity={ease(t, 42.2 + i * 0.1, 0.3)} />)}
          </svg>
          <Center><Icon name="brain" size={300} color={`${C.brandLight}`} /></Center>
        </div>
        <Rtl style={{ fontSize: 64, fontWeight: 700, textAlign: "center", lineHeight: 1.4, marginTop: 10, opacity: ease(t, 42.3, 0.4) }}>
          مخك بيثبّت اللي ذاكرته
          <br />
          <Marker p={ease(t, 43.2, 0.5)}><span style={{ color: ease(t, 43.2, 0.5) > 0.5 ? C.bg : C.ink }}>وإنت نايم</span></Marker>
        </Rtl>
        <Card style={{ marginTop: 60, padding: "26px 40px", display: "flex", alignItems: "center", gap: 22, opacity: ease(t, 44.45, 0.35), border: `3px solid ${C.bad}` }}>
          <div style={{ fontSize: 56 }}>☕</div>
          <div style={{ fontSize: 46, fontWeight: 700 }}>السهر للصبح =</div>
          <div style={{ fontSize: 52, fontWeight: 700, color: C.bad, filter: `blur(${2 + Math.abs(jitter) * 0.5}px)`, translate: `${jitter}px 0px` }}>مشوّش</div>
        </Card>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ═════════════ 10. The full plan + CTA ═════════════ */
const Plan: React.FC = () => {
  const [s, e] = S2.plan;
  const t = useT(s);
  const cta = ease(t, 50.85, 0.4);
  const q = "فاضلّي كام ساعة؟";
  const typed = Math.round(interpolate(t, [52.7, 53.5], [0, q.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  return (
    <SceneFade t={t} from={s} to={e} outD={0.15}>
      <Background intensity={1.1} />
      <Center style={{ opacity: 1 - cta, scale: interpolate(cta, [0, 1], [1, 0.9]) }}>
        <Rtl style={{ fontSize: 66, fontWeight: 700, marginBottom: 30, textAlign: "center" }}>خطتك بالدقيقة</Rtl>
        <PlanRows t={t} reveal={1} appearAt={47.4} spread={0.18} showDur />
        <Rtl style={{ marginTop: 34, fontSize: 52, fontWeight: 700, color: C.bg, background: C.hl, padding: "14px 40px", borderRadius: 999, rotate: "-3deg", scale: pop(t, 49.5, 9), opacity: t > 49.5 ? 1 : 0 }}>من ملفاتك إنت</Rtl>
      </Center>
      <Center style={{ opacity: cta }}>
        <Rtl style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
          <Logo size={300} style={{ scale: pop(t, 50.9, 10), translate: `0px ${Math.sin(t * 2.4) * 8}px` }} />
          <div style={{ fontSize: 140, fontWeight: 700, marginTop: 6 }}>توقّع</div>
          <div style={{ marginTop: 50, width: 880, display: "flex", alignItems: "center", gap: 20, background: C.card2, border: `3px solid ${C.brandLight}`, borderRadius: 999, padding: "22px 26px 22px 40px", boxSizing: "border-box", opacity: ease(t, 51.9, 0.3) }}>
            <div style={{ flex: 1, fontSize: 52, fontFamily: BODY, textAlign: "right" }}>
              {q.slice(0, typed)}
              <span style={{ opacity: typed < q.length ? (Math.floor(t * 3) % 2) : 0 }}>▍</span>
            </div>
            <div style={{ width: 96, height: 96, borderRadius: 48, background: typed >= q.length ? C.hl : C.brand, display: "grid", placeItems: "center", scale: typed >= q.length ? 1 + Math.max(0, Math.sin((t - 53.5) * 8)) * 0.1 : 1 }}>
              <Icon name="send" size={50} color={typed >= q.length ? C.bg : C.ink} />
            </div>
          </div>
          <div style={{ marginTop: 30, fontSize: 44, color: C.muted, fontFamily: BODY, direction: "ltr" }}>tawaqqa.gaddedhaeg.com</div>
        </Rtl>
      </Center>
    </SceneFade>
  );
};

/* ═════════════ 11. Teaser for episode 3 ═════════════ */
const Teaser: React.FC = () => {
  const [s, e] = S2.teaser;
  const t = useT(s);
  const lens = interpolate(t, [54.9, 57.0], [-260, 260], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const end = ease(t, 57.15, 0.3);
  return (
    <SceneFade t={t} from={s} to={e + 1} inD={0.2}>
      <AbsoluteFill style={{ background: "#05060A" }} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 330, opacity: 1 - end }}>
        <Rtl style={{ fontSize: 76, fontWeight: 700, color: C.muted, opacity: ease(t, 53.95, 0.3) }}>الحلقة الجاية…</Rtl>
        <div style={{ position: "relative", marginTop: 60, width: 760, height: 900, background: "#F3EFE4", borderRadius: 26, padding: 50, boxSizing: "border-box", rotate: "-2deg", opacity: ease(t, 54.85, 0.35), overflow: "hidden" }}>
          <Rtl style={{ color: "#1A1D27", fontSize: 44, fontWeight: 700 }}>امتحان آخر السنة</Rtl>
          <Rtl style={{ color: "#1A1D27", fontSize: 40, marginTop: 40, fontWeight: 700, filter: "blur(9px)" }}>س١: اشرح بالتفصيل دور … في …</Rtl>
          {[0, 1, 2, 3, 4, 5].map((r) => <div key={r} style={{ height: 20, borderRadius: 10, background: "#D6D0C0", marginTop: 50, width: `${85 - (r % 3) * 15}%`, filter: "blur(3px)" }} />)}
          <div style={{ position: "absolute", left: "50%", top: 300, width: 300, height: 300, marginLeft: -150 + lens, borderRadius: "50%", border: `10px solid ${C.hl}`, boxShadow: `0 0 0 2000px rgba(0,0,0,0.35)`, display: "grid", placeItems: "center", fontSize: 160, fontWeight: 700, color: C.bad, fontFamily: DISPLAY }}>؟</div>
        </div>
      </AbsoluteFill>
      <Center style={{ opacity: end }}>
        <Rtl style={{ textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center" }}>
          <Logo size={140} />
          <div style={{ fontSize: 60, color: C.muted, marginTop: 20 }}>ذاكر صح</div>
          <div style={{ fontSize: 110, fontWeight: 700, marginTop: 6, scale: pop(t, 57.2, 10) }}>الحلقة ٣</div>
          <div style={{ fontSize: 56, color: C.hl, marginTop: 10, fontWeight: 700 }}>قريبًا… تابعنا 🔔</div>
        </Rtl>
      </Center>
    </SceneFade>
  );
};

const scene = (k: keyof typeof S2) => ({ from: f(S2[k][0]), durationInFrames: f(S2[k][1]) - f(S2[k][0]) });
const sfx = (sec: number) => f(Math.max(0, sec));

export const Ep2: React.FC = () => {
  const t = useAbs();
  // Tension bed: heartbeat + clock grow louder until «والساعة الأخيرة؟», then total silence.
  const bed = interpolate(t, [0, 30, 38.3], [0.35, 0.55, 0.95], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <Sequence name="Hook" {...scene("hook")}><Hook /></Sequence>
      <Sequence name="Promise" {...scene("promise")}><Promise_ /></Sequence>
      <Sequence name="Hour 1" {...scene("h1")}><H1 /></Sequence>
      <Sequence name="Hours 2-3" {...scene("h23")}><H23 /></Sequence>
      <Sequence name="Hour 4" {...scene("h4")}><H4 /></Sequence>
      <Sequence name="Hour 5" {...scene("h5")}><H5 /></Sequence>
      <Sequence name="Hours 6-7" {...scene("h67")}><H67 /></Sequence>
      <Sequence name="Last hour" {...scene("last")}><Last /></Sequence>
      <Sequence name="Why sleep" {...scene("sleep")}><Sleep /></Sequence>
      <Sequence name="Plan + CTA" {...scene("plan")}><Plan /></Sequence>
      <Sequence name="Teaser" {...scene("teaser")}><Teaser /></Sequence>

      <Hud />
      <Captions lines={L2} />
      <Grain />

      <Audio src={staticFile("ep2-voice.mp3")} />

      {/* tension bed */}
      <Sequence name="sfx heartbeat" from={0} durationInFrames={sfx(38.55)}><Audio src={staticFile("sfx/heart.wav")} loop volume={bed * 0.8} /></Sequence>
      <Sequence name="sfx clock" from={0} durationInFrames={sfx(38.55)}><Audio src={staticFile("sfx/clock.wav")} loop volume={bed * 0.45} /></Sequence>
      {/* hits */}
      <Sequence name="sfx boom hook" from={0}><Audio src={staticFile("sfx/boom.wav")} volume={0.9} /></Sequence>
      <Sequence name="sfx alarm chip" from={sfx(1.55)}><Audio src={staticFile("sfx/pop.wav")} volume={0.6} /></Sequence>
      <Sequence name="sfx book x" from={sfx(3.45)}><Audio src={staticFile("sfx/wrong.wav")} volume={0.35} /></Sequence>
      {[10.2, 17.0, 23.55, 30.1, 34.35].map((s) => (
        <Sequence key={s} name={`sfx whoosh ${s}`} from={sfx(s)}><Audio src={staticFile("sfx/whoosh.wav")} volume={0.5} /></Sequence>
      ))}
      {[13.1, 13.4, 13.7, 14.0].map((s) => (
        <Sequence key={s} name={`sfx pop list ${s}`} from={sfx(s)}><Audio src={staticFile("sfx/pop.wav")} volume={0.35} /></Sequence>
      ))}
      <Sequence name="sfx up" from={sfx(16.3)}><Audio src={staticFile("sfx/ding.wav")} volume={0.4} /></Sequence>
      <Sequence name="sfx solved" from={sfx(20.15)}><Audio src={staticFile("sfx/ding.wav")} volume={0.3} /></Sequence>
      <Sequence name="sfx wrong" from={sfx(27.3)}><Audio src={staticFile("sfx/wrong.wav")} volume={0.5} /></Sequence>
      <Sequence name="sfx right" from={sfx(28.8)}><Audio src={staticFile("sfx/ding.wav")} volume={0.4} /></Sequence>
      <Sequence name="sfx riser" from={sfx(37.65)}><Audio src={staticFile("sfx/riser.wav")} volume={0.6} /></Sequence>
      {/* «نام.»: a soft chime and a calm pad */}
      <Sequence name="sfx chime sleep" from={sfx(39.9)}><Audio src={staticFile("sfx/chime.wav")} volume={0.45} /></Sequence>
      <Sequence name="sfx pad sleep" from={sfx(39.9)} durationInFrames={sfx(9)}><Audio src={staticFile("sfx/pad.wav")} volume={0.28} /></Sequence>
      <Sequence name="sfx logo" from={sfx(50.9)}><Audio src={staticFile("sfx/intro-lock.mp3")} volume={0.4} /></Sequence>
      {[52.75, 52.95, 53.15, 53.35].map((s) => (
        <Sequence key={s} name={`sfx type ${s}`} from={sfx(s)}><Audio src={staticFile("sfx/tick.wav")} volume={0.4} /></Sequence>
      ))}
      <Sequence name="sfx teaser riser" from={sfx(54.8)}><Audio src={staticFile("sfx/riser.wav")} volume={0.45} /></Sequence>
      <Sequence name="sfx end boom" from={sfx(57.15)}><Audio src={staticFile("sfx/boom.wav")} volume={0.6} /></Sequence>
    </AbsoluteFill>
  );
};

export const EP2_SECONDS = VOICE2;
