import React from "react";
import { AbsoluteFill, interpolate } from "remotion";
import { LINES, SCENES, wordsOf } from "./timeline";
import { ar, Background, BODY, C, Card, Center, DISPLAY, ease, Icon, Logo, Marker, Rtl, SceneFade, shake, pop, useT } from "./ui";

const wordAt = (lineIdx: number, wordIdx: number) => wordsOf(LINES[lineIdx])[wordIdx].from;

/* ───────────── 1. HOOK: «إنت مش كسلان… إنت بس بتذاكر غلط» ───────────── */
export const Hook: React.FC = () => {
  const [s, e] = SCENES.hook;
  const t = useT(s);
  const ghalat = wordAt(1, 3);
  const slam = ease(t, 0, 0.22);
  const second = ease(t, 1.3, 0.35);
  const redPulse = Math.max(0, 1 - Math.abs(t - ghalat - 0.15) * 2.2);
  return (
    <SceneFade t={t} from={s} to={e} inD={0.01}>
      <AbsoluteFill style={{ background: "#07080C" }} />
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 55%, ${C.bad}${Math.round(redPulse * 90).toString(16).padStart(2, "0")}, transparent 65%)` }} />
      <Center>
        <Rtl style={{ textAlign: "center", translate: shake(t, 0.12, 26) }}>
          <div
            style={{
              fontSize: 168,
              fontWeight: 700,
              lineHeight: 1.15,
              scale: interpolate(slam, [0, 1], [2.6, 1]) * interpolate(second, [0, 1], [1, 0.62]),
              opacity: interpolate(slam, [0, 0.3, 1], [0, 1, 1]) * interpolate(second, [0, 1], [1, 0.45]),
              translate: `0px ${interpolate(second, [0, 1], [0, -230])}px`,
            }}
          >
            إنت مش كسلان.
          </div>
          <div style={{ fontSize: 132, fontWeight: 700, lineHeight: 1.25, marginTop: -120, opacity: second, translate: `0px ${interpolate(second, [0, 1], [60, 0])}px` }}>
            إنت بس بتذاكر
            <br />
            <span
              style={{
                display: "inline-block",
                color: t >= ghalat ? C.bad : C.ink,
                fontSize: 230,
                scale: interpolate(pop(t, ghalat, 8), [0, 1], [0.2, 1]),
                opacity: t >= ghalat ? 1 : 0,
                translate: shake(t, ghalat + 0.1, 22),
                textShadow: `0 0 60px ${C.bad}99`,
              }}
            >
              غلط.
            </span>
          </div>
        </Rtl>
      </Center>
      <AbsoluteFill style={{ background: "white", opacity: interpolate(t, [0.02, 0.16], [0.75, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }} />
    </SceneFade>
  );
};

/* ───────────── 2. PAIN: 3 hours, book closes, nothing remembered ───────────── */
export const Pain: React.FC = () => {
  const [s, e] = SCENES.pain;
  const t = useT(s);
  const count = interpolate(t, [3.2, 4.7], [0, 180], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const h = Math.floor(count / 60);
  const m = Math.floor(count % 60);
  const ring = count / 180;
  const close = ease(t, 5.2, 0.55);
  const fadeMem = ease(t, 6.3, 1.4);
  const sah = pop(t, 8.25, 9);
  const notes = ["تعريف الإنزيم…", "المراحل الأربعة…", "القانون رقم ٣…", "الرسمة دي…"];
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background tint="#5B3AE0" intensity={0.6} />
      {/* clock */}
      <Center style={{ justifyContent: "flex-start", paddingTop: 300 }}>
        <div style={{ position: "relative", width: 520, height: 520, opacity: 1 - ease(t, 4.9, 0.4) * 0.65, scale: 1 - ease(t, 4.9, 0.5) * 0.35, translate: `0px ${-ease(t, 4.9, 0.5) * 120}px` }}>
          <svg width={520} height={520} viewBox="0 0 520 520" style={{ position: "absolute", rotate: "-90deg" }}>
            <circle cx={260} cy={260} r={230} stroke={C.line} strokeWidth={26} fill="none" />
            <circle cx={260} cy={260} r={230} stroke={C.hl} strokeWidth={26} fill="none" strokeLinecap="round" strokeDasharray={2 * Math.PI * 230} strokeDashoffset={2 * Math.PI * 230 * (1 - ring)} />
          </svg>
          <Center>
            <Rtl style={{ textAlign: "center" }}>
              <div style={{ fontSize: 170, fontWeight: 700, direction: "ltr", fontFamily: DISPLAY }}>{ar(`${h}:${String(m).padStart(2, "0")}`)}</div>
              <div style={{ fontSize: 52, color: C.muted, marginTop: -10 }}>ساعات على فصل واحد</div>
            </Rtl>
          </Center>
        </div>
      </Center>
      {/* book closing */}
      <Center style={{ justifyContent: "flex-start", paddingTop: 980, opacity: ease(t, 4.9, 0.3) }}>
        <div style={{ position: "relative", width: 640, height: 420, perspective: 1600 }}>
          <div style={{ position: "absolute", right: 0, width: 320, height: 420, background: "#E9E4D6", borderRadius: "8px 20px 20px 8px", boxShadow: "0 30px 60px rgba(0,0,0,.5)", padding: 40, boxSizing: "border-box" }}>
            {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} style={{ height: 14, background: "#C9C2AE", borderRadius: 7, marginBottom: 30, width: `${90 - (i % 3) * 18}%` }} />)}
          </div>
          <div
            style={{
              position: "absolute", left: 320, width: 320, height: 420, transformOrigin: "left center",
              transform: `rotateY(${interpolate(close, [0, 1], [-178, 0])}deg)`,
              background: close > 0.5 ? `linear-gradient(135deg, ${C.brand}, #1C379F)` : "#E9E4D6",
              borderRadius: "20px 8px 8px 20px", boxShadow: "0 30px 60px rgba(0,0,0,.5)",
            }}
          >
            {close > 0.5 && <Center><Rtl style={{ fontSize: 50, fontWeight: 700, textAlign: "center" }}>الفصل<br />الرابع</Rtl></Center>}
          </div>
        </div>
      </Center>
      {/* memories fading */}
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 1450 }}>
        <Rtl style={{ display: "flex", flexWrap: "wrap", gap: 20, justifyContent: "center", width: 900, opacity: ease(t, 5.8, 0.4) * (t < 8.2 ? 1 : 0) }}>
          {notes.map((n, i) => (
            <div key={n} style={{ fontSize: 44, fontFamily: BODY, padding: "14px 28px", borderRadius: 999, background: C.card2, filter: `blur(${Math.max(0, fadeMem * 14 - i * 2)}px)`, opacity: 1 - Math.max(0, fadeMem * 1.2 - i * 0.08) }}>{n}</div>
          ))}
        </Rtl>
      </AbsoluteFill>
      {/* صح؟ */}
      <Center>
        <Rtl style={{ fontSize: 260, fontWeight: 700, color: C.hl, scale: sah, opacity: t >= 8.25 ? 1 : 0, textShadow: "0 20px 80px rgba(0,0,0,.6)" }}>صح؟</Rtl>
      </Center>
      {t >= 8.25 && <AbsoluteFill style={{ background: "rgba(7,8,12,0.6)", zIndex: -1 }} />}
    </SceneFade>
  );
};

