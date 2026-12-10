import { Audio } from "@remotion/media";
import React from "react";
import { AbsoluteFill, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Ask, Closing, Cta, Hook, Pain, Papers, Payoff, Podcast, Quiz, Room, Rush, Turn, Upload } from "./scenes";
import { f, LINES, SCENES, wordsOf } from "./timeline";
import { C, DISPLAY, ease, Grain, Logo } from "./ui";

/** Word-by-word captions for people watching on mute: spoken words light up, the current one is yellow. */
const Captions: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const line = LINES.find((l) => l.caption !== false && t >= l.from - 0.05 && t <= l.to + 0.35);
  if (!line) return null;
  const words = wordsOf(line);
  // Long lines: show the 5-word chunk being spoken.
  const idx = Math.max(0, words.findIndex((w) => t < w.to));
  const cur = idx === -1 ? words.length - 1 : idx;
  const chunk = Math.floor(cur / 5);
  const shown = words.slice(chunk * 5, chunk * 5 + 5);
  const chunkStart = shown[0].from;
  const enter = ease(t, chunkStart - 0.05, 0.2);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-end", paddingBottom: 190 }}>
      <div
        dir="rtl"
        lang="ar"
        style={{
          maxWidth: 940,
          textAlign: "center",
          fontFamily: DISPLAY,
          fontWeight: 700,
          fontSize: 62,
          lineHeight: 1.45,
          padding: "18px 36px",
          borderRadius: 30,
          background: "rgba(7,8,12,0.72)",
          backdropFilter: "blur(8px)",
          opacity: enter,
          translate: `0px ${(1 - enter) * 20}px`,
        }}
      >
        {shown.map((w, i) => {
          const said = t >= w.from;
          const now = said && t < w.to;
          return (
            <span key={i} style={{ display: "inline-block", marginInline: 9, color: now ? C.hl : C.ink, opacity: said ? 1 : 0.35, scale: now ? 1.08 : 1 }}>
              {w.text}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

/** Small series badge at the top (after the hook, before the CTA). */
const Badge: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / 30;
  const o = Math.min(ease(t, 3.2, 0.4), 1 - ease(t, 56.3, 0.3));
  return (
    <AbsoluteFill style={{ alignItems: "center", paddingTop: 70, opacity: o }}>
      <div dir="rtl" style={{ display: "flex", alignItems: "center", gap: 14, fontFamily: DISPLAY, fontSize: 34, color: C.ink, background: "rgba(255,255,255,0.08)", border: "1.5px solid rgba(255,255,255,0.14)", padding: "10px 26px", borderRadius: 999 }}>
        <Logo size={44} /> توقّع · ذاكر صح
      </div>
    </AbsoluteFill>
  );
};

const scene = (k: keyof typeof SCENES) => ({ from: f(SCENES[k][0]), durationInFrames: f(SCENES[k][1]) - f(SCENES[k][0]) });
const at = (sec: number) => f(Math.max(0, sec));

export const Promo: React.FC = () => {
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <Sequence name="Hook" {...scene("hook")}><Hook /></Sequence>
      <Sequence name="Pain" {...scene("pain")}><Pain /></Sequence>
      <Sequence name="Turn" {...scene("turn")}><Turn /></Sequence>
      <Sequence name="Upload" {...scene("upload")}><Upload /></Sequence>
      <Sequence name="Ask" {...scene("ask")}><Ask /></Sequence>
      <Sequence name="Papers" {...scene("papers")}><Papers /></Sequence>
      <Sequence name="Quiz" {...scene("quiz")}><Quiz /></Sequence>
      <Sequence name="Podcast" {...scene("podcast")}><Podcast /></Sequence>
      <Sequence name="Rush" {...scene("rush")}><Rush /></Sequence>
      <Sequence name="Room" {...scene("room")}><Room /></Sequence>
      <Sequence name="Payoff" {...scene("payoff")}><Payoff /></Sequence>
      <Sequence name="Closing" {...scene("closing")}><Closing /></Sequence>
      <Sequence name="CTA" {...scene("cta")}><Cta /></Sequence>

      <Badge />
      <Captions />
      <Grain />

      {/* voice */}
      <Audio src={staticFile("voice.mp3")} />

      {/* sound design */}
      <Sequence name="sfx boom hook" from={0}><Audio src={staticFile("sfx/boom.wav")} volume={0.9} /></Sequence>
      <Sequence name="sfx boom غلط" from={at(2.25)}><Audio src={staticFile("sfx/boom.wav")} volume={0.55} /></Sequence>
      <Sequence name="sfx tick clock" from={at(3.2)} durationInFrames={45}><Audio src={staticFile("sfx/tick.wav")} loop volume={0.35} /></Sequence>
      <Sequence name="sfx whoosh book" from={at(5.15)}><Audio src={staticFile("sfx/whoosh.wav")} volume={0.5} /></Sequence>
      <Sequence name="sfx pop صح" from={at(8.25)}><Audio src={staticFile("sfx/pop.wav")} volume={0.7} /></Sequence>
      <Sequence name="sfx logo rise" from={at(8.9)}><Audio src={staticFile("sfx/intro-rise.mp3")} volume={0.35} /></Sequence>
      <Sequence name="sfx whoosh phone" from={at(10.7)}><Audio src={staticFile("sfx/whoosh.wav")} volume={0.45} /></Sequence>
      {[12.22, 13.2, 14.3].map((s) => (
        <Sequence key={s} name={`sfx pop chip ${s}`} from={at(s + 0.35)}><Audio src={staticFile("sfx/pop.wav")} volume={0.5} /></Sequence>
      ))}
      <Sequence name="sfx ding analysis" from={at(16.55)}><Audio src={staticFile("sfx/ding.wav")} volume={0.35} /></Sequence>
      <Sequence name="sfx send" from={at(21.2)}><Audio src={staticFile("sfx/pop.wav")} volume={0.5} /></Sequence>
      <Sequence name="sfx papers" from={at(29.7)}><Audio src={staticFile("sfx/whoosh.wav")} volume={0.4} /></Sequence>
      <Sequence name="sfx ding quiz" from={at(36.6)}><Audio src={staticFile("sfx/ding.wav")} volume={0.45} /></Sequence>
      <Sequence name="sfx alarm" from={at(43.35)} durationInFrames={60}><Audio src={staticFile("sfx/alert.wav")} loop volume={0.25} /></Sequence>
      {[49.0, 49.5, 50.0, 50.5, 51.0].map((s) => (
        <Sequence key={s} name={`sfx tick plan ${s}`} from={at(s + 0.3)}><Audio src={staticFile("sfx/tick.wav")} volume={0.5} /></Sequence>
      ))}
      <Sequence name="sfx boom تفرق" from={at(64.62)}><Audio src={staticFile("sfx/boom.wav")} volume={0.8} /></Sequence>
      <Sequence name="sfx logo lock" from={at(65.35)}><Audio src={staticFile("sfx/intro-lock.mp3")} volume={0.4} /></Sequence>
    </AbsoluteFill>
  );
};
