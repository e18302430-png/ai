import { Audio } from "@remotion/media";
import { loadFont } from "@remotion/fonts";
import React from "react";
import { AbsoluteFill, Img, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { f } from "../timeline";
import { ease, Logo, pop, shake } from "../ui";
import { L20, VOICE20 } from "./timeline";

/*
 * Episode 20 «ست ساعات… معاك عشر ثواني» — the first episode built fully on the VIRAL CONTENT & HOOKS ENGINE
 * (script: .claude/youtube/scripts/ep20-ten-seconds.txt). Page edit, no face, ElevenLabs voice.
 * The viewer is tested live: a real 10-second countdown (2.5 → 12.5 s) with three empty slots, then a full
 * second of silence. Mother loop: the card «الجملة اللي بتفرق: ████» sits in the corner from frame 1 and is
 * revealed at ~51 s. Twist at ~55%: the 10 seconds you failed are the most useful of your day (retrieval
 * practice — no invented numbers). The last scene restarts the countdown on the hook's look, so the Reel loops.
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
const BLUE = "#2445C8";
const PEN = "#1F3FB8";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ar = (n: number | string) => String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);

/** Start of word `wi` in line `li` (seconds) — every hit lands on the spoken word. */
const w = (li: number, wi = 0) => L20[li].words[Math.min(wi, L20[li].words.length - 1)][1];

const CD_FROM = 2.5; // the countdown runs in real seconds: 10 → 0 between 2.5 s and 12.5 s
const CD_TO = 12.5;
const REVEAL = 52.00;

const SC = {
  hook: [0, 2.55],
  challenge: [2.55, 13.42],
  verdict: [13.42, 17.40],
  mama: [17.40, 21.70],
  share: [21.70, 24.44],
  read: [24.44, 29.94],
  wait: [29.94, 32.92],
  twist: [32.92, 41.30],
  method: [41.30, 47.80],
  app: [47.80, REVEAL],
  reveal: [REVEAL, 56.72],
  comment: [56.72, 59.35],
  loop: [59.35, VOICE20 + 1.0],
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
  <div dir="rtl" lang="ar" style={{ fontFamily: H, fontWeight: 900, fontSize: size, lineHeight: 1.15, color, textAlign: "center", ...style }}>{children}</div>
);

const Hit: React.FC<{ t: number; at: number; children: React.ReactNode; from?: number; style?: React.CSSProperties }> = ({ t, at, children, from = 1.8, style }) => (
  <div style={{ opacity: t >= at ? 1 : 0, scale: t >= at ? interpolate(pop(t, at, 10), [0, 1], [from, 1]) : 0, translate: shake(t, at + 0.05, 8, 0.25), ...style }}>{children}</div>
);

const Hl: React.FC<{ children: React.ReactNode; bg?: string; color?: string }> = ({ children, bg = GOLD, color = INK }) => (
  <span style={{ background: bg, color, padding: "0 22px", borderRadius: 18, boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone" }}>{children}</span>
);

/** A red line that draws across a word (strike-through) from second `at`. */
const Strike: React.FC<{ t: number; at: number; children: React.ReactNode; color?: string }> = ({ t, at, children, color = RED }) => (
  <span style={{ position: "relative", display: "inline-block" }}>
    {children}
    <span style={{ position: "absolute", right: -10, top: "52%", height: 16, borderRadius: 8, background: color, width: `calc(${interpolate(t, [at, at + 0.25], [0, 100], clamp)}% + 20px)`, rotate: "-4deg" }} />
  </span>
);

const fmt = (s: number) => `00:${String(Math.max(0, Math.ceil(s))).padStart(2, "0")}`;

/** The countdown value at time t: 10 at the start, 0 at CD_TO; reset to 10 on the twist and in the loop. */
const clockAt = (t: number) => {
  if (t < CD_FROM) return 10;
  if (t < CD_TO) return 10 - (t - CD_FROM);
  if (t < w(33)) return 0;
  if (t < SC.loop[0]) return 10;
  return 10 - (t - (SC.loop[0] + 0.4));
};

/* ─── HUD: countdown chip (top-left) + the hidden card (top-right) ─── */
const Hud: React.FC<{ t: number }> = ({ t }) => {
  const big = inS(t, "hook") || inS(t, "challenge") || inS(t, "loop");
  const gold = t >= w(33) && t < SC.loop[0];
  const zero = t >= CD_TO && t < w(33);
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {!big && (
        <div style={{ position: "absolute", top: 90, left: 60, padding: "10px 26px", borderRadius: 22, background: gold ? GOLD : zero ? RED : INK, color: gold ? INK : "#fff", fontFamily: H, fontWeight: 900, fontSize: 58, letterSpacing: 2, boxShadow: "0 12px 30px rgba(0,0,0,.3)" }}>⏱ {fmt(clockAt(t))}</div>
      )}
      {t < REVEAL + 0.5 && (
        <div dir="rtl" style={{ position: "absolute", top: 86, right: 56, width: 400, padding: "14px 20px", borderRadius: 22, background: "#fff", boxShadow: "0 14px 36px rgba(0,0,0,.35)", border: `5px solid ${INK}`, opacity: 1 - ease(t, REVEAL + 0.2, 0.3), rotate: "2deg" }}>
          <div style={{ fontFamily: H, fontWeight: 900, fontSize: 34, color: INK }}>الجملة اللي بتفرق:</div>
          <div style={{ height: 48, marginTop: 6, borderRadius: 10, background: `repeating-linear-gradient(90deg, ${INK} 0 ${20 + 6 * Math.sin(t * 8)}px, #33313d 0 38px)` }} />
        </div>
      )}
    </AbsoluteFill>
  );
};

/** The giant clock used in the hook, the challenge and the loop. */
const BigClock: React.FC<{ t: number; v: number; color?: string; size?: number }> = ({ t, v, color = RED, size = 300 }) => (
  <div style={{ fontFamily: H, fontWeight: 900, fontSize: size, lineHeight: 1, color, letterSpacing: 6, textShadow: `0 0 60px ${color}66`, scale: 1 + 0.035 * Math.max(0, Math.cos((t % 1) * Math.PI * 2)) }}>{fmt(v)}</div>
);

/* ═══ 1. hook: «قفلت الكتاب بعد ست ساعات؟ معاك عشر ثواني.» ═══ */
const Hook: React.FC<{ t: number; loop?: boolean }> = ({ t, loop }) => {
  const shut = t >= 0.12;
  return (
    <Punch t={t} at={loop ? SC.loop[0] : 0} bg={NIGHT}>
      <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 38%, rgba(255,197,49,.22), transparent 60%)" }} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 36, paddingBottom: 260 }}>
        {!loop && (
          <>
            <div style={{ fontFamily: EMO, fontSize: 230, lineHeight: 1, translate: shake(t, 0.12, 22, 0.3), scale: shut ? 1 : 1.2 }}>{shut ? "📕" : "📖"}</div>
            <Txt size={150} color="#fff"><Strike t={t} at={1.1}><Hl bg="#fff" color={INK}>٦ ساعات</Hl></Strike></Txt>
          </>
        )}
        <Hit t={t} at={loop ? SC.loop[0] : w(1)} from={2.4}><BigClock t={t} v={clockAt(t)} /></Hit>
        {loop && <Hit t={t} at={w(54, 1)}><Txt size={96} color="#fff">بدأوا <Hl>تاني</Hl></Txt></Hit>}
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ 2. the live challenge: three empty slots, real countdown, then silence ═══ */
const Challenge: React.FC<{ t: number }> = ({ t }) => {
  const over = t >= CD_TO;
  const ghosts: [number, string][] = [[w(8), "التعريف؟"], [w(9), "القانون؟"], [w(10), "أول عنوان؟"]];
  return (
    <Punch t={t} at={SC.challenge[0]} bg={over ? RED : NIGHT}>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 250, gap: 40 }}>
        <BigClock t={t} v={clockAt(t)} color={over ? "#fff" : RED} size={250} />
        <Txt size={70} color="#fff" style={{ opacity: ease(t, 2.6, 0.2) }}>قول <Hl>٣ حاجات</Hl> ذاكرتهم النهارده</Txt>
        <div dir="rtl" style={{ display: "grid", gap: 26, width: 820, marginTop: 10 }}>
          {[1, 2, 3].map((i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 26, opacity: ease(t, 2.9 + i * 0.15, 0.2) }}>
              <div style={{ width: 110, height: 110, borderRadius: "50%", background: over ? "#fff" : GOLD, display: "grid", placeItems: "center", fontFamily: H, fontWeight: 900, fontSize: 70, color: INK }}>{ar(i)}</div>
              <div style={{ flex: 1, height: 14, borderRadius: 7, background: over ? "rgba(255,255,255,.75)" : "rgba(255,255,255,.35)", opacity: over ? 0.6 + 0.4 * Math.abs(Math.sin(t * 5)) : 1 }} />
            </div>
          ))}
        </div>
        <div style={{ height: 150, display: "grid", placeItems: "center" }}>
          {t >= w(3) && t < w(5) && <Hit t={t} at={w(3)}><Txt size={80} color={GOLD}>🙈 من غير ما تبص</Txt></Hit>}
          {t >= w(5) && t < w(7) && <Hit t={t} at={w(5)}><Txt size={78} color="#fff">فيه حاجة غلط… <Hl>ومش فيك</Hl></Txt></Hit>}
          {t >= w(7) && t < w(11) && (
            <div dir="rtl" style={{ display: "flex", gap: 18 }}>
              {ghosts.map(([at, g]) => <Hit key={g} t={t} at={at} from={1.5}><div style={{ padding: "12px 26px", borderRadius: 999, background: "rgba(255,255,255,.12)", border: "3px dashed rgba(255,255,255,.5)" }}><Txt size={54} color="#fff">{g}</Txt></div></Hit>)}
            </div>
          )}
          {t >= w(11) && !over && <Hit t={t} at={w(11)}><Txt size={96} color={GOLD}>لأ! 🙈</Txt></Hit>}
          {over && <Hit t={t} at={CD_TO} from={1.6}><Txt size={112} color="#fff">⏰ الوقت خلص!</Txt></Hit>}
        </div>
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ 3. verdict: said 3 → not for you · said 0–1 → keep watching ═══ */
const Verdict: React.FC<{ t: number }> = ({ t }) => {
  const second = t >= w(14);
  const Card: React.FC<{ on: boolean; head: string; tail: string; color: string; at: number }> = ({ on, head, tail, color, at }) => (
    <Hit t={t} at={at}>
      <div style={{ width: 860, padding: "40px 30px", borderRadius: 34, background: on ? "#fff" : "rgba(255,255,255,.08)", border: `6px solid ${on ? color : "rgba(255,255,255,.2)"}`, opacity: on ? 1 : 0.45, scale: on ? 1 : 0.92 }}>
        <Txt size={84} color={on ? INK : "#fff"}>{head}</Txt>
        <Txt size={70} color={on ? color : "#fff"} style={{ marginTop: 6 }}>{tail}</Txt>
      </div>
    </Hit>
  );
  return (
    <Punch t={t} at={SC.verdict[0]} bg={NIGHT}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 46, paddingBottom: 260 }}>
        <Card on={!second} at={w(12)} head="قلت ٣ ✓" tail="الفيديو ده مش ليك" color={GREEN} />
        <Card on={second} at={w(14)} head="قلت ١… أو ولا حاجة" tail="كمّل 👇" color={GOLD} />
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ 4. mama: «ذاكرت إيه؟» — «ست ساعات» — what, not how much ═══ */
const Mama: React.FC<{ t: number }> = ({ t }) => {
  const final = t >= w(20);
  const Bubble: React.FC<{ at: number; me?: boolean; children: React.ReactNode }> = ({ at, me, children }) => (
    <div dir="rtl" style={{ display: "flex", justifyContent: me ? "flex-start" : "flex-end", width: 880, opacity: ease(t, at, 0.15), translate: `0 ${(1 - ease(t, at, 0.25)) * 60}px` }}>
      <div style={{ maxWidth: 700, padding: "22px 34px", borderRadius: 34, background: me ? "#DCF8C6" : "#fff", boxShadow: "0 10px 26px rgba(0,0,0,.18)" }}>{children}</div>
    </div>
  );
  return (
    <Punch t={t} at={SC.mama[0]} bg={final ? PAPER : "#E9E2D6"}>
      {!final ? (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 300, gap: 40 }}>
          <Txt size={72} color="#555">👩 ماما بتسأل…</Txt>
          <Bubble at={w(17)}><Txt size={104}>ذاكرت إيه؟</Txt></Bubble>
          <Bubble at={w(19)} me><Txt size={104}>ست ساعات 💪</Txt></Bubble>
        </AbsoluteFill>
      ) : (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 30, paddingBottom: 260 }}>
          <Txt size={90}>هي سألتك</Txt>
          <Txt size={190} color={GREEN} style={{ lineHeight: 1.1 }}>إيه؟</Txt>
          <Hit t={t} at={w(21)}><Txt size={120} color="#888"><Strike t={t} at={w(21, 1)}>قد إيه؟</Strike></Txt></Hit>
        </AbsoluteFill>
      )}
    </Punch>
  );
};

