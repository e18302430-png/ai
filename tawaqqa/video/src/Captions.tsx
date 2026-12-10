import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { type Line, wordsOf } from "./timeline";
import { C, DISPLAY, ease } from "./ui";

/** Word-by-word captions for people watching on mute: spoken words light up, the current one is yellow. */
export const Captions: React.FC<{ lines: Line[] }> = ({ lines }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const line = lines.find((l) => l.caption !== false && t >= l.from - 0.05 && t <= l.to + 0.35);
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

