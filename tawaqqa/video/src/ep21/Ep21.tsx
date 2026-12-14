import { Audio } from "@remotion/media";
import { loadFont } from "@remotion/fonts";
import React from "react";
import { AbsoluteFill, Img, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { f } from "../timeline";
import { ease, Logo, pop, shake } from "../ui";
import { L21, VOICE21 } from "./timeline";

/*
 * Episode 21 «خمس مرات… ساعتين» (script: .claude/youtube/scripts/ep21-phone-two-hours.txt). Page edit, no face.
 * Voice at its natural speed (Ibrahim: «الكلام عادي جدًا وليس سريع»). Hook family: shocking number.
 * The hero's countdown DNA, reversed: a «time lost» counter climbs on screen (0 → 23 min → 1:55) and only
 * drops back to 00:00 when the mother loop closes («أوضة تانية»). Mother loop: the card
 * «الحركة اللي بترجّعهم: ████» from frame 1, revealed at ~52 s. Twist ~50%: face-down and silent is not enough
 * (Ward et al. 2017, UT Austin). 23 minutes: Gloria Mark, UC Irvine («حوالي»). The last scene returns to the hook.
 */

const ARABIC = "U+0600-06FF, U+0750-077F, U+08A0-08FF, U+200C-200E, U+FB50-FDFF, U+FE70-FEFC";
await Promise.all([
  loadFont({ family: "Heavy", url: staticFile("fonts/cairo-latin-900-normal.woff2"), weight: "900" }),
  loadFont({ family: "Heavy", url: staticFile("fonts/cairo-arabic-900-normal.woff2"), weight: "900", unicodeRange: ARABIC }),
]);
const H = "Heavy, sans-serif";
const EMO = "Noto Color Emoji";

const RED = "#E5262B";
const GOLD = "#FFC531";
const INK = "#0E0E12";
const NIGHT = "#15131C";
const PAPER = "#FFF8E6";
const GREEN = "#1FBF5B";
const WA = "#075E54";
const BLUE = "#2445C8";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ar = (n: number | string) => String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);

/** Start of word `wi` in line `li` (seconds). */
const w = (li: number, wi = 0) => L21[li].words[Math.min(wi, L21[li].words.length - 1)][1];

const REVEAL = w(23);
const SC = {
  hook: [0, w(2)],
  rescue: [w(2), w(4)],
  research: [w(4), w(5)],
  group: [w(5), w(8)],
  math: [w(8), w(11)],
  share: [w(11), w(13)],
  notfix: [w(13), w(16)],
  twist: [w(16), w(20)],
  comment: [w(20), REVEAL],
  reveal: [REVEAL, w(29)],
  plan: [w(29), w(34)],
  loop: [w(34), VOICE21 + 1.2],
} as const;
type Sc = keyof typeof SC;
const inS = (t: number, k: Sc) => t >= SC[k][0] && t < SC[k][1];

const useAbs = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return frame / fps;
};