/* ═══ 5. share ═══ */
const Share: React.FC<{ t: number }> = ({ t }) => {
  const fly = ease(t, w(22, 1), 0.5);
  return (
    <Punch t={t} at={SC.share[0]} bg={GREEN}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 46, paddingBottom: 280 }}>
        <div style={{ display: "grid", gap: 34 }}><Txt size={92} color="#fff">صاحبك اللي</Txt><Txt size={104} color={INK} style={{ lineHeight: 1.4 }}><Hl bg="#fff">بيعدّ ساعاته ⏱</Hl></Txt></div>
        <div style={{ width: 280, height: 280, borderRadius: "50%", background: "#fff", display: "grid", placeItems: "center", scale: 1 + 0.06 * Math.sin(t * 9), boxShadow: "0 0 0 24px rgba(255,255,255,.25)" }}>
          <svg width="150" height="150" viewBox="0 0 24 24" style={{ translate: `${fly * 30}px ${-fly * 30}px` }}><path d="M3 11.5 21 3l-8.5 18-2.2-7.3L3 11.5Z" fill={GREEN} /></svg>
        </div>
        <Hit t={t} at={w(22)}><Txt size={104} color={INK}>ابعتهوله 📤</Txt></Hit>
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ 6. reading = familiar, not remembered ═══ */
const Read: React.FC<{ t: number }> = ({ t }) => {
  const eye = t >= w(27);
  const brain = t >= w(28);
  return (
    <Punch t={t} at={SC.read[0]} bg={PAPER}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 40, paddingBottom: 260 }}>
        {!eye ? (
          <>
            <Txt size={96}>الست ساعات دول كانوا</Txt>
            <Hit t={t} at={w(24, 4)}><Txt size={150}><Hl>📖 قراية</Hl></Txt></Hit>
            <div dir="rtl" style={{ display: "flex", gap: 30, alignItems: "center", marginTop: 20, opacity: ease(t, w(25, 3), 0.2) }}>
              <Txt size={92} color={BLUE}>مألوفة</Txt>
              <Txt size={110} color={RED}>≠</Txt>
              <Hit t={t} at={w(26)}><Txt size={92} color={INK}>محفوظة</Txt></Hit>
            </div>
          </>
        ) : (
          <div dir="rtl" style={{ display: "flex", gap: 40 }}>
            {[["👁️", "عينك", "تعرفها ✓", GREEN, w(27)], ["🧠", "دماغك", "لأ ✗", RED, w(28)]].map(([e, a, b, c, at]) => (
              <Hit key={a as string} t={t} at={at as number}>
                <div style={{ width: 420, padding: "40px 10px", borderRadius: 36, background: "#fff", border: `7px solid ${c}`, opacity: a === "دماغك" && !brain ? 0 : 1 }}>
                  <div style={{ fontFamily: EMO, fontSize: 170, textAlign: "center", lineHeight: 1.1 }}>{e}</div>
                  <Txt size={74}>{a}</Txt>
                  <Txt size={74} color={c as string}>{b}</Txt>
                </div>
              </Hit>
            ))}
          </div>
        )}
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ 7. «the fix isn't studying more… wait» ═══ */
const Wait: React.FC<{ t: number }> = ({ t }) => (
  <Punch t={t} at={SC.wait[0]} bg={INK}>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 40, paddingBottom: 260 }}>
      <Txt size={92} color="#fff">الحل مش إنك</Txt>
      <Txt size={130} color="#fff"><Strike t={t} at={w(29, 3)}>تذاكر أكتر</Strike></Txt>
      <Hit t={t} at={w(30)} from={2.4}><div style={{ fontFamily: EMO, fontSize: 200, lineHeight: 1 }}>✋</div></Hit>
      <Hit t={t} at={w(31)}><Txt size={86} color={GOLD}>استنى المفاجأة الأول</Txt></Hit>
    </AbsoluteFill>
  </Punch>
);

