import { Audio } from "@remotion/media";
import { loadFont } from "@remotion/fonts";
import React from "react";
import { AbsoluteFill, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { f } from "../timeline";
import { ease, Logo, pop, shake } from "../ui";
import { L23, VOICE23 } from "./timeline";

/*
 * Episode 23 «حلّيت ٣٠ مسألة… ووقفت في الامتحان» (script: .claude/youtube/scripts/ep23-in-order.txt). Page edit, no face.
 * Hook family: belief-break (20 challenge · 21 number · 22 group voice note). Ibrahim, 15 Dec: «واقعي بشكل واضح بدون ألغاز»,
 * so no redacted cards: every open question is said in plain words. Mother loop «ليه وقفت؟ وأعمل إيه؟» closes on the
 * plan card. Twist ~60%: in practice the in-order group did BETTER. Source on screen: Rohrer & Taylor 2007
 * (Instructional Science), University of South Florida. CTA only promises what works today: ask توقّع.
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
const NIGHT = "#14131B";
const PAPER = "#FFF8E6";
const GREEN = "#1FBF5B";
const BLUE = "#2445C8";
const PURPLE = "#8B3FD9";
const WA = "#075E54";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ar = (n: number | string) => String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);

/** Start of word `wi` in line `li` (seconds). */
const w = (li: number, wi = 0) => L23[li].words[Math.min(wi, L23[li].words.length - 1)][1];

const END = VOICE23 + 0.7;
const SC = {
  hook: [0, w(1)],
  rescue: [w(1), w(2)],
  why: [w(2), w(3)],
  order: [w(3), w(4)],
  exam: [w(4), w(6)],
  share: [w(6), w(7)],
  study: [w(7), w(10)],
  result: [w(10), w(11)],
  twist: [w(11), w(13)],
  comment: [w(13), w(14)],
  plan: [w(14), w(17)],
  ask: [w(17), w(18)],
  loop: [w(18), END],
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

/* A problem card from the ملزمة: lesson number + colour (one colour per law). */
const LESSON: Record<number, string> = { 1: BLUE, 3: "#E08A00", 7: PURPLE };
const Prob: React.FC<{ lesson: number; n: number; done?: boolean; wrong?: boolean; width?: number; label?: boolean }> = ({ lesson, n, done, wrong, width = 280, label = true }) => (
  <div dir="rtl" style={{ width, height: 120, borderRadius: 22, background: "#fff", border: `6px solid ${LESSON[lesson]}`, display: "flex", alignItems: "center", gap: 14, padding: "0 18px", boxShadow: "0 10px 24px rgba(0,0,0,.18)" }}>
    <div style={{ width: 66, height: 66, borderRadius: 16, background: LESSON[lesson], display: "grid", placeItems: "center" }}><Txt size={38} color="#fff">{ar(n)}</Txt></div>
    {label && <Txt size={36} color={LESSON[lesson]} style={{ flex: 1, textAlign: "right" }}>درس {ar(lesson)}</Txt>}
    {done && <Txt size={56} color={GREEN}>✓</Txt>}
    {wrong && <Txt size={56} color={RED}>✗</Txt>}
  </div>
);

/* ═══ hook: «حلّيت تلاتين مسألة ورا بعض… كلهم صح.» — ticks race 1 → 30 on a ملزمة page ═══ */
const Hook: React.FC<{ t: number; loop?: boolean }> = ({ t, loop }) => {
  const s = loop ? SC.loop[0] : 0;
  const n = Math.round(interpolate(t, [s + 0.05, s + 1.7], [1, 30], clamp));
  const ok = loop ? t >= w(18, 4) : t >= w(0, 5);
  return (
    <Punch t={t} at={s} bg={PAPER}>
      <AbsoluteFill style={{ backgroundImage: "repeating-linear-gradient(0deg, transparent 0 58px, rgba(36,69,200,.12) 58px 60px)" }} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 300, gap: 26 }}>
        <div dir="rtl" style={{ padding: "10px 34px", borderRadius: 20, background: LESSON[3], rotate: "-2deg" }}><Txt size={54} color="#fff">ملزمة المستر · الدرس التالت</Txt></div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 130px)", gap: 14, direction: "rtl" }}>
          {Array.from({ length: 30 }, (_, i) => (
            <div key={i} style={{ height: loop ? 66 : 96, borderRadius: 16, background: i < n ? "#E9F9EF" : "#fff", border: `4px solid ${i < n ? GREEN : "#ddd"}`, display: "grid", placeItems: "center", scale: i === n - 1 ? 1.15 : 1 }}>
              <Txt size={46} color={i < n ? GREEN : "#bbb"}>{i < n ? "✓" : ar(i + 1)}</Txt>
            </div>
          ))}
        </div>
        <div dir="ltr" style={{ fontFamily: H, fontWeight: 900, fontSize: loop ? 150 : 230, lineHeight: 1, color: GREEN, textShadow: "0 0 50px rgba(31,191,91,.35)" }}>{ar(n)}/{ar(30)}</div>
        {ok && !loop && <Hit t={t} at={w(0, 5)} style={{ marginTop: 20 }}><Txt size={110}><Hl bg={GREEN} color="#fff">كلهم صح ✓</Hl></Txt></Hit>}
        {loop && <Hit t={t} at={w(18)}><Txt size={64}>الامتحان مش هيجيلك بالترتيب</Txt></Hit>}
        {ok && loop && <Hit t={t} at={w(18, 4)} style={{ marginTop: 30 }}><Txt size={110}><Hl bg={RED} color="#fff">ماتذاكرش بالترتيب</Hl></Txt></Hit>}
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ rescue: «وأول مسألة في الامتحان… وقفت قدامها.» ═══ */
const Rescue: React.FC<{ t: number }> = ({ t }) => {
  const s = SC.rescue[0];
  const blink = Math.floor(t * 2.5) % 2 === 0;
  return (
    <Punch t={t} at={s} bg={NIGHT}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 300, gap: 40 }}>
        <div style={{ width: 860, borderRadius: 28, background: "#fff", padding: "40px 46px", translate: `0 ${(1 - ease(t, s, 0.35)) * -700}px`, rotate: "1.5deg", boxShadow: "0 30px 80px rgba(0,0,0,.5)" }}>
          <Txt size={52} style={{ textAlign: "right" }}>امتحان آخر الترم</Txt>
          <div style={{ height: 6, background: INK, margin: "18px 0 26px", borderRadius: 3 }} />
          <Txt size={60} style={{ textAlign: "right" }}>س١: احسب …</Txt>
          <div dir="rtl" style={{ marginTop: 30, height: 110, borderRadius: 18, border: "4px dashed #bbb", display: "flex", alignItems: "center", padding: "0 26px" }}>
            <div style={{ width: 8, height: 70, background: INK, opacity: blink ? 1 : 0 }} />
          </div>
        </div>
        <Hit t={t} at={w(1, 4)}><Txt size={170} color={RED}>✗ وقفت</Txt></Hit>
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ why: «ومش علشان إنت مش فاهم. علشان إنت حلّيت بالترتيب.» ═══ */
const Why: React.FC<{ t: number }> = ({ t }) => (
  <Punch t={t} at={SC.why[0]} bg={PAPER}>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 60, paddingBottom: 200 }}>
      <Txt size={110}><Strike t={t} at={w(2, 4)}>مش فاهم</Strike></Txt>
      <Hit t={t} at={w(2, 5)}><Txt size={96}>علشان حلّيت</Txt></Hit>
      <Hit t={t} at={w(2, 8)}><Txt size={170}><Hl>بالترتيب</Hl></Txt></Hit>
    </AbsoluteFill>
  </Punch>
);