const Punch: React.FC<{ t: number; at: number; children: React.ReactNode; bg: string }> = ({ t, at, children, bg }) => (
  <AbsoluteFill style={{ background: bg, overflow: "hidden" }}>
    <AbsoluteFill style={{ scale: interpolate(t, [at, at + 0.22], [1.12, 1], clamp), translate: shake(t, at, 12, 0.25) }}>{children}</AbsoluteFill>
  </AbsoluteFill>
);
const Txt: React.FC<{ children: React.ReactNode; size?: number; color?: string; style?: React.CSSProperties }> = ({ children, size = 120, color = INK, style }) => (
  <div dir="rtl" lang="ar" style={{ fontFamily: H, fontWeight: 900, fontSize: size, lineHeight: 1.2, color, textAlign: "center", ...style }}>{children}</div>
);
const Hit: React.FC<{ t: number; at: number; children: React.ReactNode; from?: number; style?: React.CSSProperties }> = ({ t, at, children, from = 1.8, style }) => (
  <div style={{ opacity: t >= at ? 1 : 0, scale: t >= at ? interpolate(pop(t, at, 10), [0, 1], [from, 1]) : 0, translate: shake(t, at + 0.05, 8, 0.25), ...style }}>{children}</div>
);
const Hl: React.FC<{ children: React.ReactNode; bg?: string; color?: string }> = ({ children, bg = GOLD, color = INK }) => (
  <span style={{ background: bg, color, padding: "0 22px", borderRadius: 18, boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone" }}>{children}</span>
);
const Strike: React.FC<{ t: number; at: number; children: React.ReactNode; color?: string }> = ({ t, at, children, color = RED }) => (
  <span style={{ position: "relative", display: "inline-block" }}>
    {children}
    <span style={{ position: "absolute", right: -10, top: "52%", height: 16, borderRadius: 8, background: color, width: `calc(${interpolate(t, [at, at + 0.25], [0, 100], clamp)}% + 20px)`, rotate: "-4deg" }} />
  </span>
);
const Emo: React.FC<{ e: string; size?: number; style?: React.CSSProperties }> = ({ e, size = 180, style }) => (
  <div style={{ fontFamily: EMO, fontSize: size, lineHeight: 1, ...style }}>{e}</div>
);

/* ─── the «time lost» counter (minutes) ─── */
const lostAt = (t: number) => {
  if (t < w(7)) return 0;
  if (t < w(8, 1)) return interpolate(t, [w(7), w(7) + 0.6], [0, 23], clamp);
  if (t < w(25, 2)) return interpolate(t, [w(8, 1), w(9) + 0.5], [23, 115], clamp);
  if (t < SC.loop[0]) return interpolate(t, [w(25, 2), w(25, 2) + 0.5], [115, 0], clamp);
  return 115;
};
/** «٢٣ دقيقة» under an hour, «١:٥٥» from an hour (no leading Arabic zero: it reads like a dot). */
const hm = (m: number) => { const r = Math.round(m); return r < 60 ? `${ar(r)} د` : ar(`${Math.floor(r / 60)}:${String(r % 60).padStart(2, "0")}`); };

const Hud: React.FC<{ t: number }> = ({ t }) => {
  const m = lostAt(t);
  const saved = t >= w(25, 2) && t < SC.loop[0];
  const big = inS(t, "math") || inS(t, "hook") || inS(t, "loop");
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {!big && (
        <div dir="rtl" style={{ position: "absolute", top: 90, left: 56, padding: "10px 24px", borderRadius: 22, background: saved ? GREEN : m > 0 ? RED : INK, color: "#fff", fontFamily: H, fontWeight: 900, fontSize: 50, boxShadow: "0 12px 30px rgba(0,0,0,.3)", scale: 1 + 0.08 * (1 - ease(t, w(7), 0.3)) * (t >= w(7) ? 1 : 0) }}>
          {saved ? "✓ ضايع " : "⏳ ضايع "}<span dir="ltr" style={{ display: "inline-block" }}>{saved ? "٠" : hm(m)}</span>
        </div>
      )}
      {t < REVEAL + 0.6 && (
        <div dir="rtl" style={{ position: "absolute", top: 86, right: 56, width: 420, padding: "14px 20px", borderRadius: 22, background: "#fff", boxShadow: "0 14px 36px rgba(0,0,0,.35)", border: `5px solid ${INK}`, opacity: 1 - ease(t, REVEAL + 0.3, 0.3), rotate: "2deg" }}>
          <div style={{ fontFamily: H, fontWeight: 900, fontSize: 36, color: INK }}>الحركة اللي بترجّعهم:</div>
          <div style={{ height: 46, marginTop: 6, borderRadius: 10, background: `repeating-linear-gradient(90deg, ${INK} 0 ${20 + 6 * Math.sin(t * 8)}px, #33313d 0 38px)` }} />
        </div>
      )}
    </AbsoluteFill>
  );
};

/** The big «lost» clock (hook, math, loop). */
const BigLost: React.FC<{ t: number; m: number; size?: number; color?: string }> = ({ t, m, size = 260, color = RED }) => (
  <div dir="ltr" style={{ fontFamily: H, fontWeight: 900, fontSize: size, lineHeight: 1, color, letterSpacing: 4, textShadow: `0 0 60px ${color}66`, scale: 1 + 0.03 * Math.max(0, Math.cos((t % 1) * Math.PI * 2)) }}>{hm(m)}</div>
);

/* ═══ 1. hook: «مسكت الموبايل خمس مرات وإنت بتذاكر؟ يبقى ضيّعت ساعتين.» ═══ */
const PHONE_HITS = [0.05, 0.42, 0.9, 1.22, 1.62];
const Hook: React.FC<{ t: number; loop?: boolean }> = ({ t, loop }) => {
  const s = loop ? SC.loop[0] : 0;
  const hits = PHONE_HITS.map((x) => s + x);
  const n = hits.filter((x) => t >= x).length;
  const verdict = loop ? w(35) : w(1);
  return (
    <Punch t={t} at={s} bg={NIGHT}>
      <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 38%, rgba(229,38,43,.25), transparent 60%)" }} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 34, paddingBottom: 240 }}>
        <div dir="rtl" style={{ display: "flex", gap: 14 }}>
          {hits.map((x, i) => (
            <div key={i} style={{ opacity: t >= x ? 1 : 0.12, scale: t >= x ? interpolate(pop(t, x, 9), [0, 1], [2.2, 1]) : 1, translate: shake(t, x, 14, 0.2), rotate: `${(i - 2) * 7}deg` }}><Emo e="📱" size={150} /></div>
          ))}
        </div>
        <Txt size={110} color="#fff">مسكته <Hl>{n >= 3 ? `${ar(n)} مرات` : n === 2 ? "مرتين" : "مرة"}</Hl>؟</Txt>
        {t >= verdict && (
          <Hit t={t} at={verdict} from={2.4}>
            <div style={{ display: "grid", gap: 10, justifyItems: "center" }}>
              <Txt size={84} color="#fff">{loop ? "يعني…" : "يبقى ضيّعت"}</Txt>
              <Txt size={210} color={RED} style={{ lineHeight: 1 }}>ساعتين</Txt>
            </div>
          </Hit>
        )}
        {loop && t >= w(36) && <Hit t={t} at={w(36)}><Txt size={104} color={GOLD}>ولا ٣ ثواني؟ 🚪</Txt></Hit>}
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ 2. rescue: «مش الدقيقة اللي بصّيت فيها… اللي بعدها.» ═══ */
const Rescue: React.FC<{ t: number }> = ({ t }) => {
  const after = t >= w(3);
  return (
    <Punch t={t} at={SC.rescue[0]} bg={INK}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 50, paddingBottom: 240 }}>
        <Txt size={96} color="#fff">مش</Txt>
        <Txt size={130} color="#fff"><Strike t={t} at={w(2, 4) + 0.2}>الدقيقة اللي بصّيت</Strike></Txt>
        {after && <Hit t={t} at={w(3)} from={2.4}><div style={{ display: "grid", justifyItems: "center", gap: 20 }}><Emo e="👀" size={150} /><Txt size={150} color={INK}><Hl>اللي بعدها</Hl></Txt></div></Hit>}
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ 3. research: about 23 minutes to get back (Gloria Mark, UC Irvine) ═══ */
const Research: React.FC<{ t: number }> = ({ t }) => {
  const n = Math.round(interpolate(t, [w(4, 10), w(4, 12)], [0, 23], clamp));
  const refill = interpolate(t, [w(4, 13), w(4, 18) + 0.4], [0.05, 1], clamp);
  return (
    <Punch t={t} at={SC.research[0]} bg={PAPER}>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 300, gap: 40 }}>
        <Hit t={t} at={w(4, 2)}>
          <div dir="ltr" style={{ padding: "16px 34px", borderRadius: 24, background: "#fff", border: `5px solid ${INK}`, boxShadow: "0 16px 40px rgba(0,0,0,.15)" }}>
            <Txt size={52} style={{ fontFamily: H }}>🎓 University of California</Txt>
            <Txt size={38} color="#666">Gloria Mark — UC Irvine</Txt>
          </div>
        </Hit>
        <Txt size={70} style={{ opacity: ease(t, w(4, 9), 0.2) }}>حوالي</Txt>
        <div style={{ display: "flex", alignItems: "baseline", gap: 20, opacity: ease(t, w(4, 10), 0.15) }} dir="rtl">
          <Txt size={300} color={RED} style={{ lineHeight: 0.9 }}>{ar(n)}</Txt>
          <Txt size={100}>دقيقة</Txt>
        </div>
        <div style={{ width: 820, display: "grid", gap: 14, opacity: ease(t, w(4, 13), 0.2) }}>
          <Txt size={56}>🧠 لحد ما ترجع لتركيزك</Txt>
          <div style={{ height: 50, borderRadius: 25, background: "#E3DAC6", overflow: "hidden" }} dir="rtl">
            <div style={{ height: "100%", width: `${refill * 100}%`, background: refill >= 1 ? GREEN : GOLD, borderRadius: 25 }} />
          </div>
        </div>
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ 4. the batch group: one message = a third of an hour ═══ */
const Group: React.FC<{ t: number }> = ({ t }) => {
  const msg = w(6);
  const cost = t >= w(7);
  return (
    <Punch t={t} at={SC.group[0]} bg="#E5DDD5">
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 300, gap: 40 }}>
        <div dir="rtl" style={{ width: 900, borderRadius: 34, overflow: "hidden", boxShadow: "0 30px 70px rgba(0,0,0,.25)", translate: `0 ${(1 - ease(t, SC.group[0], 0.35)) * 160}px` }}>
          <div style={{ background: WA, padding: "24px 30px", display: "flex", gap: 20, alignItems: "center" }}>
            <Emo e="🎓" size={70} />
            <div><Txt size={50} color="#fff" style={{ textAlign: "right" }}>جروب الدفعة 🔥</Txt><Txt size={30} color="#cfe9e4" style={{ textAlign: "right" }}>٢٣٤ عضو</Txt></div>
          </div>
          <div style={{ background: "#ECE5DD", padding: "40px 30px", minHeight: 300 }}>
            {t >= msg && (
              <Hit t={t} at={msg} from={1.4}>
                <div style={{ background: "#fff", borderRadius: 28, padding: "22px 30px", maxWidth: 760 }}>
                  <Txt size={32} color={BLUE} style={{ textAlign: "right" }}>~ واحد من الدفعة</Txt>
                  <Txt size={64} style={{ textAlign: "right" }}>حد معاه ملخص الفصل التالت؟ 😭</Txt>
                </div>
              </Hit>
            )}
          </div>
        </div>
        <div style={{ height: 240, display: "grid", placeItems: "center" }}>
          {cost && <Hit t={t} at={w(7)} from={2.2}><Txt size={120} color={INK}>= <Hl bg={RED} color="#fff">تلت ساعة</Hl> 🕐</Txt></Hit>}
        </div>
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ 5. five times? two hours. and you think you studied six ═══ */
const MathScene: React.FC<{ t: number }> = ({ t }) => {
  const six = t >= w(10);
  return (
    <Punch t={t} at={SC.math[0]} bg={NIGHT}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 40, paddingBottom: 260 }}>
        {!six ? (
          <>
            <div dir="rtl" style={{ display: "flex", gap: 10 }}>
              {[0, 1, 2, 3, 4].map((i) => <div key={i} style={{ opacity: ease(t, w(8) + i * 0.12, 0.1) }}><Txt size={56} color="#fff" style={{ background: "rgba(255,255,255,.1)", borderRadius: 18, padding: "6px 14px" }}>📱 ٢٣</Txt></div>)}
            </div>
            <Txt size={80} color="#fff">× ٥ مرات =</Txt>
            <BigLost t={t} m={lostAt(t)} size={250} />
            {t >= w(9) && <Hit t={t} at={w(9)}><Txt size={140} color={GOLD}>ساعتين</Txt></Hit>}
          </>
        ) : (
          <>
            <Txt size={80} color="#fff">وإنت فاكر إنك ذاكرت</Txt>
            <Hit t={t} at={w(10, 4)} from={2}><Txt size={190} color="#fff"><Strike t={t} at={w(10, 5) + 0.3}>٦ ساعات</Strike></Txt></Hit>
            <Hit t={t} at={w(10, 5) + 0.5}><Txt size={90} color={RED}>منهم ساعتين… موبايل</Txt></Hit>
          </>
        )}
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ 6. share ═══ */
const Share: React.FC<{ t: number }> = ({ t }) => {
  const fly = ease(t, w(11, 3), 0.5);
  return (
    <Punch t={t} at={SC.share[0]} bg={GREEN}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 44, paddingBottom: 300 }}>
        <Txt size={86} color="#fff">صاحبك اللي بيرد في الجروب</Txt>
        <Txt size={104} style={{ lineHeight: 1.4 }}><Hl bg="#fff">وهو بيذاكر 📱</Hl></Txt>
        <div style={{ width: 260, height: 260, borderRadius: "50%", background: "#fff", display: "grid", placeItems: "center", scale: 1 + 0.06 * Math.sin(t * 9), boxShadow: "0 0 0 24px rgba(255,255,255,.25)" }}>
          <svg width="140" height="140" viewBox="0 0 24 24" style={{ translate: `${fly * 30}px ${-fly * 30}px` }}><path d="M3 11.5 21 3l-8.5 18-2.2-7.3L3 11.5Z" fill={GREEN} /></svg>
        </div>
        <Hit t={t} at={w(11)}><Txt size={100}>ابعتهوله 📤</Txt></Hit>
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ 7. not the fix: turning off the internet · face down ═══ */
const NotFix: React.FC<{ t: number }> = ({ t }) => {
  const Row: React.FC<{ at: number; no: number; e: string; text: string }> = ({ at, no, e, text }) => (
    <Hit t={t} at={at} from={1.4}>
      <div dir="rtl" style={{ width: 880, display: "flex", alignItems: "center", gap: 26, padding: "26px 34px", borderRadius: 30, background: "#fff" }}>
        <Emo e={e} size={110} />
        <Txt size={70} style={{ flex: 1, textAlign: "right" }}>{t >= no ? <Strike t={t} at={no}>{text}</Strike> : text}</Txt>
        <Txt size={100} color={RED} style={{ opacity: t >= no ? 1 : 0 }}>✗</Txt>
      </div>
    </Hit>
  );
  return (
    <Punch t={t} at={SC.notfix[0]} bg={INK}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 40, paddingBottom: 260 }}>
        <Txt size={90} color="#fff">طب الحل…؟</Txt>
        <Row at={w(13, 2)} no={w(14)} e="📵" text="تقفل النت" />
        <Row at={w(15, 1)} no={w(15, 4)} e="🔕" text="تقلبه على وشه" />
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ 8. twist: face down + silent on the desk < another room (Ward et al. 2017) ═══ */
const Twist: React.FC<{ t: number }> = ({ t }) => {
  const brain = t >= w(18);
  const bars = ease(t, w(17, 9), 0.6);
  return (
    <Punch t={t} at={SC.twist[0]} bg={brain ? "#2A0A0C" : "#101828"}>
      {!brain ? (
        <AbsoluteFill style={{ alignItems: "center", paddingTop: 290, gap: 36 }}>
          <Hit t={t} at={w(16, 1)}>
            <div dir="ltr" style={{ padding: "14px 32px", borderRadius: 24, background: "#fff", border: `5px solid ${GOLD}` }}>
              <Txt size={48}>🧪 University of Texas</Txt>
              <Txt size={34} color="#666">Ward et al. — 2017</Txt>
            </div>
          </Hit>
          <div dir="rtl" style={{ display: "flex", gap: 40, alignItems: "flex-end", height: 640, marginTop: 20 }}>
            {[
              { e: "📱🔕", label: "جنبه — مقلوب وصامت", h: 0.55, c: RED, at: w(17, 3), tag: "أقل" },
              { e: "🚪", label: "في أوضة تانية", h: 0.9, c: GREEN, at: w(17, 15), tag: "أعلى" },
            ].map((b) => (
              <div key={b.label} style={{ width: 400, display: "grid", justifyItems: "center", gap: 16, opacity: t >= b.at ? 1 : 0.15 }}>
                <Txt size={58} color={b.c} style={{ opacity: bars }}>{b.tag}</Txt>
                <div style={{ width: 220, height: 380 * b.h * Math.max(0.05, bars), borderRadius: "24px 24px 0 0", background: b.c }} />
                <Emo e={b.e} size={110} />
                <Txt size={46} color="#fff">{b.label}</Txt>
              </div>
            ))}
          </div>
          <Txt size={46} color="#9aa" style={{ opacity: bars }}>اختبارات تركيز وذاكرة</Txt>
        </AbsoluteFill>
      ) : (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 40, paddingBottom: 260 }}>
          <Hit t={t} at={w(18)} from={2}><Emo e="🧠" size={260} /></Hit>
          <div style={{ width: 600, height: 44, borderRadius: 22, background: "rgba(255,255,255,.15)", overflow: "hidden" }} dir="rtl">
            <div style={{ height: "100%", width: `${interpolate(t, [w(18), w(19, 1)], [100, 35], clamp)}%`, background: RED }} />
          </div>
          <Txt size={92} color="#fff">بيسحب من دماغك…</Txt>
          {t >= w(19) && <Hit t={t} at={w(19)}><Txt size={140} color={GOLD}>وهو ساكت 🔕</Txt></Hit>}
        </AbsoluteFill>
      )}
    </Punch>
  );
};