/* ───────────── 3. TURN: «طب بص… خليني أوريك حاجة» → logo ───────────── */
export const Turn: React.FC = () => {
  const [s, e] = SCENES.turn;
  const t = useT(s);
  const logo = pop(t, 9.5, 10);
  return (
    <SceneFade t={t} from={s} to={e} inD={0.15}>
      <Background intensity={1.3} />
      <Center>
        <div style={{ position: "absolute", width: 1100, height: 1100, borderRadius: "50%", background: `conic-gradient(from ${t * 40}deg, transparent, ${C.hl}33, transparent 30%, ${C.brandLight}33, transparent 60%)`, opacity: logo, filter: "blur(10px)" }} />
        <Rtl style={{ textAlign: "center" }}>
          <div style={{ fontSize: 70, color: C.muted, opacity: ease(t, 8.85, 0.3), marginBottom: 40 }}>طب بص…</div>
          <Logo size={460} style={{ scale: logo, rotate: `${interpolate(logo, [0, 1], [-25, 0])}deg` }} />
          <div style={{ fontSize: 150, fontWeight: 700, marginTop: 10, opacity: ease(t, 9.75, 0.35), translate: `0px ${(1 - ease(t, 9.75, 0.35)) * 40}px` }}>توقّع</div>
        </Rtl>
      </Center>
    </SceneFade>
  );
};

/* ───────────── shared phone frame ───────────── */
const Phone: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <div style={{ width: 680, height: 1180, borderRadius: 90, background: "#05060A", padding: 22, boxShadow: `0 60px 140px rgba(0,0,0,.6), 0 0 0 3px ${C.line}`, boxSizing: "border-box", ...style }}>
    <div style={{ position: "relative", width: "100%", height: "100%", borderRadius: 70, overflow: "hidden", background: `linear-gradient(180deg, ${C.bg2}, ${C.bg})` }}>
      <div style={{ position: "absolute", top: 18, left: "50%", translate: "-50% 0", width: 180, height: 44, borderRadius: 30, background: "#05060A", zIndex: 5 }} />
      {children}
    </div>
  </div>
);
const AppBar: React.FC<{ title: string }> = ({ title }) => (
  <Rtl style={{ display: "flex", alignItems: "center", gap: 18, padding: "90px 40px 20px" }}>
    <Logo size={72} />
    <div style={{ fontSize: 46, fontWeight: 700 }}>{title}</div>
  </Rtl>
);

