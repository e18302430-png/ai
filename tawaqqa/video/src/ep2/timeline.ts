// Episode 2 «معاك ٨ ساعات» — voice-over timing (seconds), from the speech gaps in public/ep2-voice.mp3.
import { FPS, type Line } from "../timeline";

export const VOICE2 = 57.39;
export const TOTAL2 = Math.ceil((VOICE2 + 1.8) * FPS);

export const L2: Line[] = [
  { from: 0.0, to: 1.33, text: "معاك تمن ساعات.", caption: false },
  { from: 1.57, to: 2.45, text: "والامتحان الصبح…" },
  { from: 2.67, to: 4.26, text: "وإنت لسه ما فتحتش الكتاب." },
  { from: 4.61, to: 5.18, text: "متقلقش." },
  { from: 5.46, to: 6.97, text: "بس اسمع الخطة دي للآخر…" },
  { from: 7.24, to: 8.68, text: "لأن آخر ساعة فيها…" },
  { from: 8.96, to: 9.95, text: "هي اللي هتفرق." },
  { from: 10.31, to: 11.0, text: "الساعة الأولى:" },
  { from: 11.19, to: 12.75, text: "ارفع محاضراتك على توقّع…" },
  { from: 12.9, to: 14.92, text: "ويطلّعلك أهم النقط بالترتيب." },
  { from: 15.14, to: 16.12, text: "اللي الدكتور كررها…" },
  { from: 16.32, to: 16.81, text: "فوق." },
  { from: 17.09, to: 18.22, text: "الساعة التانية والتالتة:" },
  { from: 18.38, to: 19.9, text: "امتحانات السنين اللي فاتت." },
  { from: 20.12, to: 21.06, text: "توقّع بيحلّها…" },
  { from: 21.23, to: 23.35, text: "ويوريك الأسئلة اللي بتتكرر كل سنة." },
  { from: 23.64, to: 24.34, text: "الساعة الرابعة:" },
  { from: 24.55, to: 25.42, text: "اختبر نفسك." },
  { from: 25.61, to: 27.04, text: "أسئلة من محاضرتك إنت…" },
  { from: 27.23, to: 27.98, text: "واللي تغلط فيه،" },
  { from: 28.15, to: 29.89, text: "يشرحهولك تاني بطريقة أسهل." },
  { from: 30.21, to: 30.91, text: "الساعة الخامسة؟" },
  { from: 31.2, to: 31.8, text: "استريح." },
  { from: 32.01, to: 33.33, text: "اسمع المحاضرة بودكاست…" },
  { from: 33.47, to: 34.16, text: "وإنت بتاكل." },
  { from: 34.45, to: 35.62, text: "الساعة السادسة والسابعة:" },
  { from: 35.81, to: 37.28, text: "راجع اللي غلطت فيه بس…" },
  { from: 37.47, to: 38.3, text: "مش المنهج كله." },
  { from: 38.63, to: 39.41, text: "والساعة الأخيرة؟", caption: false },
  { from: 39.94, to: 40.4, text: "نام.", caption: false },
  { from: 40.8, to: 41.14, text: "أيوه…", caption: false },
  { from: 41.43, to: 41.91, text: "نام.", caption: false },
  { from: 42.21, to: 44.2, text: "مخك بيثبّت اللي ذاكرته وإنت نايم…" },
  { from: 44.42, to: 47.04, text: "والسهر للصبح بيدخّلك الامتحان مشوّش." },
  { from: 47.33, to: 49.32, text: "توقّع بيعملك الخطة دي بالدقيقة…" },
  { from: 49.5, to: 50.65, text: "من ملفاتك إنت." },
  { from: 50.92, to: 51.85, text: "ادخل على توقّع…", caption: false },
  { from: 52.02, to: 52.49, text: "واكتبله:", caption: false },
  { from: 52.73, to: 53.63, text: "فاضلّي كام ساعة؟", caption: false },
  { from: 53.94, to: 54.68, text: "الحلقة الجاية…", caption: false },
  { from: 54.89, to: 57.11, text: "إزاي تعرف السؤال اللي هييجي في الامتحان.", caption: false },
];

export const S2 = {
  hook: [0, 4.45],
  promise: [4.45, 10.15],
  h1: [10.15, 16.95],
  h23: [16.95, 23.5],
  h4: [23.5, 30.05],
  h5: [30.05, 34.3],
  h67: [34.3, 38.47],
  last: [38.47, 41.25],
  sleep: [41.25, 47.2],
  plan: [47.2, 53.8],
  teaser: [53.8, VOICE2 + 1.8],
} as const;

const H = 3600;
/** Seconds left on the big countdown at time t (time «flies» inside each hour block). */
export const remainingAt = (t: number): number => {
  const k: [number, number][] = [
    [0, 8 * H], [10.31, 8 * H - 10], [17.09, 7 * H], [23.64, 5 * H], [30.21, 4 * H], [34.45, 3 * H], [38.6, 1 * H],
  ];
  if (t >= k[k.length - 1][0]) return 1 * H;
  for (let i = 0; i < k.length - 1; i++) {
    const [t0, r0] = k[i];
    const [t1, r1] = k[i + 1];
    if (t < t1) return r0 + ((r1 - r0) * (t - t0)) / (t1 - t0);
  }
  return 1 * H;
};