/* ═══ 9. comment inside the video, while the loop is still open ═══ */
const Comment: React.FC<{ t: number }> = ({ t }) => (
  <Punch t={t} at={SC.comment[0]} bg={GOLD}>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 44, paddingBottom: 280 }}>
      <Txt size={70}>قبل ما أقولك الحركة 🤫</Txt>
      <Hit t={t} at={w(21)}><Txt size={104}>💬 مسكته كام مرة النهارده؟</Txt></Hit>
      <Hit t={t} at={w(21, 3)} from={2}>
        <div dir="rtl" style={{ display: "flex", alignItems: "center", gap: 24 }}>
          <div style={{ width: 230, height: 190, borderRadius: 36, background: INK, display: "grid", placeItems: "center" }}>
            <Txt size={130} color={GOLD} style={{ opacity: 0.35 + 0.65 * Math.abs(Math.sin(t * 4)) }}>__</Txt>
          </div>
          <Txt size={110}>مرة</Txt>
        </div>
      </Hit>
      <Hit t={t} at={w(22)}><Txt size={84}>الرقم بس 👇</Txt></Hit>
    </AbsoluteFill>
  </Punch>
);

/* ═══ 10. reveal: three seconds — get up, put it in another room ═══ */
const Reveal: React.FC<{ t: number }> = ({ t }) => {
  const open = interpolate(t, [w(24), w(24) + 0.6], [0, 1], clamp);
  const items: [string, number, boolean][] = [["مش جنبك", w(26), false], ["مش في جيبك", w(27), false], ["أوضة تانية", w(28), true]];
  return (
    <Punch t={t} at={SC.reveal[0]} bg={INK}>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 290, gap: 34 }}>
        <Txt size={76} color={GOLD}>🔓 الحركة — ٣ ثواني</Txt>
        <div style={{ position: "relative", width: 920, padding: "40px 30px", borderRadius: 34, background: "#fff", border: `8px solid ${GOLD}` }}>
          <Txt size={110}>قوم 🚶</Txt>
          <Txt size={84} color={GREEN} style={{ opacity: ease(t, w(25), 0.2) }}>وحطه في أوضة تانية 🚪</Txt>
          <div style={{ position: "absolute", inset: 0, borderRadius: 26, background: `repeating-linear-gradient(90deg, ${INK} 0 26px, #33313d 0 46px)`, clipPath: `inset(0 0 0 ${open * 100}%)` }} />
        </div>
        <div style={{ display: "grid", gap: 18, marginTop: 10 }}>
          {items.map(([s, at, ok]) => (
            <Hit key={s} t={t} at={at} from={1.5}>
              <div dir="rtl" style={{ width: 760, display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 34px", borderRadius: 26, background: ok ? GREEN : "rgba(255,255,255,.1)" }}>
                <Txt size={68} color="#fff">{s}</Txt>
                <Txt size={76} color={ok ? "#fff" : RED}>{ok ? "✓" : "✗"}</Txt>
              </div>
            </Hit>
          ))}
        </div>
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ 11. the plan card (save it) + توقّع's real question screen ═══ */
const Plan: React.FC<{ t: number }> = ({ t }) => {
  const app = t >= w(31);
  const steps: [string, string, number][] = [["⏱", "ساعة مذاكرة — الموبايل برّه", w(29)], ["📱", "يرجعلك", w(29, 3)], ["✅", "توقّع: ٥ أسئلة على اللي ذاكرته", w(31)]];
  return (
    <Punch t={t} at={SC.plan[0]} bg="#EEF2FF">
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 280, gap: 26 }}>
        <div dir="rtl" style={{ display: "flex", alignItems: "center", gap: 16 }}><Txt size={64} color={BLUE}>خطة الساعة</Txt><Txt size={52}>🔖 احفظها</Txt></div>
        <div style={{ display: "grid", gap: 16 }}>
          {steps.map(([e, s, at], i) => (
            <Hit key={s} t={t} at={at} from={1.4}>
              <div dir="rtl" style={{ width: 900, display: "flex", alignItems: "center", gap: 22, padding: "18px 30px", borderRadius: 28, background: "#fff", boxShadow: "0 12px 30px rgba(36,69,200,.12)", border: i === 2 ? `5px solid ${BLUE}` : "none" }}>
                <div style={{ width: 80, height: 80, borderRadius: "50%", background: INK, display: "grid", placeItems: "center" }}><Txt size={48} color={GOLD}>{ar(i + 1)}</Txt></div>
                <Emo e={e} size={70} />
                <Txt size={54} style={{ flex: 1, textAlign: "right" }}>{s}</Txt>
              </div>
            </Hit>
          ))}
        </div>
        {app && (
          <div style={{ width: 640, borderRadius: 34, overflow: "hidden", boxShadow: "0 30px 80px rgba(36,69,200,.3)", marginTop: 10, translate: `0 ${(1 - ease(t, w(31), 0.35)) * 140}px`, position: "relative" }}>
            <Img src={staticFile("ep20/question.png")} style={{ width: "100%", display: "block" }} />
            <div style={{ position: "absolute", top: 16, right: 16, display: "flex", gap: 10, alignItems: "center", background: "#fff", padding: "8px 18px", borderRadius: 20 }} dir="rtl"><Logo size={50} /><Txt size={40} color={BLUE}>توقّع</Txt></div>
          </div>
        )}
        {t >= w(33) && <Hit t={t} at={w(33)}><Txt size={58} style={{ background: GOLD, padding: "8px 30px", borderRadius: 22 }}>الساعة اتحسبت… ولا لأ؟</Txt></Hit>}
      </AbsoluteFill>
    </Punch>
  );
};

