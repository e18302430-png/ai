// Episode 3 «مكالمة من بعد الامتحان» — voice-over timing (seconds), from the speech gaps in public/ep3-voice-raw.mp3.
// The voice starts at 0.00: the first frame already speaks (no lead-in).
import { FPS, type Line } from "../timeline";

export const VOICE3 = 52.35;
export const CALL_END = 52.15; // «هكلمك تاني—» cut, then the line drops
export const TOTAL3 = Math.ceil((VOICE3 + 2.6) * FPS);

export const L3: Line[] = [
  { from: 0.0, to: 0.73, text: "ماتقفلش!", caption: false },
  { from: 1.07, to: 1.84, text: "ماتقفلش…", caption: false },
  { from: 2.09, to: 3.13, text: "عندي دقيقة واحدة." },
  { from: 3.35, to: 5.95, text: "أنا لسه خارجة من الامتحان… ولازم تسمعني." },
  { from: 6.24, to: 8.84, text: "فاكر الجزء اللي شطبته… وقلت ده مش مهم؟" },
  { from: 9.25, to: 9.61, text: "جه.", caption: false },
  { from: 9.87, to: 13.54, text: "جه… بنفس الطريقة اللي جه بيها السنة اللي فاتت…" },
  { from: 13.73, to: 14.97, text: "واللي قبلها." },
  { from: 15.19, to: 17.75, text: "والكل كان عارف… إلا إحنا." },
  { from: 17.91, to: 19.63, text: "الدكتور مش بيخترع كل سنة…" },
  { from: 19.87, to: 24.13, text: "هو بيرجع لنفس الأفكار. والفرق بين اللي قفل الامتحان…" },
  { from: 24.43, to: 25.38, text: "واللي اتلخبط…" },
  { from: 25.57, to: 27.21, text: "إن الأولاني شاف النمط بدري." },
  { from: 27.51, to: 30.09, text: "اسمعني كويس… عندك وقت. أنا معنديش." },
  { from: 30.18, to: 33.16, text: "حط امتحانات دكتورك القديمة ومحاضراتك على توقّع…" },
  { from: 33.28, to: 35.16, text: "وهو يقولك الموضوعات اللي بتتكرر… مترتبة…" },
  { from: 35.43, to: 36.45, text: "ويعملك امتحان بنفس أسلوبه." },
  { from: 36.6, to: 37.35, text: "ماتشطبش حاجة…" },
  { from: 37.4, to: 38.3, text: "قبل ما تشوف هي اتكررت كام مرة." },
  { from: 38.74, to: 39.93, text: "ولو المكالمة دي فادتك…" },
  { from: 40.13, to: 42.15, text: "اديني لايك… عشان أعرف إنها وصلت." },
  { from: 42.31, to: 43.79, text: "وابعتها لحد من دفعتك…" },
  { from: 43.98, to: 44.75, text: "واحد بس…" },
  { from: 45.0, to: 46.62, text: "يمكن يكون هو اللي شطب نفس الجزء." },
  { from: 47.01, to: 47.91, text: "الشبكة بتقطع…" },
  { from: 48.02, to: 50.45, text: "لسه في حاجة تانية لازم تعرفها عن السؤال التاني…" },
  { from: 50.77, to: 51.17, text: "تابعني…" },
  { from: 51.39, to: 52.12, text: "هكلمك تاني—" },
];

/** Scene windows [from, to] in seconds. */
export const S3 = {
  ring: [0, 2.05],
  call: [2.05, 6.15],
  crossed: [6.15, 9.2],
  came: [9.2, 9.85],
  papers: [9.85, 17.85],
  pattern: [17.85, 27.4],
  listen: [27.4, 30.15],
  app: [30.15, 36.55],
  dontCross: [36.55, 38.6],
  like: [38.6, 42.25],
  share: [42.25, 46.85],
  drop: [46.85, CALL_END],
  ended: [CALL_END, TOTAL3 / FPS],
} as const;
