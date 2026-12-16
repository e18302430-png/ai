import { Audio } from "@remotion/media";
import React from "react";
import { AbsoluteFill, Freeze, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Captions } from "../Captions";
import { ar, Background, BODY, C, Card, Center, DISPLAY, ease, Grain, Icon, Logo, pop, Rtl, SceneFade } from "../ui";
import { L3, TOTAL3, VOICE3 } from "./timeline";

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const useT = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return frame / fps;
};

/** Memory you still remember, as a %, across the whole video (the mother-loop gauge). */
const memoryPct = (t: number): number => {
  if (t < 2.1) return 100;
  if (t < 5.1) return interpolate(t, [2.1, 5.1], [100, 25], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  if (t < 81) return 25;
  if (t < 85.5) return interpolate(t, [81, 85.5], [25, 92], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return 92;
};

const Bar: React.FC<{ pct: number; w: number; h: number }> = ({ pct, w, h }) => (
  <div style={{ width: w, height: h, borderRadius: h, background: "rgba(255,255,255,0.12)", overflow: "hidden" }}>
    <div
      style={{
        width: `${pct}%`,
        height: "100%",
        borderRadius: h,
        background: pct < 45 ? `linear-gradient(90deg, ${C.bad}, #ff8a84)` : `linear-gradient(90deg, ${C.ok}, #7ff0bf)`,
      }}
    />
  </div>
);

/** Big opening gauge (0–6 s). */
const HeroGauge: React.FC = () => {
  const t = useT();
  const pct = memoryPct(t);
  // Cold open: full opacity from frame 0 (no slow fade-in) + a tiny pop, then fade out at 6s.
  const show = 1 - ease(t, 6.0, 0.3);
  const punch = 0.96 + 0.04 * pop(t, 0.0, 10);
  return (
    <Center style={{ opacity: show }}>
      <Rtl style={{ textAlign: "center", scale: String(punch) }}>
        <div style={{ fontFamily: BODY, fontSize: 34, color: C.muted, marginBottom: 10 }}>اللي فاكره من المنهج</div>
        <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 210, lineHeight: 1, color: pct < 45 ? C.bad : C.ink }}>
          {ar(Math.round(pct))}%
        </div>
        <div style={{ display: "flex", justifyContent: "center", marginTop: 26 }}>
          <Bar pct={pct} w={520} h={26} />
        </div>
      </Rtl>
    </Center>
  );
};

/** Compact top gauge + covered-secret pill that stays on screen as the open loop. */
const Hud: React.FC = () => {
  const t = useT();
  const pct = memoryPct(t);
  const appear = ease(t, 6.2, 0.4);
  if (t < 6.0) return null;
  const revealed = t >= 81.0;
  const flip = ease(t, 81.0, 0.35);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-start", paddingTop: 70, opacity: appear }}>
      <Rtl style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <span style={{ fontFamily: BODY, fontSize: 30, color: C.muted }}>ذاكرتك</span>
          <Bar pct={pct} w={230} h={18} />
          <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 38, color: pct < 45 ? C.bad : C.ok }}>{ar(Math.round(pct))}%</span>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            padding: "10px 22px",
            borderRadius: 999,
            border: `2px solid ${revealed ? C.hl : C.line}`,
            background: revealed ? "rgba(255,210,63,0.12)" : "rgba(255,255,255,0.05)",
          }}
        >
          <span style={{ fontFamily: BODY, fontSize: 28, color: C.muted }}>السر:</span>
          {revealed ? (
            <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 34, color: C.hl, scale: String(0.9 + 0.1 * flip) }}>الاختبار الذاتي</span>
          ) : (
            <span style={{ display: "inline-flex", gap: 6 }}>
              {[0, 1, 2, 3].map((i) => (
                <span key={i} style={{ width: 26, height: 30, borderRadius: 7, background: "#2a3346" }} />
              ))}
            </span>
          )}
        </div>
      </Rtl>
    </AbsoluteFill>
  );
};

/** A centered stage that fades in/out over [from,to]; sits above the captions. */
const Stage: React.FC<{ from: number; to: number; children: React.ReactNode }> = ({ from, to, children }) => {
  const t = useT();
  return (
    <SceneFade t={t} from={from} to={to}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 150 }}>{children}</AbsoluteFill>
    </SceneFade>
  );
};