/** Word captions in the bottom-middle band, only on the scenes where the screen isn't already the words. */
const Caption: React.FC<{ t: number }> = ({ t }) => {
  if (!(["research", "twist", "share"] as Sc[]).some((k) => inS(t, k))) return null;
  if (inS(t, "twist") && t >= w(18)) return null;
  const line = L21.find((l) => t >= l.from - 0.05 && t <= l.to + 0.15);
  if (!line) return null;
  const words = line.words;
  const idx = words.findIndex((x) => t < x[2]);
  const cur = idx === -1 ? words.length - 1 : idx;
  const start = Math.floor(cur / 5) * 5;
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-end", paddingBottom: 380 }}>
      <div dir="rtl" style={{ maxWidth: 960, textAlign: "center", fontFamily: H, fontWeight: 900, fontSize: 54, lineHeight: 1.4, padding: "12px 30px", borderRadius: 24, background: "rgba(10,10,14,.84)" }}>
        {words.slice(start, start + 5).map(([txt, a, b], i) => <span key={i} style={{ display: "inline-block", marginInline: 8, color: t >= a && t < b + 0.05 ? GOLD : "#fff", opacity: t >= a ? 1 : 0.4 }}>{txt}</span>)}
      </div>
    </AbsoluteFill>
  );
};

