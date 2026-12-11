// Episode 5 «معاك ٢٤ ساعة» — voice-over timing (seconds), from tools/align.py on public/ep5-voice.mp3.
import { FPS, type Line } from "../timeline";

export const VOICE5 = 66.01;
export const TOTAL5 = Math.ceil((VOICE5 + 1.6) * FPS);

export const L5: Line[] = [
  { from: 0.0, to: 1.46, text: "معاك أربعة وعشرين ساعة.", caption: false },
  { from: 1.74, to: 2.44, text: "ومادة كاملة…" },
  { from: 2.78, to: 4.15, text: "ماذاكرتش منها ولا صفحة." },
  { from: 4.38, to: 6.32, text: "ولو بدأت من الصفحة الأولى زي كل الناس…" },
  { from: 6.49, to: 7.74, text: "هتخلص نص المنهج بس." },
  { from: 8.05, to: 9.27, text: "فاسمع الخطة دي للآخر…" },
  { from: 9.53, to: 11.75, text: "لأن آخر ساعة فيها عكس اللي إنت متخيّله." },
  { from: 12.01, to: 14.38, text: "وابعتها دلوقتي لصاحبك اللي امتحانه معاك." },
  { from: 14.74, to: 15.67, text: "فاضل أربعة وعشرين:" },
  { from: 16.04, to: 17.35, text: "ارفع محاضراتك على توقّع…" },
  { from: 17.58, to: 19.59, text: "ويرتّبلك المنهج من الأهم للأقل." },
  { from: 19.92, to: 20.78, text: "فاضل اتنين وعشرين:" },
  { from: 21.15, to: 22.39, text: "امتحانات السنين اللي فاتت…" },
  { from: 22.52, to: 24.66, text: "والأسئلة اللي بتتكرر كل سنة تطلعلك فوق." },
  { from: 25.03, to: 25.93, text: "ودي اللي هتبدأ بيها…" },
  { from: 26.17, to: 26.95, text: "مش الصفحة الأولى." },
  { from: 27.27, to: 28.05, text: "فاضل تمنتاشر:" },
  { from: 28.32, to: 29.33, text: "ذاكر الأهم بس…" },
  { from: 29.51, to: 31.97, text: "وكل جزء تخلّصه، توقّع يسألك عليه على طول." },
  { from: 32.27, to: 32.87, text: "واللي تغلط فيه؟" },
  { from: 33.09, to: 33.88, text: "يشرحهولك تاني…" },
  { from: 34.08, to: 35.22, text: "بطريقة أسهل." },
  { from: 35.48, to: 36.17, text: "فاضل اتناشر…" },
  { from: 36.38, to: 38.52, text: "وهنا أغلب الناس بتغلط الغلطة الكبيرة." },
  { from: 38.84, to: 39.86, text: "بيكمّلوا مذاكرة جديدة…" },
  { from: 40.16, to: 40.58, text: "إنت لأ." },
  { from: 40.84, to: 41.62, text: "إنت تقفل الكتاب…" },
  { from: 41.86, to: 43.86, text: "وتحل امتحان كامل من محاضراتك إنت." },
  { from: 44.22, to: 44.8, text: "فاضل تمانية:" },
  { from: 45.13, to: 46.38, text: "راجع اللي غلطت فيه بس…" },
  { from: 46.51, to: 47.22, text: "مش المنهج كله." },
  { from: 47.53, to: 48.08, text: "فاضل سبعة…" },
  { from: 48.34, to: 49.39, text: "ودي الساعة اللي هتفرق." },
  { from: 49.76, to: 49.96, text: "نام.", caption: false },
  { from: 50.36, to: 50.52, text: "أيوه…", caption: false },
  { from: 50.92, to: 51.13, text: "نام.", caption: false },
  { from: 51.52, to: 53.39, text: "مخك بيثبّت كل اللي ذاكرته النهارده…" },
  { from: 53.56, to: 54.04, text: "وإنت نايم." },
  { from: 54.35, to: 55.1, text: "والسهر للصبح…" },
  { from: 55.29, to: 56.54, text: "بيدخّلك اللجنة مشوّش." },
  { from: 56.86, to: 58.64, text: "احفظ الخطة دي لليلة امتحانك الجاي." },
  { from: 58.83, to: 60.09, text: "وادخل على توقّع واكتبله:" },
  { from: 60.35, to: 61.11, text: "فاضلّي كام ساعة؟…", caption: false },
  { from: 61.34, to: 63.2, text: "ويعملهالك بالدقيقة من ملفاتك إنت." },
  { from: 63.46, to: 64.28, text: "واكتبلي في الكومنت:", caption: false },
  { from: 64.48, to: 66.01, text: "امتحانك الجاي بعد كام يوم؟", caption: false },
];

export const S5 = {
  hook: [0, 4.3],
  trap: [4.3, 7.9],
  promise: [7.9, 14.6],
  h24: [14.6, 19.8],
  h22: [19.8, 27.15],
  h18: [27.15, 35.35],
  h12: [35.35, 44.05],
  h8: [44.05, 47.4],
  last: [47.4, 51.35],
  sleep: [51.35, 56.7],
  plan: [56.7, 63.35],
  comment: [63.35, VOICE5 + 1.6],
} as const;

const H = 3600;
/** Seconds left on the big countdown at time t (time «flies» inside each block). */
export const remainingAt = (t: number): number => {
  const k: [number, number][] = [
    [0, 24 * H], [14.74, 24 * H - 8], [19.92, 22 * H], [27.27, 18 * H], [35.48, 12 * H], [44.22, 8 * H], [47.53, 7 * H],
  ];
  if (t >= k[k.length - 1][0]) return 7 * H;
  for (let i = 0; i < k.length - 1; i++) {
    const [t0, r0] = k[i];
    const [t1, r1] = k[i + 1];
    if (t < t1) return r0 + ((r1 - r0) * (t - t0)) / (t1 - t0);
  }
  return 7 * H;
};
