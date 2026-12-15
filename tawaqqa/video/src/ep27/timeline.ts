// Ep27 — 15s premium sales ad, real توقّع screens. Voice: Gohary (public/ep27-voice.mp3, 11.95s).
// Word timings are from the ElevenLabs flow run (per-word start/end), kept verbatim for caption sync.

export const VOICE27 = 11.95;
export const TAIL27 = 2.7; // premium end-card hold
export const TOTAL27 = Math.ceil((VOICE27 + TAIL27) * 30); // 30fps

export type W = { t: string; s: number; e: number };

// five spoken lines with their words
export const L27: { words: W[] }[] = [
  { words: [
    { t: "معاك", s: 0.0, e: 0.24 }, { t: "تمن", s: 0.32, e: 0.56 }, { t: "ساعات…", s: 0.64, e: 1.44 },
    { t: "والامتحان", s: 1.52, e: 1.92 }, { t: "بكره.", s: 2.0, e: 2.56 },
  ] },
  { words: [
    { t: "متبدأش", s: 2.64, e: 3.04 }, { t: "من", s: 3.12, e: 3.2 }, { t: "أول", s: 3.24, e: 3.44 }, { t: "صفحة.", s: 3.52, e: 4.08 },
  ] },
  { words: [
    { t: "توقّع", s: 4.12, e: 4.48 }, { t: "بياخد", s: 4.56, e: 4.8 }, { t: "ملفاتك،", s: 4.88, e: 5.6 },
    { t: "ويقولّك", s: 5.68, e: 6.08 }, { t: "تبدأ", s: 6.12, e: 6.4 }, { t: "بإيه", s: 6.48, e: 6.64 }, { t: "بالظبط.", s: 6.72, e: 7.44 },
  ] },
  { words: [
    { t: "الترم", s: 7.52, e: 7.92 }, { t: "كله…", s: 8.04, e: 8.48 }, { t: "بعشرين", s: 8.6, e: 8.96 }, { t: "جنيه", s: 9.04, e: 9.28 }, { t: "بس.", s: 9.44, e: 9.84 },
  ] },
  { words: [
    { t: "جرّبه", s: 9.92, e: 10.24 }, { t: "ببلاش.", s: 10.28, e: 10.88 }, { t: "اللينك", s: 10.96, e: 11.2 }, { t: "في", s: 11.28, e: 11.33 }, { t: "البايو.", s: 11.39, e: 12.0 },
  ] },
];

// scene start seconds (6 boundaries → 5 content scenes + end card)
export const SC27 = [0.0, 2.6, 4.05, 7.48, 9.88, 12.0] as const;