const K = (name: string) => staticFile(`sfx/kit/${name}.mp3`);
const sfx = (sec: number) => f(Math.max(0, sec));
const S = ({ at, name, v = 0.5 }: { at: number; name: string; v?: number }) => (
  <Sequence name={`sfx ${name} ${at.toFixed(2)}`} from={sfx(at)}><Audio src={K(name)} volume={v} /></Sequence>
);

export const Ep21: React.FC = () => {
  const t = useAbs();
  const end = VOICE21 + 0.7;
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {inS(t, "hook") && <Hook t={t} />}
      {inS(t, "rescue") && <Rescue t={t} />}
      {inS(t, "research") && <Research t={t} />}
      {inS(t, "group") && <Group t={t} />}
      {inS(t, "math") && <MathScene t={t} />}
      {inS(t, "share") && <Share t={t} />}
      {inS(t, "notfix") && <NotFix t={t} />}
      {inS(t, "twist") && <Twist t={t} />}
      {inS(t, "comment") && <Comment t={t} />}
      {inS(t, "reveal") && <Reveal t={t} />}
      {inS(t, "plan") && <Plan t={t} />}
      {t >= SC.loop[0] && t < end && <Hook t={t} loop />}
      {t >= end && <Hook t={0.3} />}
      {t < end && <Hud t={t} />}
      <Caption t={t} />

      <Audio src={staticFile("ep21-voice.mp3")} />
      <Sequence name="bed pulse" from={sfx(SC.research[0])} durationInFrames={sfx(SC.share[0] - SC.research[0])}><Audio src={staticFile("sfx/heart.wav")} loop volume={0.14} /></Sequence>
      <Sequence name="bed rise" from={sfx(SC.notfix[0])} durationInFrames={sfx(SC.twist[0] - SC.notfix[0])}><Audio src={K("riser-4s-soft")} volume={0.28} /></Sequence>

      {PHONE_HITS.map((x, i) => <S key={`p${i}`} at={x} name={i === 0 ? "cinematic-slam-massive" : "phone-vibrate-table"} v={i === 0 ? 0.7 : 0.5} />)}
      <S at={w(1)} name="impact-heavy-hard" v={0.55} />
      <S at={SC.rescue[0]} name="whoosh-fast-hard" v={0.35} />
      <S at={w(2, 4) + 0.2} name="writing-marker-draw" v={0.45} />
      <S at={w(3)} name="pop-large-in" v={0.4} />
      <S at={SC.research[0]} name="swish-medium" v={0.35} />
      <S at={w(4, 2)} name="pop-medium-in" v={0.35} />
      <Sequence name="count 23" from={sfx(w(4, 10))} durationInFrames={sfx(1.0)}><Audio src={K("time-clock-fast")} volume={0.4} /></Sequence>
      <S at={w(4, 12)} name="impact-medium-firm" v={0.45} />
      <S at={SC.group[0]} name="whoosh-fast-medium" v={0.35} />
      <S at={w(6)} name="notification-message-in-clear" v={0.6} />
      <S at={w(7)} name="cinematic-slam-big" v={0.5} />
      <S at={SC.math[0]} name="whoosh-fast-hard" v={0.35} />
      <Sequence name="count 1:55" from={sfx(w(8, 1))} durationInFrames={sfx(w(9) + 0.5 - w(8, 1))}><Audio src={K("time-clock-fast")} loop volume={0.4} /></Sequence>
      <S at={w(9)} name="boom-hit-strong" v={0.5} />
      <S at={w(10, 4)} name="pop-large-in" v={0.35} />
      <S at={w(10, 5) + 0.3} name="writing-marker-draw" v={0.45} />
      <S at={SC.share[0]} name="whoosh-fast-hard" v={0.35} />
      <S at={w(11, 3)} name="notification-message-out-clear" v={0.45} />
      <S at={SC.notfix[0]} name="swish-medium" v={0.35} />
      <S at={w(14)} name="notification-error-clear" v={0.45} />
      <S at={w(15, 4)} name="notification-error-clear" v={0.45} />
      <S at={SC.twist[0] - 0.05} name="reverse-whoosh-medium-strong" v={0.45} />
      <S at={w(16, 1)} name="pop-medium-in" v={0.35} />
      <S at={w(17, 9)} name="digital-scan-clear" v={0.35} />
      <S at={w(17, 15)} name="notification-success-pluck" v={0.4} />
      <S at={w(18)} name="digital-power-down" v={0.45} />
      <S at={w(19)} name="cinematic-slam-big" v={0.55} />
      <S at={SC.comment[0]} name="whoosh-fast-medium" v={0.35} />
      <S at={w(21)} name="pop-large-in" v={0.4} />
      <S at={w(21, 3)} name="keyboard-letter-medium" v={0.45} />
      <S at={REVEAL} name="whoosh-fast-hard" v={0.35} />
      <S at={w(24)} name="digital-decrypt" v={0.45} />
      <S at={w(25, 2)} name="notification-success-ding-ding" v={0.45} />
      <S at={w(26)} name="notification-failure-knock" v={0.35} />
      <S at={w(27)} name="notification-failure-knock" v={0.35} />
      <S at={w(28)} name="notification-success-sparkle" v={0.45} />
      <S at={SC.plan[0]} name="swish-medium" v={0.35} />
      <S at={w(29, 3)} name="pop-medium-in" v={0.35} />
      <S at={w(31)} name="sting-tech-short" v={0.4} />
      <S at={w(33)} name="pop-large-in" v={0.35} />
      <S at={SC.loop[0]} name="cinematic-slam-big" v={0.5} />
      <S at={w(35)} name="impact-heavy-hard" v={0.45} />
      <S at={w(36)} name="pop-large-in" v={0.4} />
    </AbsoluteFill>
  );
};