/* ═══ 8. twist: the 10 seconds you failed are the best 10 of your day ═══ */
const Twist: React.FC<{ t: number }> = ({ t }) => {
  const gold = t >= w(33);
  const why = t >= w(35);
  return (
    <Punch t={t} at={SC.twist[0]} bg={gold ? "#2A1E00" : INK}>
      <AbsoluteFill style={{ background: gold ? "radial-gradient(circle at 50% 40%, rgba(255,197,49,.45), transparent 65%)" : "none" }} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 36, paddingBottom: 260 }}>
        {!why ? (
          <>
            <Txt size={96} color="#fff">أغرب حاجة؟</Txt>
            {gold && <Hit t={t} at={w(33)} from={2.2}><BigClock t={t} v={10} color={GOLD} size={230} /></Hit>}
            {gold && <Txt size={64} color="#fff" style={{ opacity: ease(t, w(33, 4), 0.2) }}>اللي ماعرفتش تقول فيهم حاجة…</Txt>}
            <Hit t={t} at={w(34, 1)}><Txt size={104} color={INK}><Hl>أهم ١٠ ثواني</Hl></Txt></Hit>
            <Hit t={t} at={w(34, 5)}><Txt size={76} color="#fff">في يومك كله</Txt></Hit>
          </>
        ) : (
          <>
            <Txt size={84} color="#fff">المحاولة إنك تفتكر</Txt>
            <Hit t={t} at={w(35, 4)}><Txt size={84} color="#fff">حتى لو <Hl bg={RED} color="#fff">فشلت</Hl></Txt></Hit>
            <Hit t={t} at={w(35, 8)} from={2.2}><Txt size={140} color={GOLD}>هي اللي بتثبّت</Txt></Hit>
            <Hit t={t} at={w(36)}><Txt size={90} color="#999"><Strike t={t} at={w(36, 1)}>مش القراية</Strike></Txt></Hit>
          </>
        )}
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ 9. the method: every hour, a blank sheet, then correct in red ═══ */
const Method: React.FC<{ t: number }> = ({ t }) => {
  const blue = [0.62, 0.48, 0.7];
  const red = [0.55, 0.8, 0.4];
  const write = (at: number, i: number) => interpolate(t, [at + i * 0.35, at + i * 0.35 + 0.4], [0, 1], clamp);
  return (
    <Punch t={t} at={SC.method[0]} bg="#EDE6D8">
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 300, gap: 30 }}>
        <div dir="rtl" style={{ display: "flex", gap: 20 }}>
          {[["⏰ كل ساعة", w(37)], ["📕 دقيقتين", w(38)]].map(([s, at]) => <Hit key={s as string} t={t} at={at as number}><div style={{ padding: "12px 30px", borderRadius: 999, background: INK }}><Txt size={58} color={GOLD}>{s}</Txt></div></Hit>)}
        </div>
        <div style={{ width: 820, height: 700, borderRadius: 20, background: "#fff", boxShadow: "0 30px 70px rgba(0,0,0,.2)", padding: "60px 60px", position: "relative", rotate: "-1.5deg", opacity: ease(t, w(39), 0.2), translate: `0 ${(1 - ease(t, w(39), 0.3)) * 200}px` }}>
          <Txt size={46} color="#999" style={{ textAlign: "right" }}>ورقة فاضية — من دماغك:</Txt>
          {blue.map((len, i) => <div key={`b${i}`} style={{ height: 14, borderRadius: 7, background: PEN, width: `${len * 100 * write(w(39, 3), i)}%`, margin: "44px 0 0 auto" }} />)}
          {red.map((len, i) => <div key={`r${i}`} style={{ height: 14, borderRadius: 7, background: RED, width: `${len * 100 * write(w(41), i)}%`, margin: "44px 0 0 auto" }} />)}
          {t >= w(40) && t < w(41) && <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}><Hit t={t} at={w(40)}><div style={{ fontFamily: EMO, fontSize: 200 }}>📖</div></Hit></div>}
        </div>
        <div style={{ height: 120, display: "grid", placeItems: "center" }}>
          {t >= w(42) && <Hit t={t} at={w(42)}><Txt size={96}><Hl bg={RED} color="#fff">الأحمر</Hl> = {t >= w(43, 2) ? "مذاكرة بكرة" : "؟"}</Txt></Hit>}
        </div>
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ 10. توقّع: real screens of the lesson session (recall step, then a question) ═══ */
const App: React.FC<{ t: number }> = ({ t }) => {
  const s = SC.app[0];
  const second = t >= w(45, 6);
  const k = ease(t, second ? w(45, 6) : s, 0.35);
  return (
    <Punch t={t} at={s} bg="#EEF2FF">
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 300 }}>
        <div dir="rtl" style={{ display: "flex", alignItems: "center", gap: 20 }}><Logo size={100} /><Txt size={90} color={BLUE}>توقّع</Txt></div>
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 120 }}>
        <div style={{ width: 900, borderRadius: 40, overflow: "hidden", boxShadow: "0 40px 100px rgba(36,69,200,.3)", translate: `0 ${(1 - k) * 160}px`, scale: interpolate(t, [s, REVEAL], [1, 1.05], clamp) }}>
          <Img src={staticFile(second ? "ep20/question.png" : "ep20/recall.png")} style={{ width: "100%", display: "block" }} />
        </div>
        <Txt size={64} style={{ marginTop: 50, background: "#fff", padding: "12px 40px", borderRadius: 24, boxShadow: "0 16px 40px rgba(0,0,0,.12)" }}>{second ? "📝 أسئلة من ملزمتك نفسها" : "🧠 بيسألك قبل ما تقرا"}</Txt>
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ 11. the reveal — the mother loop closes ═══ */
const Reveal: React.FC<{ t: number }> = ({ t }) => {
  const open = interpolate(t, [w(48), w(48) + 0.6], [0, 1], clamp);
  return (
    <Punch t={t} at={SC.reveal[0]} bg={INK}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 40, paddingBottom: 260 }}>
        <Txt size={84} color={GOLD}>🔓 الجملة اللي بتفرق</Txt>
        <Txt size={58} color="#bbb">قبل ما تقفل أي كتاب:</Txt>
        <div style={{ position: "relative", width: 920, padding: "50px 30px", borderRadius: 34, background: "#fff", border: `8px solid ${GOLD}` }}>
          <Txt size={104}>قول اللي فاكره…</Txt>
          <Txt size={104} color={RED} style={{ opacity: ease(t, w(49), 0.2) }}>من غير ما تبص.</Txt>
          <div style={{ position: "absolute", inset: 0, borderRadius: 26, background: `repeating-linear-gradient(90deg, ${INK} 0 26px, #33313d 0 46px)`, clipPath: `inset(0 0 0 ${open * 100}%)` }} />
        </div>
        <Hit t={t} at={w(49, 3)}><Txt size={60} color="#fff">📸 خد سكرين… واحفظها</Txt></Hit>
      </AbsoluteFill>
    </Punch>
  );
};