/* ═══ order: the ملزمة, lesson by lesson — 30 problems on one law ═══ */
const Order: React.FC<{ t: number }> = ({ t }) => {
  const s = SC.order[0];
  return (
    <Punch t={t} at={s} bg="#F3F5FF">
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 300, gap: 22 }}>
        <Txt size={74}>الملزمة: <Hl>درس درس</Hl></Txt>
        <div dir="rtl" style={{ display: "flex", gap: 22 }}>
          {[1, 3, 7].map((l, c) => (
            <div key={l} style={{ display: "grid", gap: 14, opacity: ease(t, s + 0.15 * c, 0.3) }}>
              <div style={{ padding: "6px 0", borderRadius: 16, background: LESSON[l] }}><Txt size={40} color="#fff">درس {ar(l)}</Txt></div>
              {[1, 2, 3, 4, 5].map((k) => <Prob key={k} lesson={l} n={k} label={false} width={290} done={t >= w(3, 4) + 0.12 * (k + c * 5)} />)}
            </div>
          ))}
        </div>
        {t >= w(3, 7) && <Hit t={t} at={w(3, 7)} style={{ marginTop: 30 }}><Txt size={70}>نفس القانون…</Txt><Txt size={80} style={{ marginTop: 10 }}><Hl bg={GREEN} color="#fff">عارف هتستخدم إيه</Hl></Txt></Hit>}
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ exam: «بيجي متلخبط: التالت، الأول، السابع» → «أنهي قانون؟» ═══ */
const MIX: [number, number][] = [[3, 1], [1, 2], [7, 3], [3, 4], [7, 5], [1, 6]];
const Exam: React.FC<{ t: number }> = ({ t }) => {
  const s = SC.exam[0];
  const which = t >= w(5);
  const hits = [w(4, 7), w(4, 10), w(4, 13)];
  return (
    <Punch t={t} at={s} bg={NIGHT}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 300, gap: 26 }}>
        <Txt size={80} color="#fff">الامتحان؟ <Hl bg={RED} color="#fff">متلخبط</Hl></Txt>
        <div dir="rtl" style={{ display: "grid", gridTemplateColumns: "repeat(2, 420px)", gap: 22 }}>
          {MIX.map(([l, n], i) => {
            const at = i < 3 ? hits[i] : hits[2] + 0.2 * (i - 2);
            return (
              <div key={i} style={{ opacity: t >= at ? 1 : 0.15, scale: t >= at ? interpolate(pop(t, at, 10), [0, 1], [1.5, 1]) : 0.9, rotate: `${((i * 37) % 7) - 3}deg` }}>
                <Prob lesson={l} n={n} width={420} label={!which} />
              </div>
            );
          })}
        </div>
        {which && <Hit t={t} at={w(5, 5)}><Txt size={120} color="#fff">أنهي <Hl>قانون</Hl>؟ 🤔</Txt></Hit>}
        {which && <Hit t={t} at={w(5, 3)} from={1.3}><Txt size={54} color="#ccc">الصعب مش الحل…</Txt></Hit>}
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ share: «ابعته لصاحبك اللي خلّص الملزمة ومطمّن… قبل الامتحان، مش بعده.» ═══ */
const Share: React.FC<{ t: number }> = ({ t }) => {
  const s = SC.share[0];
  return (
    <Punch t={t} at={s} bg="#E7F5EE">
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 300, gap: 40 }}>
        <div dir="rtl" style={{ width: 860, borderRadius: 30, overflow: "hidden", boxShadow: "0 20px 60px rgba(7,94,84,.25)", translate: `0 ${(1 - ease(t, s, 0.3)) * 200}px` }}>
          <div style={{ background: WA, padding: "22px 30px", display: "flex", alignItems: "center", gap: 18 }}>
            <Emo e="😎" size={70} />
            <Txt size={46} color="#fff">صاحبك اللي خلّص الملزمة</Txt>
          </div>
          <div style={{ background: "#ECE5DD", padding: 30, display: "grid", gap: 16 }}>
            <div style={{ justifySelf: "start", background: "#fff", borderRadius: 18, padding: "14px 24px" }}><Txt size={44}>خلّصت الملزمة كلها 💪 مطمّن</Txt></div>
            {t >= w(6, 8) && <div style={{ justifySelf: "end", background: "#DCF8C6", borderRadius: 18, padding: "14px 24px", scale: pop(t, w(6, 8), 10) }}><Txt size={44}>▶️ شوف ده الأول</Txt></div>}
          </div>
        </div>
        <Hit t={t} at={w(6, 8)}><Txt size={90}><Hl>قبل</Hl> الامتحان… مش بعده</Txt></Hit>
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ study: USF experiment — in order vs mixed, then a test a week later ═══ */
const Study: React.FC<{ t: number }> = ({ t }) => {
  const s = SC.study[0];
  const seq = (list: number[], at: number) => (
    <div dir="rtl" style={{ display: "flex", gap: 10, justifyContent: "center" }}>
      {list.map((l, i) => <div key={i} style={{ width: 92, height: 92, borderRadius: 16, background: LESSON[l], opacity: t >= at + 0.08 * i ? 1 : 0.1 }} />)}
    </div>
  );
  return (
    <Punch t={t} at={s} bg="#F7F7FB">
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 300, gap: 30 }}>
        <div dir="ltr" style={{ padding: "12px 30px", borderRadius: 18, background: INK, color: "#fff", fontFamily: H, fontWeight: 900, fontSize: 40 }}>University of South Florida · Rohrer &amp; Taylor (2007)</div>
        <Txt size={64}>نفس المسائل… <Hl>بطريقتين</Hl></Txt>
        <div style={{ display: "grid", gap: 34, marginTop: 10 }}>
          <div style={{ opacity: t >= w(8) ? 1 : 0.15 }}>
            <Txt size={56} color={BLUE}>مجموعة ١: بالترتيب</Txt>
            {seq([1, 1, 1, 3, 3, 3, 7, 7, 7], w(8, 1))}
          </div>
          <div style={{ opacity: t >= w(8, 6) ? 1 : 0.15 }}>
            <Txt size={56} color={PURPLE}>مجموعة ٢: متلخبط</Txt>
            {seq([3, 1, 7, 1, 7, 3, 7, 3, 1], w(8, 7))}
          </div>
        </div>
        {t >= w(9) && <Hit t={t} at={w(9)}><Txt size={90}>📅 بعد <Hl>أسبوع</Hl>: امتحان</Txt></Hit>}
      </AbsoluteFill>
    </Punch>
  );
};