const Tactic: React.FC<{ icon: React.ComponentProps<typeof Icon>["name"]; tag: string; title: string; tone?: string }> = ({ icon, tag, title, tone = C.brandLight }) => (
  <Card style={{ padding: "40px 46px", width: 820, display: "flex", alignItems: "center", gap: 30 }}>
    <div style={{ flex: "0 0 auto", width: 112, height: 112, borderRadius: 28, background: "rgba(255,255,255,0.06)", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <Icon name={icon} size={64} color={tone} />
    </div>
    <Rtl style={{ textAlign: "right" }}>
      <div style={{ fontFamily: BODY, fontSize: 32, color: tone, marginBottom: 8 }}>{tag}</div>
      <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 52, lineHeight: 1.3 }}>{title}</div>
    </Rtl>
  </Card>
);

/** The forgetting curve drawing itself (Ebbinghaus). */
const ForgettingCurve: React.FC<{ from: number }> = ({ from }) => {
  const t = useT();
  const p = clamp01((t - from) / 3.2);
  const W = 720, H = 300;
  const path = "M40 40 C 150 70, 170 210, 300 235 S 520 268, 690 275";
  return (
    <Card style={{ padding: 34, width: 800 }}>
      <Rtl style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6 }}>
        <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 40 }}>منحنى النسيان</span>
        <span style={{ fontFamily: BODY, fontSize: 32, color: C.hl }}>إبنجهاوس · {ar(1885)}</span>
      </Rtl>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <line x1={40} y1={40} x2={40} y2={275} stroke={C.line} strokeWidth={2} />
        <line x1={40} y1={275} x2={690} y2={275} stroke={C.line} strokeWidth={2} />
        <path d={path} fill="none" stroke={C.bad} strokeWidth={6} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />
      </svg>
      <Rtl style={{ fontFamily: BODY, fontSize: 30, color: C.muted, textAlign: "center" }}>اللي بتقرأه بينزل بسرعة… لو ماختبرتش نفسك فيه</Rtl>
    </Card>
  );
};

const StudyBadge: React.FC = () => (
  <Card style={{ padding: "38px 44px", width: 800, display: "flex", alignItems: "center", gap: 26 }}>
    <div style={{ flex: "0 0 auto", width: 104, height: 104, borderRadius: 999, background: "rgba(76,195,138,0.14)", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <Icon name="check" size={58} color={C.ok} />
    </div>
    <Rtl>
      <div style={{ fontFamily: BODY, fontSize: 32, color: C.ok, marginBottom: 6 }}>دراسة · جامعة واشنطن</div>
      <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 48, lineHeight: 1.3 }}>اللي بيختبر نفسه بيفتكر أحسن بكتير من اللي بيعيد القراية</div>
    </Rtl>
  </Card>
);

const Spacing: React.FC<{ from: number }> = ({ from }) => {
  const t = useT();
  const days = ["النهارده", "بكرة", "بعد ٣ أيام"];
  return (
    <Card style={{ padding: "40px 44px", width: 820 }}>
      <Rtl style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 48, textAlign: "center", marginBottom: 28 }}>راجعها على فترات</Rtl>
      <div style={{ display: "flex", justifyContent: "center", gap: 20 }}>
        {days.map((d, i) => {
          const on = ease(t, from + 0.3 + i * 0.5, 0.3);
          return (
            <div key={i} style={{ opacity: on, scale: String(0.9 + 0.1 * on), display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
              <div style={{ width: 150, height: 150, borderRadius: 26, background: "rgba(58,91,224,0.16)", border: `2px solid ${C.brand}`, display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Icon name="repeat" size={56} color={C.brandLight} />
              </div>
              <span style={{ fontFamily: BODY, fontSize: 32, color: C.ink }}>{d}</span>
            </div>
          );
        })}
      </div>
    </Card>
  );
};

const CommentPrompt: React.FC = () => {
  const t = useT();
  const blink = Math.sin(t * 6) > 0 ? 1 : 0.25;
  return (
    <Card style={{ padding: "48px 50px", width: 840, borderColor: C.hl }}>
      <Rtl style={{ textAlign: "center" }}>
        <div style={{ fontFamily: BODY, fontSize: 36, color: C.muted, marginBottom: 18 }}>فاكر من آخر مذاكرة كام في المية؟</div>
        <div style={{ display: "flex", justifyContent: "center", alignItems: "flex-end", gap: 14, marginBottom: 20 }}>
          <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 150, color: C.hl, opacity: blink }}>__</span>
          <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 90, color: C.ink }}>%</span>
        </div>
        <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 44, color: C.ink }}>اكتب الرقم في الكومنت</div>
      </Rtl>
    </Card>
  );
};