/* ───────────── 4. UPLOAD → analysis → key points ───────────── */
export const Upload: React.FC = () => {
  const [s, e] = SCENES.upload;
  const t = useT(s);
  const enter = ease(t, 10.75, 0.6);
  const chips = [
    { icon: "pdf" as const, label: "PDF", at: wordAt(8, 0), color: "#FF6B6B", from: [-520, -300] },
    { icon: "camera" as const, label: "صورة السبورة", at: wordAt(8, 1), color: C.brandLight, from: [520, -100] },
    { icon: "mic" as const, label: "تسجيل الدكتور", at: wordAt(8, 4), color: C.ok, from: [-520, 200] },
  ];
  const scan = interpolate(t, [15.8, 16.6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const result = ease(t, 16.5, 0.45);
  const points = ["تعريف الإنزيم وطريقة عمله", "الفرق بين النوعين (جدول)", "رسمة الدورة كاملة", "الدكتور كررها ٣ مرات"];
  const ptAt = (i: number) => 17.4 + i * 0.85;
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background />
      <Center>
        <Phone style={{ translate: `0px ${(1 - enter) * 900}px`, rotate: `${(1 - enter) * 8}deg` }}>
          <AppBar title="توقّع" />
          {/* upload state */}
          <div style={{ opacity: 1 - result }}>
            <Rtl style={{ margin: "30px 40px", height: 520, border: `4px dashed ${C.brandLight}88`, borderRadius: 44, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 18, background: `${C.brand}14` }}>
              <div style={{ fontSize: 50, fontWeight: 700 }}>ارفع المحاضرة</div>
              <div style={{ fontSize: 34, color: C.muted, fontFamily: BODY }}>PDF · صور · تسجيل صوت</div>
              <Rtl style={{ display: "flex", flexDirection: "column", gap: 16, marginTop: 20 }}>
                {chips.map((c) => (
                  <div key={c.label} style={{ opacity: ease(t, c.at + 0.45, 0.2), display: "flex", alignItems: "center", gap: 14, fontSize: 34, fontFamily: BODY, background: C.card2, padding: "10px 24px", borderRadius: 999 }}>
                    <Icon name={c.icon} size={40} color={c.color} /> {c.label} <Icon name="check" size={34} color={C.ok} />
                  </div>
                ))}
              </Rtl>
            </Rtl>
            {/* progress */}
            <Rtl style={{ margin: "40px", opacity: ease(t, 15.75, 0.2) }}>
              <div style={{ fontSize: 38, fontFamily: BODY, marginBottom: 16 }}>بيقرا المنهج كله… {ar(Math.round(scan * 100))}٪</div>
              <div style={{ height: 22, borderRadius: 11, background: C.card2, overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${scan * 100}%`, background: `linear-gradient(90deg, ${C.hl}, ${C.brandLight})`, marginInlineStart: "auto" }} />
              </div>
            </Rtl>
          </div>
          {/* scan line */}
          {scan > 0 && scan < 1 && <div style={{ position: "absolute", left: 0, right: 0, top: `${scan * 100}%`, height: 6, background: C.hl, boxShadow: `0 0 50px 20px ${C.hl}66` }} />}
          {/* result */}
          <div style={{ position: "absolute", inset: "190px 0 0 0", opacity: result, translate: `0px ${(1 - result) * 60}px` }}>
            <Rtl style={{ padding: "0 40px" }}>
              <div style={{ fontSize: 56, fontWeight: 700, marginBottom: 30 }}>أهم النقط ⭐</div>
              {points.map((p, i) => (
                <div key={p} style={{ display: "flex", alignItems: "center", gap: 18, marginBottom: 30, opacity: ease(t, ptAt(i) - 0.3, 0.3), translate: `${(1 - ease(t, ptAt(i) - 0.3, 0.3)) * -60}px 0px` }}>
                  <div style={{ width: 54, height: 54, borderRadius: 16, background: C.brand, display: "grid", placeItems: "center", fontSize: 32, fontWeight: 700, flex: "none" }}>{ar(i + 1)}</div>
                  <div style={{ fontSize: 40, fontFamily: BODY, fontWeight: 700, color: ease(t, ptAt(i), 0.5) > 0.5 ? C.bg : C.ink }}>
                    <Marker p={ease(t, ptAt(i), 0.5)}>{p}</Marker>
                  </div>
                </div>
              ))}
            </Rtl>
          </div>
        </Phone>
      </Center>
      {/* flying chips */}
      {chips.map((c) => {
        const p = ease(t, c.at, 0.5);
        if (t < c.at - 0.05 || p >= 0.999) return null;
        return (
          <Center key={c.label}>
            <Rtl style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 54, fontWeight: 700, background: C.card2, border: `3px solid ${c.color}`, padding: "22px 40px", borderRadius: 999, translate: `${c.from[0] * (1 - p)}px ${c.from[1] * (1 - p) - 120 * p}px`, scale: interpolate(p, [0, 0.7, 1], [1.2, 1, 0.3]), opacity: interpolate(p, [0, 0.1, 0.85, 1], [0, 1, 1, 0]) }}>
              <Icon name={c.icon} size={70} color={c.color} /> {c.label}
            </Rtl>
          </Center>
        );
      })}
      {/* «ثواني…» badge */}
      <Center style={{ justifyContent: "flex-start", paddingTop: 150 }}>
        <Rtl style={{ fontSize: 64, fontWeight: 700, color: C.hl, opacity: Math.min(ease(t, 15.85, 0.2), 1 - ease(t, 16.9, 0.3)), scale: pop(t, 15.85) }}>ثواني…</Rtl>
      </Center>
    </SceneFade>
  );
};

/* ───────────── 5. ASK at 3 AM ───────────── */
const Bubble: React.FC<{ me?: boolean; children: React.ReactNode; p: number }> = ({ me, children, p }) => (
  <div style={{ display: "flex", justifyContent: me ? "flex-start" : "flex-end", opacity: p, translate: `0px ${(1 - p) * 40}px`, scale: interpolate(p, [0, 1], [0.9, 1]) }}>
    <div style={{ maxWidth: 820, fontSize: 46, lineHeight: 1.55, fontFamily: BODY, padding: "26px 36px", borderRadius: 40, background: me ? C.brand : C.card2, borderStartStartRadius: me ? 10 : 40, borderStartEndRadius: me ? 40 : 10, border: me ? "none" : `2px solid ${C.line}` }}>{children}</div>
  </div>
);
export const Ask: React.FC = () => {
  const [s, e] = SCENES.ask;
  const t = useT(s);
  const answer = "بص، تخيّل الإنزيم مفتاح… والمادة قفل. كل مفتاح بيفتح قفل واحد بس. عشان كده كل إنزيم ليه شغلانة واحدة.";
  const typed = Math.floor(interpolate(t, [26.4, 29.0], [0, answer.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  const sleepy = t < 25.39;
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background tint="#1B2A6B" intensity={0.9} />
      {/* stars */}
      {Array.from({ length: 40 }).map((_, i) => (
        <div key={i} style={{ position: "absolute", left: `${(i * 37) % 100}%`, top: `${(i * 53) % 40}%`, width: 5, height: 5, borderRadius: 5, background: "white", opacity: 0.25 + 0.5 * Math.abs(Math.sin(t * 2 + i)) }} />
      ))}
      {/* clock */}
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 170 }}>
        <Rtl style={{ display: "flex", alignItems: "center", gap: 26, opacity: ease(t, 22.6, 0.4), scale: interpolate(ease(t, 22.6, 0.4), [0, 1], [0.8, 1]) }}>
          <Icon name="moon" size={110} color={C.hl} />
          <div style={{ fontSize: 150, fontWeight: 700, direction: "ltr" }}>{ar("3:00")}</div>
          <div style={{ fontSize: 60, color: C.muted }}>الفجر</div>
        </Rtl>
        <Rtl style={{ fontSize: 46, color: C.muted, marginTop: 6, opacity: ease(t, 23.9, 0.4) * (sleepy ? 1 : 0.35) }}>والكل نايم… z z z</Rtl>
      </AbsoluteFill>
      {/* chat */}
      <AbsoluteFill style={{ padding: "560px 80px 0" }}>
        <div dir="rtl" style={{ display: "flex", flexDirection: "column", gap: 34 }}>
          <Bubble me p={ease(t, 21.2, 0.4)}>مش فاهم الجزء ده خالص 😩</Bubble>
          {t > 22.0 && t < 26.4 && (
            <Bubble p={ease(t, 22.1, 0.3)}>
              <span style={{ letterSpacing: 10, fontSize: 60 }}>{["●○○", "●●○", "●●●"][Math.floor(t * 4) % 3]}</span>
            </Bubble>
          )}
          {t >= 26.4 && <Bubble p={ease(t, 26.4, 0.3)}>{answer.slice(0, typed)}<span style={{ opacity: Math.floor(t * 3) % 2 }}>▍</span></Bubble>}
        </div>
      </AbsoluteFill>
      {/* «هو صاحي» — the mascot wakes */}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-end", paddingBottom: 420 }}>
        <Rtl style={{ display: "flex", alignItems: "center", gap: 24, opacity: ease(t, 25.3, 0.35), scale: pop(t, 25.3, 10) }}>
          <Logo size={150} />
          <div style={{ fontSize: 64, fontWeight: 700, color: C.hl }}>هو صاحي.</div>
        </Rtl>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ───────────── 6. PAST PAPERS ───────────── */
export const Papers: React.FC = () => {
  const [s, e] = SCENES.papers;
  const t = useT(s);
  const years = ["٢٠٢٣", "٢٠٢٤", "٢٠٢٥"];
  const solved = wordAt(16, 6);
  const repeat = wordAt(16, 9);
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background tint="#2C7A63" intensity={0.7} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 200 }}>
        <Rtl style={{ fontSize: 84, fontWeight: 700, opacity: ease(t, 29.4, 0.4) }}>امتحانات السنين اللي فاتت</Rtl>
      </AbsoluteFill>
      <Center style={{ paddingTop: 80 }}>
        <div style={{ position: "relative", width: 900, height: 1000 }}>
          {years.map((y, i) => {
            const p = pop(t, 29.7 + i * 0.35, 13);
            return (
              <div key={y} style={{ position: "absolute", left: 150 + (i - 1) * 60, top: 80 + i * 40, width: 600, height: 780, background: "#F3EFE4", borderRadius: 24, boxShadow: "0 30px 70px rgba(0,0,0,.5)", rotate: `${(i - 1) * 6}deg`, translate: `0px ${(1 - p) * -1400}px`, padding: 44, boxSizing: "border-box", color: "#1A1D27" }}>
                <Rtl style={{ color: "#1A1D27", fontSize: 40, fontWeight: 700, marginBottom: 30 }}>امتحان {y}</Rtl>
                {[0, 1, 2, 3, 4, 5].map((r) => {
                  const isRep = r === 2;
                  const hl = isRep ? ease(t, repeat + i * 0.12, 0.4) : 0;
                  return (
                    <div key={r} style={{ position: "relative", height: 26, borderRadius: 13, marginBottom: 52, background: "#D6D0C0", width: `${92 - ((r + i) % 3) * 14}%` }}>
                      <div style={{ position: "absolute", inset: -10, borderRadius: 18, background: C.hl, opacity: hl * 0.9, width: `${hl * 104}%` }} />
                    </div>
                  );
                })}
                {/* solved stamp */}
                <div style={{ position: "absolute", bottom: 40, left: 40, opacity: t > solved + i * 0.15 ? 1 : 0, scale: interpolate(pop(t, solved + i * 0.15, 9), [0, 1], [2, 1]), rotate: "-12deg", border: `6px solid ${C.ok}`, color: C.ok, borderRadius: 18, padding: "8px 22px", fontSize: 40, fontWeight: 700, fontFamily: DISPLAY }} dir="rtl">اتحلّت ✓</div>
              </div>
            );
          })}
        </div>
      </Center>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-end", paddingBottom: 430 }}>
        <Rtl style={{ display: "flex", alignItems: "center", gap: 20, background: C.hl, color: C.bg, fontSize: 60, fontWeight: 700, padding: "22px 46px", borderRadius: 999, scale: pop(t, repeat + 0.3, 9), opacity: t > repeat + 0.3 ? 1 : 0 }}>
          <Icon name="repeat" size={64} color={C.bg} /> اتكرر ٣ سنين
        </Rtl>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ───────────── 7. QUIZ ───────────── */
export const Quiz: React.FC = () => {
  const [s, e] = SCENES.quiz;
  const t = useT(s);
  const opts = ["الليبيز", "الأميليز", "البيبسين", "التربسين"];
  const pick = 36.6;
  const stamp = wordAt(18, 6);
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background />
      <Center>
        <Card style={{ width: 900, padding: 60, scale: pop(t, 34.3, 14), boxSizing: "border-box" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 30 }}>
            <div style={{ fontSize: 38, color: C.muted }}>سؤال ٣ من ١٠</div>
            <div style={{ fontSize: 38, color: C.hl, fontWeight: 700 }}>⏱ {ar(Math.max(0, Math.ceil(8 - (t - 34.4) * 3.2)))}</div>
          </div>
          <div style={{ fontSize: 58, fontWeight: 700, fontFamily: DISPLAY, lineHeight: 1.4, marginBottom: 40 }}>أنهي إنزيم بيكسّر النشا؟</div>
          {opts.map((o, i) => {
            const right = i === 1;
            const chosen = t >= pick;
            const p = ease(t, 35.2 + i * 0.18, 0.3);
            return (
              <div key={o} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 46, padding: "26px 34px", marginBottom: 22, borderRadius: 26, border: `3px solid ${chosen && right ? C.ok : C.line}`, background: chosen && right ? `${C.ok}33` : C.card, opacity: p * (chosen && !right ? 0.4 : 1), translate: `${(1 - p) * -50}px 0px`, scale: chosen && right ? interpolate(pop(t, pick, 9), [0, 1], [0.95, 1.04]) : 1 }}>
                <span>{["أ", "ب", "ج", "د"][i]}) {o}</span>
                {chosen && right && <Icon name="check" size={56} color={C.ok} />}
              </div>
            );
          })}
        </Card>
      </Center>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 230 }}>
        <Rtl style={{ fontSize: 56, fontWeight: 700, background: C.brand, padding: "16px 40px", borderRadius: 999, rotate: "-3deg", scale: pop(t, stamp, 10), opacity: t > stamp ? 1 : 0 }}>من محاضرتك إنت — مش من بره</Rtl>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ───────────── 8. PODCAST ───────────── */
export const Podcast: React.FC = () => {
  const [s, e] = SCENES.podcast;
  const t = useT(s);
  const scroll = wordAt(19, 9);
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background tint="#7A3AE0" intensity={0.7} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 260 }}>
        <div style={{ scale: pop(t, 38.9, 11), padding: 60, borderRadius: "50%", background: `${C.brand}33`, boxShadow: `0 0 0 ${20 + Math.sin(t * 6) * 10}px ${C.brand}22` }}>
          <Icon name="headphones" size={260} color={C.ink} />
        </div>
        <Rtl style={{ fontSize: 84, fontWeight: 700, marginTop: 50, opacity: ease(t, 39.6, 0.4) }}>المحاضرة… بودكاست</Rtl>
      </AbsoluteFill>
      {/* waveform */}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingTop: 420 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, height: 240, opacity: ease(t, 39.4, 0.4) }}>
          {Array.from({ length: 36 }).map((_, i) => {
            const v = 0.25 + 0.75 * Math.abs(Math.sin(t * 5.2 + i * 0.55) * Math.cos(t * 2.1 + i * 0.23));
            return <div key={i} style={{ width: 14, height: 240 * v, borderRadius: 7, background: i < 36 * ((t - 39) / 4) ? C.hl : C.brandLight }} />;
          })}
        </div>
      </AbsoluteFill>
      {/* player + bus */}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-end", paddingBottom: 450 }}>
        <Card style={{ display: "flex", alignItems: "center", gap: 26, padding: "26px 40px", opacity: ease(t, 40.0, 0.4) }}>
          <Icon name="bus" size={70} color={C.hl} />
          <div>
            <div style={{ fontSize: 40, fontWeight: 700 }}>اسمعها وإنت راجع</div>
            <div style={{ fontSize: 32, color: C.muted }}>المحاضرة ٣ · ١٢ دقيقة</div>
          </div>
        </Card>
        <Rtl style={{ marginTop: 30, fontSize: 46, color: C.muted, opacity: ease(t, scroll, 0.3) }}>
          بدل <span style={{ textDecoration: "line-through", textDecorationColor: C.bad, textDecorationThickness: 6 }}>التقليب على الفاضي</span>
        </Rtl>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ───────────── 9. EXAM TOMORROW → emergency plan ───────────── */
export const Rush: React.FC = () => {
  const [s, e] = SCENES.rush;
  const t = useT(s);
  const calm = ease(t, 45.9, 0.8);
  const alarm = (1 - calm) * (0.5 + 0.5 * Math.sin(t * 9));
  const plan = ease(t, 47.9, 0.45);
  const steps = [
    ["٠:٠٠", "أهم ٥ نقط في المنهج", "٤٥ د"],
    ["٠:٤٥", "امتحانات السنين اللي فاتت", "٩٠ د"],
    ["٢:١٥", "راحة… واشرب مية", "١٥ د"],
    ["٢:٣٠", "اختبار سريع على اللي ذاكرته", "٣٠ د"],
    ["٣:٠٠", "مراجعة أخيرة ونام بدري", "٦٠ د"],
  ];
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background tint={calm > 0.5 ? C.brand : C.bad} intensity={0.9} />
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 40%, ${C.bad}${Math.round(alarm * 110).toString(16).padStart(2, "0")}, transparent 70%)` }} />
      {/* alarm part */}
      <Center style={{ opacity: 1 - plan }}>
        <Rtl style={{ textAlign: "center", translate: shake(t, 43.4, 14, 0.8) }}>
          <div style={{ scale: pop(t, 43.35, 8), rotate: `${Math.sin(t * 30) * (1 - calm) * 8}deg`, display: "inline-block" }}>
            <Icon name="alarm" size={260} color={calm > 0.5 ? C.hl : C.bad} />
          </div>
          <div style={{ fontSize: 150, fontWeight: 700, marginTop: 20, scale: pop(t, 43.5, 9) }}>الامتحان بكرة!</div>
          <div style={{ fontSize: 60, color: C.muted, opacity: ease(t, 44.6, 0.4) }}>وإنت لسه ما بدأتش؟</div>
          <div style={{ fontSize: 66, color: C.hl, marginTop: 40, opacity: calm, fontWeight: 700 }}>كلنا عدّينا بيها 😅</div>
        </Rtl>
      </Center>
      {/* plan part */}
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 230, opacity: plan }}>
        <Rtl style={{ fontSize: 88, fontWeight: 700, display: "flex", alignItems: "center", gap: 20 }}>
          <span style={{ color: C.bad }}>🚨</span> خطة الطوارئ
        </Rtl>
        <Card style={{ marginTop: 40, width: 900, padding: "36px 44px", boxSizing: "border-box" }}>
          <div style={{ fontSize: 42, color: C.muted, marginBottom: 20 }}>فاضلّي كام ساعة؟ <b style={{ color: C.hl, opacity: ease(t, 48.4, 0.3) }}>٤ ساعات</b></div>
          {steps.map(([at, what, dur], i) => {
            const p = ease(t, 49.0 + i * 0.5, 0.35);
            return (
              <div key={what} style={{ display: "flex", alignItems: "center", gap: 22, padding: "20px 0", borderTop: `2px solid ${C.line}`, opacity: p, translate: `${(1 - p) * -60}px 0px` }}>
                <div style={{ width: 52, height: 52, borderRadius: 26, background: p > 0.9 ? C.ok : C.card2, display: "grid", placeItems: "center", flex: "none" }}>{p > 0.9 && <Icon name="check" size={36} color={C.bg} />}</div>
                <div style={{ fontSize: 34, color: C.brandLight, width: 110, flex: "none", fontWeight: 700 }}>{at}</div>
                <div style={{ fontSize: 40, flex: 1 }}>{what}</div>
                <div style={{ fontSize: 32, color: C.muted }}>{dur}</div>
              </div>
            );
          })}
        </Card>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ───────────── 10. BATCH ROOM ───────────── */
export const Room: React.FC = () => {
  const [s, e] = SCENES.room;
  const t = useT(s);
  const anon = wordAt(22, 7);
  const msgs = [
    { who: "طالب ١٧", text: "حد فاهم سؤال ٤ في الشيت؟", at: 52.9, side: "flex-end", c: C.brandLight },
    { who: "طالبة ٣", text: "أيوه! بص على رسمة صفحة ١٢ 👌", at: 53.9, side: "flex-start", c: C.ok },
    { who: "طالب ٢٢", text: "شكرًا يا كبير، كده فهمت 🙌", at: 54.8, side: "flex-end", c: C.hl },
  ];
  return (
    <SceneFade t={t} from={s} to={e}>
      <Background tint="#2C5AE0" />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 210 }}>
        <Rtl style={{ fontSize: 96, fontWeight: 700, scale: pop(t, 51.95, 12) }}>أوضة دفعتك</Rtl>
        <Rtl style={{ fontSize: 46, color: C.muted, marginTop: 10, opacity: ease(t, 52.4, 0.4) }}>اسأل زمايلك براحتك</Rtl>
      </AbsoluteFill>
      <AbsoluteFill style={{ padding: "560px 90px 0" }}>
        <div dir="rtl" style={{ display: "flex", flexDirection: "column", gap: 40 }}>
          {msgs.map((m) => {
            const p = ease(t, m.at, 0.4);
            return (
              <div key={m.who} style={{ display: "flex", justifyContent: m.side, opacity: p, translate: `0px ${(1 - p) * 50}px` }}>
                <div style={{ display: "flex", gap: 22, alignItems: "flex-start", flexDirection: m.side === "flex-end" ? "row-reverse" : "row" }}>
                  <div style={{ width: 100, height: 100, borderRadius: 50, background: C.card2, border: `3px solid ${m.c}`, display: "grid", placeItems: "center", flex: "none" }}>
                    <Icon name="mask" size={60} color={m.c} />
                  </div>
                  <Card style={{ padding: "22px 32px", borderRadius: 34 }}>
                    <div style={{ fontSize: 32, color: m.c, fontWeight: 700 }}>{m.who}</div>
                    <div style={{ fontSize: 44 }}>{m.text}</div>
                  </Card>
                </div>
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-end", paddingBottom: 430 }}>
        <Rtl style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 54, fontWeight: 700, background: C.card2, border: `3px solid ${C.hl}`, padding: "18px 40px", borderRadius: 999, scale: pop(t, anon, 9), opacity: t > anon ? 1 : 0 }}>
          <Icon name="lock" size={56} color={C.hl} /> ومحدش يعرف إنت مين
        </Rtl>
      </AbsoluteFill>
    </SceneFade>
  );
};

/* ───────────── 11. PAYOFF: «المشكلة عمرها ما كانت فيك… كانت في الطريقة» ───────────── */
export const Payoff: React.FC = () => {
  const [s, e] = SCENES.payoff;
  const t = useT(s);
  const line2 = 59.38;
  const strike = ease(t, line2 - 0.1, 0.35);
  return (
    <SceneFade t={t} from={s} to={e}>
      <AbsoluteFill style={{ background: "#07080C" }} />
      <Center>
        <Rtl style={{ textAlign: "center" }}>
          <div style={{ fontSize: 70, color: C.muted, opacity: ease(t, 56.7, 0.25) * (1 - ease(t, 57.3, 0.3) * 0.6) }}>شفت؟</div>
          <div style={{ fontSize: 104, fontWeight: 700, lineHeight: 1.35, marginTop: 30, opacity: ease(t, 57.4, 0.4), translate: `0px ${(1 - ease(t, 57.4, 0.4)) * 40}px` }}>
            المشكلة عمرها<br />ما كانت فيك.
          </div>
          <div style={{ marginTop: 90, fontSize: 120, fontWeight: 700, opacity: ease(t, line2 - 0.15, 0.25) }}>
            <span style={{ position: "relative", color: C.bad, fontSize: 96, marginInlineEnd: 30, opacity: 1 - strike * 0.5 }}>
              غلط
              <span style={{ position: "absolute", insetInlineStart: -10, top: "52%", height: 12, width: `${strike * 115}%`, background: C.ink, borderRadius: 6, rotate: "-4deg" }} />
            </span>
            <span style={{ color: C.bg }}>
              <Marker p={ease(t, line2 + 0.2, 0.5)}>
                <span style={{ color: ease(t, line2 + 0.2, 0.5) > 0.4 ? C.bg : C.ink }}>الطريقة.</span>
              </Marker>
            </span>
          </div>
        </Rtl>
      </Center>
    </SceneFade>
  );
};

/* ───────────── 12. CLOSING: «… تفرق» ───────────── */
export const Closing: React.FC = () => {
  const [s, e] = SCENES.closing;
  const t = useT(s);
  const b = wordAt(26, 4);
  const tifr = 64.66;
  const big = ease(t, tifr - 0.05, 0.18);
  return (
    <SceneFade t={t} from={s} to={e} outD={0.18}>
      <Background intensity={0.6 + big * 0.8} />
      <Center>
        <Rtl style={{ textAlign: "center", translate: shake(t, tifr + 0.05, 24) }}>
          <div style={{ fontSize: 82, color: C.muted, lineHeight: 1.4, opacity: ease(t, 60.5, 0.4) * (1 - big * 0.7) }}>
            توقّع مش هيذاكر بدالك…
          </div>
          <div style={{ fontSize: 96, fontWeight: 700, lineHeight: 1.4, marginTop: 40, opacity: ease(t, b - 0.1, 0.4) * (1 - big * 0.6) }}>
            بس هيخلّي كل دقيقة
            <br />
            بتذاكرها…
          </div>
          <div style={{ fontSize: 300, fontWeight: 700, color: C.hl, lineHeight: 1.1, marginTop: 30, scale: interpolate(big, [0, 1], [2.4, 1]), opacity: big, textShadow: `0 0 90px ${C.hl}66` }}>تفرق.</div>
        </Rtl>
      </Center>
      <AbsoluteFill style={{ background: "white", opacity: interpolate(t, [tifr, tifr + 0.14], [0.55, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }} />
    </SceneFade>
  );
};

/* ───────────── 13. CTA ───────────── */
export const Cta: React.FC = () => {
  const [s, e] = SCENES.cta;
  const t = useT(s);
  const btn = wordAt(28, 3);
  return (
    <SceneFade t={t} from={s} to={e + 1} inD={0.2}>
      <Background intensity={1.3} />
      <Center>
        <div style={{ position: "absolute", width: 1000, height: 1000, borderRadius: "50%", background: `conic-gradient(from ${t * 30}deg, transparent, ${C.hl}2A, transparent 30%, ${C.brandLight}2A, transparent 60%)`, filter: "blur(14px)", translate: "0px -240px" }} />
        <Rtl style={{ textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center" }}>
          <Logo size={380} style={{ scale: pop(t, 65.4, 10), translate: `0px ${Math.sin(t * 2.4) * 10}px` }} />
          <div style={{ fontSize: 170, fontWeight: 700, marginTop: 10, opacity: ease(t, 65.6, 0.4) }}>توقّع</div>
          <div style={{ marginTop: 60, display: "flex", alignItems: "center", gap: 22, fontSize: 64, fontWeight: 700, color: C.bg, background: C.hl, padding: "34px 64px", borderRadius: 999, scale: pop(t, btn, 10) * (1 + Math.max(0, Math.sin((t - btn) * 5)) * 0.04), opacity: t > btn ? 1 : 0, boxShadow: `0 20px 70px ${C.hl}55` }}>
            ارفع أول محاضرة ←
          </div>
          <div style={{ marginTop: 50, fontSize: 48, color: C.muted, fontFamily: BODY, direction: "ltr", opacity: ease(t, 66.9, 0.4) }}>tawaqqa.gaddedhaeg.com</div>
          <div style={{ marginTop: 18, fontSize: 46, color: C.ink, opacity: ease(t, 67.6, 0.4) }}>وشوف بنفسك.</div>
        </Rtl>
      </Center>
    </SceneFade>
  );
};