/* Two bars (percent), growing from `at`. */
const Bars: React.FC<{ t: number; items: { label: string; v: number; color: string; at: number; num?: boolean }[]; max?: number }> = ({ t, items, max = 100 }) => (
  <div dir="rtl" style={{ display: "flex", gap: 90, alignItems: "flex-end", height: 760 }}>
    {items.map((it) => {
      const p = ease(t, it.at, 0.6);
      return (
        <div key={it.label} style={{ display: "grid", justifyItems: "center", gap: 14 }}>
          {it.num !== false && <Txt size={110} color={it.color} style={{ opacity: p }}>{ar(Math.round(it.v * p))}٪</Txt>}
          <div style={{ width: 260, height: (600 * it.v * p) / max, background: it.color, borderRadius: "26px 26px 0 0" }} />
          <Txt size={54}>{it.label}</Txt>
        </div>
      );
    })}
  </div>
);

/* ═══ result: 20% vs 63% ═══ */
const Result: React.FC<{ t: number }> = ({ t }) => (
  <Punch t={t} at={SC.result[0]} bg={PAPER}>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 300, gap: 20 }}>
      <Txt size={68}>امتحان بعد أسبوع</Txt>
      <Bars t={t} items={[{ label: "بالترتيب", v: 20, color: RED, at: w(10, 4) }, { label: "متلخبط", v: 63, color: GREEN, at: w(10, 10) }]} />
      <div dir="ltr" style={{ fontFamily: H, fontWeight: 900, fontSize: 32, color: "#777" }}>Rohrer &amp; Taylor (2007), Instructional Science</div>
    </AbsoluteFill>
  </Punch>
);