const ShareCard: React.FC<{ text: string }> = ({ text }) => (
  <Card style={{ padding: "34px 40px", width: 820, display: "flex", alignItems: "center", gap: 24 }}>
    <div style={{ flex: "0 0 auto", width: 96, height: 96, borderRadius: 24, background: "rgba(58,91,224,0.16)", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <Icon name="send" size={50} color={C.brandLight} />
    </div>
    <Rtl style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 44, lineHeight: 1.35 }}>{text}</Rtl>
  </Card>
);

const Twist: React.FC<{ from: number }> = ({ from }) => {
  const t = useT();
  const k = pop(t, from, 12);
  return (
    <Center style={{ paddingBottom: 150 }}>
      <Rtl style={{ textAlign: "center", scale: String(0.9 + 0.1 * k) }}>
        <div style={{ fontFamily: BODY, fontSize: 40, color: C.muted, marginBottom: 14 }}>والصدمة؟</div>
        <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 86, lineHeight: 1.25 }}>
          القراية <span style={{ color: C.ok }}>المريحة</span>
          <br />
          هي اللي <span style={{ color: C.bad }}>بتنسّيك</span>
        </div>
        <div style={{ fontFamily: BODY, fontSize: 36, color: C.muted, marginTop: 20 }}>الدماغ بيحب الصعب اللي بيفتكره</div>
      </Rtl>
    </Center>
  );
};

/** توقّع phone mock: upload → quiz → review (the product hidden in the advice). */
const PhoneDemo: React.FC<{ from: number }> = ({ from }) => {
  const t = useT();
  const steps = [
    { tag: "١", title: "ارفع ملزمتك", icon: "pdf" as const },
    { tag: "٢", title: "أسئلة تختبر بيها نفسك", icon: "check" as const },
    { tag: "٣", title: "يفكّرك تراجع ويشرح غلطك", icon: "brain" as const },
  ];
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 20 }}>
      <Logo size={88} />
      <Card style={{ padding: "30px 30px", width: 760, display: "flex", flexDirection: "column", gap: 16 }}>
        {steps.map((s, i) => {
          const on = ease(t, from + 0.3 + i * 0.9, 0.3);
          return (
            <div key={i} style={{ opacity: on, translate: `0px ${(1 - on) * 16}px`, display: "flex", alignItems: "center", gap: 20, padding: "16px 18px", borderRadius: 22, background: "rgba(255,255,255,0.04)" }}>
              <div style={{ flex: "0 0 auto", width: 72, height: 72, borderRadius: 18, background: "rgba(58,91,224,0.18)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Icon name={s.icon} size={40} color={C.brandLight} />
              </div>
              <Rtl style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 46 }}>{s.title}</Rtl>
            </div>
          );
        })}
      </Card>
    </div>
  );
};

const PlanCard: React.FC<{ from: number }> = ({ from }) => {
  const t = useT();
  const rows = ["اقفل الكتاب واختبر نفسك", "راجع على فترات", "نام كفاية عشان دماغك يثبّت"];
  return (
    <Card style={{ padding: "40px 46px", width: 820, borderColor: C.hl }}>
      <Rtl style={{ display: "flex", alignItems: "center", gap: 14, justifyContent: "center", marginBottom: 24 }}>
        <Icon name="check" size={40} color={C.hl} />
        <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 50 }}>احفظ الخطة دي</span>
      </Rtl>
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {rows.map((r, i) => {
          const on = ease(t, from + 0.4 + i * 0.5, 0.3);
          return (
            <Rtl key={i} style={{ opacity: on, display: "flex", alignItems: "center", gap: 16, fontFamily: DISPLAY, fontWeight: 700, fontSize: 44 }}>
              <span style={{ color: C.hl, fontWeight: 800 }}>{ar(i + 1)}.</span>
              {r}
            </Rtl>
          );
        })}
      </div>
    </Card>
  );
};

