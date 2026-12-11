// Episode 6 «معاك ٣ ساعات» — voice-over timing (seconds), from tools/align.py on public/ep6-voice.mp3.
import { FPS, type Line } from "../timeline";

export const VOICE6 = 61.07;
export const TOTAL6 = Math.ceil((VOICE6 + 1.6) * FPS);

export const L6: Line[] = [
  { from: 0.0, to: 0.73, text: "اقفل الكتاب.", caption: false },
  { from: 1.17, to: 1.84, text: "الورقة دي…" },
  { from: 2.13, to: 5.04, text: "هتفرق معاك في الامتحان أكتر من تلات ساعات مذاكرة." },
  { from: 5.39, to: 6.26, text: "وهتعرف فيها إيه…" },
  { from: 6.63, to: 7.4, text: "في آخر ثانية." },
  { from: 7.68, to: 8.25, text: "بس الأول:" },
  { from: 8.56, to: 9.85, text: "لو فتحت درس جديد دلوقتي…" },
  { from: 10.19, to: 11.63, text: "إنت كده بتلخبط اللي ذاكرته." },
  { from: 11.96, to: 12.63, text: "تلات ساعات." },
  { from: 13.05, to: 13.75, text: "تلات حاجات." },
  { from: 14.15, to: 14.49, text: "والتالتة…" },
  { from: 14.81, to: 15.53, text: "محدش بيقولها." },
  { from: 15.92, to: 16.47, text: "الحاجة الأولى؟" },
  { from: 16.85, to: 17.43, text: "ورقة فاضية…" },
  { from: 17.76, to: 18.07, text: "تانية." },
  { from: 18.39, to: 20.23, text: "اكتب من دماغك عناوين كل محاضرة." },
  { from: 20.5, to: 21.17, text: "اللي تقف عنده…" },
  { from: 21.44, to: 22.25, text: "هو بس اللي تفتحه." },
  { from: 22.45, to: 22.65, text: "دي أسهل واحدة." },
  { from: 22.84, to: 23.54, text: "التانية…" },
  { from: 23.89, to: 24.41, text: "هتضايقك." },
  { from: 24.69, to: 25.31, text: "ابعتها لصاحبك اللي امتحانه الصبح…" },
  { from: 25.59, to: 27.05, text: "قبل ما يعمل الغلطة الجاية." },
  { from: 27.19, to: 28.33, text: "الحاجة التانية:" },
  { from: 28.63, to: 29.46, text: "ممنوع تقرا.", caption: false },
  { from: 29.82, to: 30.62, text: "حِل.", caption: false },
  { from: 30.96, to: 31.34, text: "تلات أسئلة بس…" },
  { from: 31.69, to: 34.78, text: "من النوع اللي اتكرر في امتحانات السنين اللي فاتت." },
  { from: 35.01, to: 36.14, text: "ومين يقولك أنهي اللي اتكرر؟" },
  { from: 36.43, to: 36.92, text: "توقّع…" },
  { from: 37.05, to: 38.52, text: "من الامتحانات اللي إنت بترفعها." },
  { from: 38.87, to: 39.31, text: "والتالتة…" },
  { from: 39.62, to: 40.49, text: "اللي محدش بيقولها." },
  { from: 40.79, to: 41.56, text: "آخر ساعة…" },
  { from: 41.96, to: 43.05, text: "سيب المذاكرة خالص.", caption: false },
  { from: 43.3, to: 43.5, text: "كُل.", caption: false },
  { from: 43.77, to: 44.31, text: "اشرب مية.", caption: false },
  { from: 44.49, to: 45.21, text: "امشي خمس دقايق.", caption: false },
  { from: 45.53, to: 46.08, text: "بس لسه…" },
  { from: 46.38, to: 46.7, text: "الورقة." },
  { from: 47.07, to: 48.95, text: "ومش هتصدق إيه اللي هتكتبه فيها." },
  { from: 49.29, to: 50.67, text: "آخر عشر دقايق قبل اللجنة…" },
  { from: 50.98, to: 52.73, text: "اكتب فيها كل حاجة قلقان منها." },
  { from: 53.06, to: 54.51, text: "دراسة منشورة في مجلة ساينس:" },
  { from: 54.64, to: 55.61, text: "الطلاب اللي عملوا كده…" },
  { from: 55.82, to: 56.74, text: "أداؤهم كان أحسن." },
  { from: 57.09, to: 58.12, text: "الخطة كاملة في الكارت…" },
  { from: 58.27, to: 58.68, text: "احفظها." },
  { from: 58.95, to: 59.77, text: "وامتحانك الساعة كام؟", caption: false },
  { from: 60.03, to: 61.07, text: "اكتب الساعة بس.", caption: false },
];

export const S6 = {
  hook: [0, 7.62],
  trap: [7.62, 11.9],
  promise: [11.9, 15.85],
  one: [15.85, 22.42],
  share: [22.42, 27.12],
  two: [27.12, 34.92],
  taw: [34.92, 38.75],
  three: [38.75, 45.45],
  paper: [45.45, 53.0],
  science: [53.0, 56.95],
  plan: [56.95, VOICE6 + 1.6],
} as const;

const H = 3600;
/** Seconds left on the big countdown at time t: real seconds tick in the hook, then each hour «flies». */
export const remainingAt = (t: number): number => {
  const k: [number, number][] = [
    [0, 3 * H], [15.92, 3 * H - 16], [27.19, 2 * H], [40.79, H], [49.29, 600], [53, 597],
  ];
  if (t >= k[k.length - 1][0]) return 597;
  for (let i = 0; i < k.length - 1; i++) {
    const [t0, r0] = k[i];
    const [t1, r1] = k[i + 1];
    if (t < t1) return r0 + ((r1 - r0) * (t - t0)) / (t1 - t0);
  }
  return 597;
};

/** The balance in the hook: tips toward the paper (right pan down), in degrees. */
export const tiltAt = (t: number): number => {
  if (t < 3.3) return -6 * Math.min(1, Math.max(0, (t - 2.2) / 0.6));
  const k = Math.min(1, (t - 3.3) / 0.7);
  const over = 1 - Math.pow(1 - k, 3);
  return -6 + 20 * over + Math.sin((t - 3.3) * 10) * 2.2 * Math.max(0, 1 - (t - 3.3) / 1.2) * (t > 3.3 ? 1 : 0);
};