/* ═══ twist: in PRACTICE the in-order group did better → the feeling is the trap ═══ */
const Twist: React.FC<{ t: number }> = ({ t }) => {
  const trap = t >= w(12);
  return (
    <Punch t={t} at={trap ? w(12) : SC.twist[0]} bg={trap ? NIGHT : "#FFF3D6"}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 300, gap: 24 }}>
        {!trap && <>
          <Txt size={80}>والغريبة؟ <Hl>وهما بيتدرّبوا</Hl></Txt>
          <Bars t={t} items={[{ label: "بالترتيب", v: 90, color: BLUE, at: w(11, 3), num: false }, { label: "متلخبط", v: 60, color: PURPLE, at: w(11, 3), num: false }]} />
          {t >= w(11, 6) && <Hit t={t} at={w(11, 6)}><Txt size={86}>اللي بالترتيب كانوا <Hl bg={BLUE} color="#fff">أحسن</Hl></Txt></Hit>}
        </>}
        {trap && <>
          <div style={{ marginTop: 120 }}><Emo e="😎" size={220} /></div>
          <Txt size={84} color="#fff">إحساسك إنك <Hl>جامد</Hl></Txt>
          <Hit t={t} at={w(12, 8)}><Txt size={190} color={RED}>⚠️ هو الفخ</Txt></Hit>
        </>}
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ comment: one word ═══ */
const Comment: React.FC<{ t: number }> = ({ t }) => {
  const s = SC.comment[0];
  return (
    <Punch t={t} at={s} bg="#F2F2F7">
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 300, gap: 50 }}>
        <Txt size={90}>💬 اكتب في الكومنت</Txt>
        <div dir="rtl" style={{ display: "flex", gap: 40 }}>
          <Hit t={t} at={w(13, 5)}><div style={{ padding: "30px 50px", borderRadius: 40, background: BLUE }}><Txt size={80} color="#fff">بالترتيب</Txt></div></Hit>
          <Hit t={t} at={w(13, 7)}><div style={{ padding: "30px 50px", borderRadius: 40, background: PURPLE }}><Txt size={80} color="#fff">متلخبط</Txt></div></Hit>
        </div>
        <Hit t={t} at={w(13, 8)}><Txt size={70}><Hl>كلمة واحدة</Hl> بس</Txt></Hit>
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ plan card (save it) — closes the mother loop ═══ */
const Plan: React.FC<{ t: number }> = ({ t }) => {
  const steps: [string, string, number][] = [
    ["📚", "مسألتين من كل درس (٣ دروس)", w(14, 4)],
    ["🔀", "اخلطهم", w(14, 13)],
    ["❓", "قبل الحل: «دي من أنهي درس؟»", w(15, 5)],
    ["🐢", "هتبقى أبطأ… يعني شغالة", w(16)],
  ];
  return (
    <Punch t={t} at={SC.plan[0]} bg="#EEF2FF">
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 300, gap: 24 }}>
        <div dir="rtl" style={{ display: "flex", alignItems: "center", gap: 16 }}><Txt size={66} color={BLUE}>خطة النهارده</Txt><Txt size={52}>🔖 احفظها</Txt></div>
        <div style={{ display: "grid", gap: 16 }}>
          {steps.map(([e, s, at], i) => (
            <Hit key={s} t={t} at={at} from={1.4}>
              <div dir="rtl" style={{ width: 940, display: "flex", alignItems: "center", gap: 22, padding: "20px 30px", borderRadius: 28, background: "#fff", boxShadow: "0 12px 30px rgba(36,69,200,.12)", border: i === 2 ? `5px solid ${BLUE}` : "none" }}>
                <div style={{ width: 80, height: 80, borderRadius: "50%", background: INK, display: "grid", placeItems: "center" }}><Txt size={48} color={GOLD}>{ar(i + 1)}</Txt></div>
                <Emo e={e} size={66} />
                <Txt size={52} style={{ flex: 1, textAlign: "right" }}>{s}</Txt>
              </div>
            </Hit>
          ))}
        </div>
        {t >= w(14, 13) && (
          <div dir="rtl" style={{ display: "flex", gap: 14, marginTop: 20 }}>
            {[3, 1, 7, 1, 7, 3].map((l, i) => <div key={i} style={{ translate: `${Math.sin((t - i) * 3) * 6 * (1 - ease(t, w(14, 13) + 0.8, 0.4))}px 0` }}><Prob lesson={l} n={i + 1} width={140} label={false} /></div>)}
          </div>
        )}
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ ask: «ولو وقفت في مسألة… اسأل توقّع، ويشرحهالك خطوة خطوة» (illustration of the chat) ═══ */
const Ask: React.FC<{ t: number }> = ({ t }) => {
  const s = SC.ask[0];
  const bot = t >= w(17, 8);
  return (
    <Punch t={t} at={s} bg="#F5F7FF">
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 300, gap: 30 }}>
        <div dir="rtl" style={{ display: "flex", alignItems: "center", gap: 18 }}><Logo size={90} /><Txt size={78} color={BLUE}>اسأل توقّع</Txt></div>
        <div dir="rtl" style={{ width: 880, borderRadius: 34, background: "#fff", padding: 34, display: "grid", gap: 20, boxShadow: "0 24px 60px rgba(36,69,200,.18)" }}>
          <div style={{ justifySelf: "start", background: BLUE, borderRadius: 24, padding: "16px 26px" }}><Txt size={44} color="#fff">وقفت في المسألة دي… أبدأ منين؟</Txt></div>
          {bot && (
            <div style={{ justifySelf: "end", background: "#F1F3F9", borderRadius: 24, padding: "18px 26px", display: "grid", gap: 10, scale: pop(t, w(17, 8), 10) }}>
              {["١. اكتب المعطيات والمطلوب", "٢. المطلوب ده في أنهي درس؟", "٣. يبقى القانون…"].map((x, i) => (
                <Txt key={x} size={42} style={{ textAlign: "right", opacity: ease(t, w(17, 10) + 0.35 * i, 0.3) }}>{x}</Txt>
              ))}
            </div>
          )}
        </div>
        {t >= w(17, 11) && <Hit t={t} at={w(17, 11)}><Txt size={80}><Hl>خطوة خطوة</Hl></Txt></Hit>}
      </AbsoluteFill>
    </Punch>
  );
};