const Reveal: React.FC<{ from: number }> = ({ from }) => {
  const t = useT();
  const k = pop(t, from, 12);
  return (
    <Center style={{ paddingBottom: 150 }}>
      <Rtl style={{ textAlign: "center", scale: String(0.9 + 0.1 * k) }}>
        <div style={{ fontFamily: BODY, fontSize: 38, color: C.muted, marginBottom: 12 }}>الحاجة الواحدة؟</div>
        <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 92, lineHeight: 1.2 }}>
          مش تذاكر أكتر…
          <br />
          <span style={{ color: C.hl }}>تفتكر أكتر</span>
        </div>
      </Rtl>
    </Center>
  );
};

const Cta: React.FC<{ from: number }> = ({ from }) => {
  const t = useT();
  const k = pop(t, from, 12);
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 20, scale: String(0.92 + 0.08 * k) }}>
      <Logo size={120} />
      <Rtl style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 70 }}>جرّب توقّع دلوقتي</Rtl>
      <Rtl style={{ fontFamily: BODY, fontSize: 40, color: C.hl }}>اللينك في البايو</Rtl>
    </div>
  );
};

const Teaser: React.FC = () => (
  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18 }}>
    <Logo size={88} />
    <Rtl style={{ fontFamily: BODY, fontSize: 40, color: C.muted }}>تابعنا — الحلقة الجاية</Rtl>
    <Rtl style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 64, textAlign: "center", lineHeight: 1.25 }}>آخر ساعة قبل الامتحان… تعمل فيها إيه</Rtl>
  </div>
);

const Movie: React.FC = () => {
  const t = useT();
  return (
    <AbsoluteFill>
      <Background tint={C.brand} intensity={1} />
      <Grain />

      {t < 6 && <HeroGauge />}
      <Hud />

      <Stage from={16.0} to={21.4}>
        <Tactic icon="repeat" tag="أول غلطة" title="بتقرا الملخص تاني وتالت… فبتحس إنك فاكر وإنت لأ" tone={C.bad} />
      </Stage>
      <Stage from={21.5} to={27.7}>
        <ForgettingCurve from={21.6} />
      </Stage>
      <Stage from={27.8} to={31.5}>
        <ShareCard text="ابعتها لصاحبك اللي بيقول «بذاكر كويس وبنسى»" />
      </Stage>
      <Stage from={31.6} to={35.8}>
        <Tactic icon="brain" tag="اللي بيثبّت فعلًا" title="اقفل الكتاب… وحاول تفتكر" tone={C.ok} />
      </Stage>
      <Stage from={35.9} to={43.6}>
        <StudyBadge />
      </Stage>
      <Stage from={43.7} to={51.4}>
        <Spacing from={43.8} />
      </Stage>
      <Stage from={51.5} to={55.95}>
        <CommentPrompt />
      </Stage>
      <Stage from={56.1} to={65.8}>
        <Twist from={56.3} />
      </Stage>
      <Stage from={68.0} to={74.9}>
        <PhoneDemo from={68.1} />
      </Stage>
      <Stage from={75.0} to={80.8}>
        <PlanCard from={75.1} />
      </Stage>
      <Stage from={80.9} to={86.1}>
        <Reveal from={81.0} />
      </Stage>
      <Stage from={86.2} to={88.2}>
        <Cta from={86.3} />
      </Stage>
      <Stage from={88.3} to={91.0}>
        <ShareCard text="ابعتها لأي حد بيحس إن مذاكرته بتتبخّر" />
      </Stage>
      <Stage from={91.1} to={VOICE3 + 1.3}>
        <Teaser />
      </Stage>

      <Captions lines={L3} />
    </AbsoluteFill>
  );
};

export const H3: React.FC = () => {
  const { fps } = useVideoConfig();
  const frame = useCurrentFrame();
  // Loop: hold the last beat on the opening frame so the end reads back into the start.
  const loopAt = Math.round((VOICE3 + 0.9) * fps);
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <Audio src={staticFile("h3-voice.mp3")} />
      {frame < loopAt ? <Movie /> : <Freeze frame={0}><Movie /></Freeze>}
    </AbsoluteFill>
  );
};

export const H3_SECONDS = VOICE3;
export const H3_TOTAL = TOTAL3;
