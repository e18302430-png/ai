// Episode 7 «معاك ٨ ساعات… ومش فاهم المادة» — voice-over timing (seconds), from tools/align.py on
// public/ep7-voice.mp3, with 32–45 s fixed by hand from the speech gaps (the aligner slipped one phrase there).
import { FPS, type Line } from "../timeline";

export const VOICE7 = 62.28;
export const TOTAL7 = Math.ceil((VOICE7 + 1.6) * FPS);

export const L7: Line[] = [
  { from: 0.0, to: 1.2, text: "معاك تمن ساعات…", caption: false },
  { from: 1.45, to: 2.61, text: "ومش فاهم المادة أصلًا.", caption: false },
  { from: 2.88, to: 3.59, text: "والساعة السابعة…" },
  { from: 3.83, to: 4.71, text: "هي اللي هتنقذك." },
  { from: 4.97, to: 6.15, text: "وهقولك فيها إيه في الآخر." },
  { from: 6.34, to: 6.91, text: "بس الأول:" },
  { from: 7.09, to: 8.7, text: "لو فتحت الكتاب من أول صفحة…" },
  { from: 9.0, to: 9.9, text: "إنت كده خسرت.", caption: false },
  { from: 10.24, to: 10.8, text: "الساعة الأولى؟" },
  { from: 11.0, to: 12.27, text: "ماتفتحش الكتاب خالص." },
  { from: 12.46, to: 13.98, text: "افتح امتحانات السنين اللي فاتت…" },
  { from: 14.12, to: 15.51, text: "وعلّم على السؤال اللي اتكرر." },
  { from: 15.73, to: 16.42, text: "اللي اتكرر ده…" },
  { from: 16.63, to: 17.65, text: "هو منهجك الليلة." },
  { from: 17.87, to: 18.26, text: "والباقي؟" },
  { from: 18.52, to: 19.07, text: "هقولك عليه." },
  { from: 19.36, to: 21.17, text: "ابعت الفيديو ده لصاحبك اللي امتحانه بكرة…" },
  { from: 21.34, to: 22.68, text: "قبل ما يفتح أول صفحة." },
  { from: 23.0, to: 24.22, text: "من الساعة التانية للرابعة:" },
  { from: 24.4, to: 25.63, text: "افهم الأسئلة دي بس." },
  { from: 25.82, to: 26.31, text: "ومش فاهم؟" },
  { from: 26.51, to: 27.66, text: "ارفع الملف على توقّع…" },
  { from: 27.83, to: 28.77, text: "يشرحهولك بالمصري." },
  { from: 29.14, to: 29.8, text: "الساعة الخامسة:" },
  { from: 29.99, to: 31.48, text: "اشرح اللي فهمته بصوت عالي…" },
  { from: 31.64, to: 32.14, text: "للكرسي." },
  { from: 32.41, to: 33.06, text: "لو اتلخبطت،" },
  { from: 33.2, to: 34.24, text: "يبقى لسه مافهمتش." },
  { from: 34.46, to: 34.78, text: "استنى…", caption: false },
  { from: 35.06, to: 35.85, text: "امتحانك الساعة كام؟", caption: false },
  { from: 36.12, to: 37.41, text: "اكتب الرقم بس في الكومنت…", caption: false },
  { from: 37.58, to: 38.05, text: "وكمّل." },
  { from: 38.33, to: 39.03, text: "الساعة السادسة…" },
  { from: 39.26, to: 40.06, text: "وهنا الصدمة." },
  { from: 40.29, to: 41.12, text: "اللي مالحقتوش…" },
  { from: 41.3, to: 41.62, text: "سيبه.", caption: false },
  { from: 41.89, to: 42.27, text: "بجد.", caption: false },
  { from: 42.44, to: 44.67, text: "درس جديد دلوقتي… هيلخبط اللي ثبّتّه." },
  { from: 45.0, to: 45.42, text: "والتامنة؟" },
  { from: 45.66, to: 46.06, text: "نام.", caption: false },
  { from: 46.22, to: 47.09, text: "ومفيش نقاش." },
  { from: 47.37, to: 47.89, text: "ودلوقتي…" },
  { from: 48.06, to: 49.25, text: "السابعة اللي وعدتك بيها." },
  { from: 49.48, to: 50.47, text: "اقفل كل حاجة." },
  { from: 50.62, to: 51.3, text: "ورقة فاضية." },
  { from: 51.48, to: 53.39, text: "واكتب من دماغك كل سؤال اتكرر…" },
  { from: 53.56, to: 54.0, text: "وحلّه." },
  { from: 54.3, to: 55.4, text: "دراسة في جامعة واشنطن:" },
  { from: 55.6, to: 56.67, text: "اللي اختبروا نفسهم كده…" },
  { from: 56.83, to: 59.05, text: "افتكروا بعد أسبوع أكتر من اللي قروا تاني." },
  { from: 59.29, to: 60.52, text: "الخطة كاملة في الكارت…", caption: false },
  { from: 60.68, to: 62.28, text: "احفظها لليلة الامتحان.", caption: false },
];

export const S7 = {
  hook: [0, 2.8],
  loop: [2.8, 6.25],
  trap: [6.25, 10.1],
  h1: [10.1, 19.25],
  share: [19.25, 22.85],
  h2: [22.85, 29.0],
  h5: [29.0, 34.35],
  comment: [34.35, 38.2],
  h6: [38.2, 44.85],
  h8: [44.85, 47.25],
  reveal: [47.25, 54.15],
  study: [54.15, 59.15],
  plan: [59.15, VOICE7 + 1.6],
} as const;

const H = 3600;
/** Seconds left on the countdown at time t (time «flies» inside each hour). */
export const remainingAt = (t: number): number => {
  const k: [number, number][] = [[0, 8 * H], [10.24, 8 * H - 5], [23.0, 7 * H], [29.14, 4 * H], [38.33, 3 * H], [45.0, 1 * H]];
  if (t >= k[k.length - 1][0]) return 1 * H;
  for (let i = 0; i < k.length - 1; i++) {
    const [t0, r0] = k[i];
    const [t1, r1] = k[i + 1];
    if (t < t1) return r0 + ((r1 - r0) * (t - t0)) / (t1 - t0);
  }
  return H;
};