/** Word captions in the bottom band, on the talk-heavy scenes. */
const Caption: React.FC<{ t: number }> = ({ t }) => {
  if (!(["order", "exam", "study", "plan", "twist"] as Sc[]).some((k) => inS(t, k))) return null;
  const line = L23.find((l) => t >= l.from - 0.05 && t <= l.to + 0.15);
  if (!line) return null;
  const words = line.words;
  const idx = words.findIndex((x) => t < x[2]);
  const cur = idx === -1 ? words.length - 1 : idx;
  const start = Math.floor(cur / 5) * 5;
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-end", paddingBottom: 300 }}>
      <div dir="rtl" style={{ maxWidth: 960, textAlign: "center", fontFamily: H, fontWeight: 900, fontSize: 52, lineHeight: 1.4, padding: "12px 30px", borderRadius: 24, background: "rgba(10,10,14,.84)" }}>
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

export const Ep23: React.FC = () => {
  const t = useAbs();
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {inS(t, "hook") && <Hook t={t} />}
      {inS(t, "rescue") && <Rescue t={t} />}
      {inS(t, "why") && <Why t={t} />}
      {inS(t, "order") && <Order t={t} />}
      {inS(t, "exam") && <Exam t={t} />}
      {inS(t, "share") && <Share t={t} />}
      {inS(t, "study") && <Study t={t} />}
      {inS(t, "result") && <Result t={t} />}
      {inS(t, "twist") && <Twist t={t} />}
      {inS(t, "comment") && <Comment t={t} />}
      {inS(t, "plan") && <Plan t={t} />}
      {inS(t, "ask") && <Ask t={t} />}
      {t >= SC.loop[0] && t < END && <Hook t={t} loop />}
      {t >= END && <Hook t={0.3} />}
      <Caption t={t} />

      <Audio src={staticFile("ep23-voice.mp3")} />
      <Sequence name="bed pulse" from={sfx(SC.order[0])} durationInFrames={sfx(SC.share[0] - SC.order[0])}><Audio src={staticFile("sfx/heart.wav")} loop volume={0.12} /></Sequence>
      <Sequence name="bed rise" from={sfx(w(9))} durationInFrames={sfx(SC.result[0] - w(9))}><Audio src={K("riser-2s-soft")} volume={0.3} /></Sequence>
      <Sequence name="bed rise 2" from={sfx(w(10, 7))} durationInFrames={sfx(SC.twist[0] - w(10, 7))}><Audio src={K("riser-2s-soft")} volume={0.22} /></Sequence>

      <S at={0} name="cinematic-slam-massive" v={0.65} />
      <Sequence name="ticks" from={0} durationInFrames={sfx(1.7)}><Audio src={K("writing-pen-tick")} loop volume={0.4} /></Sequence>
      <S at={w(0, 5)} name="notification-success-ding-ding" v={0.45} />
      <S at={SC.rescue[0]} name="whoosh-fast-hard" v={0.4} />
      <S at={w(1, 4)} name="impact-heavy-hard" v={0.6} />
      <S at={SC.why[0]} name="swish-medium" v={0.35} />
      <S at={w(2, 4)} name="writing-marker-draw" v={0.45} />
      <S at={w(2, 8)} name="boom-hit-strong" v={0.5} />
      <S at={SC.order[0]} name="whoosh-fast-medium" v={0.35} />
      <Sequence name="order ticks" from={sfx(w(3, 4))} durationInFrames={sfx(1.9)}><Audio src={K("writing-pencil-tick")} loop volume={0.35} /></Sequence>
      <S at={w(3, 7)} name="pop-large-in" v={0.35} />
      <S at={SC.exam[0]} name="reverse-whoosh-medium-strong" v={0.4} />
      <S at={w(4, 3)} name="cinematic-slam-big" v={0.45} />
      <S at={w(4, 7)} name="pop-medium-in" v={0.4} />
      <S at={w(4, 10)} name="pop-medium-in" v={0.4} />
      <S at={w(4, 13)} name="pop-medium-in" v={0.4} />
      <S at={w(5, 5)} name="notification-error-clear" v={0.45} />
      <S at={SC.share[0]} name="whoosh-fast-hard" v={0.35} />
      <S at={w(6, 8)} name="notification-message-out-clear" v={0.5} />
      <S at={SC.study[0]} name="swish-medium" v={0.35} />
      <S at={w(8, 1)} name="keyboard-typing-quick-short" v={0.35} />
      <S at={w(8, 7)} name="keyboard-typing-quick-short" v={0.35} />
      <S at={w(9)} name="pop-large-in" v={0.4} />
      <S at={SC.result[0]} name="whoosh-fast-hard" v={0.35} />
      <S at={w(10, 4)} name="notification-failure-knock" v={0.5} />
      <S at={w(10, 10)} name="boom-hit-strong" v={0.55} />
      <S at={SC.twist[0] - 0.05} name="reverse-whoosh-medium-strong" v={0.45} />
      <S at={w(11, 6)} name="pop-large-in" v={0.4} />
      <S at={w(12)} name="digital-power-down" v={0.4} />
      <S at={w(12, 8)} name="cinematic-slam-big" v={0.6} />
      <S at={SC.comment[0]} name="whoosh-fast-medium" v={0.35} />
      <S at={w(13, 5)} name="pop-large-in" v={0.4} />
      <S at={w(13, 7)} name="pop-large-in" v={0.4} />
      <S at={SC.plan[0]} name="swish-medium" v={0.35} />
      <S at={w(14, 4)} name="pop-medium-in" v={0.35} />
      <S at={w(14, 13)} name="swish-hard" v={0.4} />
      <S at={w(15, 5)} name="pop-medium-in" v={0.35} />
      <S at={w(16)} name="pop-medium-in" v={0.35} />
      <S at={SC.ask[0]} name="whoosh-fast-medium" v={0.35} />
      <S at={w(17, 8)} name="sting-tech-short" v={0.4} />
      <S at={SC.loop[0]} name="cinematic-slam-big" v={0.5} />
      <S at={w(18, 4)} name="impact-heavy-hard" v={0.5} />
    </AbsoluteFill>
  );
};