/* ═══ 12. comment: «قلت كام من ٣؟» ═══ */
const Comment: React.FC<{ t: number }> = ({ t }) => (
  <Punch t={t} at={SC.comment[0]} bg={GOLD}>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 40, paddingBottom: 280 }}>
      <Txt size={110}>💬 قلت كام من ٣؟</Txt>
      <div dir="rtl" style={{ display: "flex", gap: 24 }}>
        {[0, 1, 2, 3].map((n, i) => <Hit key={n} t={t} at={w(51) + i * 0.15} from={2}><div style={{ width: 180, height: 180, borderRadius: 40, background: INK, display: "grid", placeItems: "center" }}><Txt size={120} color={GOLD} style={{ lineHeight: 1 }}>{ar(n)}</Txt></div></Hit>)}
      </div>
      <Hit t={t} at={w(52)}><Txt size={80}>الرقم بس 👇</Txt></Hit>
    </AbsoluteFill>
  </Punch>
);

/** Word-by-word captions in the middle band, only where the screen isn't already the words. */
const Caption: React.FC<{ t: number }> = ({ t }) => {
  if (!(["share", "method", "app"] as Sc[]).some((k) => inS(t, k))) return null;
  const line = L20.find((l) => t >= l.from - 0.05 && t <= l.to + 0.15);
  if (!line) return null;
  const words = line.words;
  const idx = words.findIndex((x) => t < x[2]);
  const cur = idx === -1 ? words.length - 1 : idx;
  const start = Math.floor(cur / 5) * 5;
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-end", paddingBottom: 420 }}>
      <div dir="rtl" style={{ maxWidth: 960, textAlign: "center", fontFamily: H, fontWeight: 900, fontSize: 56, lineHeight: 1.4, padding: "12px 30px", borderRadius: 24, background: "rgba(10,10,14,.84)" }}>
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

export const Ep20: React.FC = () => {
  const t = useAbs();
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {inS(t, "hook") && <Hook t={t} />}
      {inS(t, "challenge") && <Challenge t={t} />}
      {inS(t, "verdict") && <Verdict t={t} />}
      {inS(t, "mama") && <Mama t={t} />}
      {inS(t, "share") && <Share t={t} />}
      {inS(t, "read") && <Read t={t} />}
      {inS(t, "wait") && <Wait t={t} />}
      {inS(t, "twist") && <Twist t={t} />}
      {inS(t, "method") && <Method t={t} />}
      {inS(t, "app") && <App t={t} />}
      {inS(t, "reveal") && <Reveal t={t} />}
      {inS(t, "comment") && <Comment t={t} />}
      {t >= SC.loop[0] && t < VOICE20 + 0.7 && <Hook t={t} loop />}
      {t >= VOICE20 + 0.7 && <Hook t={0.15} />}
      {t < VOICE20 + 0.7 && <Hud t={t} />}
      <Caption t={t} />

      <Audio src={staticFile("ep20-voice.mp3")} />
      {/* the real 10-second countdown: ticking until 00:00, then a buzzer and one second of silence */}
      <Sequence name="countdown ticks" from={sfx(CD_FROM)} durationInFrames={sfx(CD_TO - CD_FROM)}><Audio src={K("time-clock")} loop volume={0.45} /></Sequence>
      <Sequence name="bed pulse" from={sfx(SC.verdict[0])} durationInFrames={sfx(SC.twist[0] - SC.verdict[0])}><Audio src={staticFile("sfx/heart.wav")} loop volume={0.16} /></Sequence>
      <Sequence name="bed rise" from={sfx(SC.wait[0])} durationInFrames={sfx(SC.twist[0] - SC.wait[0])}><Audio src={K("riser-4s-soft")} volume={0.3} /></Sequence>
      <Sequence name="loop ticks" from={sfx(SC.loop[0] + 0.4)}><Audio src={K("time-clock")} volume={0.4} /></Sequence>

      <S at={0.1} name="cinematic-slam-massive" v={0.75} />
      <S at={1.1} name="writing-marker-draw" v={0.45} />
      <S at={w(1)} name="impact-heavy-hard" v={0.55} />
      <S at={2.55} name="whoosh-fast-hard" v={0.35} />
      <S at={w(3)} name="pop-medium-in" v={0.35} />
      <S at={w(5)} name="pop-medium-in" v={0.35} />
      {[w(8), w(9), w(10)].map((x) => <S key={x} at={x} name="pop-small-in" v={0.4} />)}
      <S at={w(11)} name="notification-error-clear" v={0.4} />
      <S at={CD_TO} name="time-alarm" v={0.55} />
      <S at={SC.verdict[0]} name="whoosh-fast-medium" v={0.35} />
      <S at={w(12)} name="pop-large-in" v={0.35} />
      <S at={w(14)} name="pop-large-in" v={0.35} />
      <S at={SC.mama[0]} name="swish-medium" v={0.35} />
      <S at={w(17)} name="notification-message-in-clear" v={0.5} />
      <S at={w(19)} name="notification-message-out-clear" v={0.5} />
      <S at={w(20)} name="impact-medium-firm" v={0.45} />
      <S at={w(21, 1)} name="writing-marker-draw" v={0.45} />
      <S at={SC.share[0]} name="whoosh-fast-hard" v={0.35} />
      <S at={w(22, 1)} name="notification-message-out-clear" v={0.45} />
      <S at={SC.read[0]} name="swish-medium" v={0.35} />
      <S at={w(24, 4)} name="impact-medium-firm" v={0.4} />
      <S at={w(26)} name="notification-failure-thud" v={0.4} />
      <S at={w(27)} name="notification-success-pluck" v={0.4} />
      <S at={w(28)} name="notification-failure-knock" v={0.45} />
      <S at={SC.wait[0]} name="whoosh-medium-medium" v={0.3} />
      <S at={w(29, 3)} name="writing-marker-draw" v={0.45} />
      <S at={w(30)} name="impact-heavy-firm" v={0.5} />
      <S at={w(33)} name="reverse-whoosh-medium-strong" v={0.5} />
      <S at={w(33) + 0.05} name="shimmer-medium-bright" v={0.45} />
      <S at={w(34, 1)} name="cinematic-slam-big" v={0.55} />
      <S at={w(35, 8)} name="notification-success-sparkle" v={0.45} />
      <S at={w(36, 1)} name="writing-marker-draw" v={0.4} />
      <S at={SC.method[0]} name="whoosh-fast-medium" v={0.35} />
      <S at={w(37)} name="pop-medium-in" v={0.35} />
      <S at={w(38)} name="pop-medium-in" v={0.35} />
      <Sequence name="pen blue" from={sfx(w(39, 3))} durationInFrames={sfx(1.2)}><Audio src={K("writing-pen-write")} volume={0.4} /></Sequence>
      <S at={w(40)} name="appear-flip-quick" v={0.4} />
      <Sequence name="pen red" from={sfx(w(41))} durationInFrames={sfx(1.2)}><Audio src={K("writing-marker-write")} volume={0.4} /></Sequence>
      <S at={w(43, 2)} name="impact-medium-firm" v={0.4} />
      <S at={SC.app[0]} name="sting-tech-short" v={0.4} />
      <S at={w(45, 6)} name="swish-medium" v={0.35} />
      <S at={REVEAL} name="whoosh-fast-hard" v={0.35} />
      <S at={w(48)} name="digital-decrypt" v={0.45} />
      <S at={w(49)} name="notification-success-ding-ding" v={0.45} />
      <S at={SC.comment[0]} name="whoosh-fast-medium" v={0.35} />
      {[0, 1, 2, 3].map((i) => <S key={i} at={w(51) + i * 0.15} name="pop-small-in" v={0.4} />)}
      <S at={SC.loop[0]} name="cinematic-slam-big" v={0.55} />
    </AbsoluteFill>
  );
};
