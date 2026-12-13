// Episode 12 «إنت بتغرق!» — voice-over timing (seconds), from tools/align.py on public/ep12-voice.mp3
// (silences trimmed, 1.06×, loudness -14 LUFS), then checked against the speech gaps by hand.
import { FPS, type Line } from "../timeline";

export const VOICE12 = 57.39;
export const TOTAL12 = Math.ceil((VOICE12 + 1.6) * FPS);

export const L12: Line[] = [
  { from: 0.0, to: 1.0, text: "إنت بتغرق!", caption: false },
  { from: 1.1, to: 2.3, text: "أربعمية صفحة…" },
  { from: 2.47, to: 4.44, text: "خمستاشر PDF في جروب الدفعة…" },
  { from: 4.69, to: 5.7, text: "والامتحان الصبح." },
  { from: 5.97, to: 7.38, text: "وفيه حاجة واحدة بس…" },
  { from: 7.57, to: 8.49, text: "ممكن تطلّعك." },
  { from: 8.64, to: 9.63, text: "هقولهالك في الآخر." },
  { from: 9.87, to: 12.04, text: "كل اللي حواليك بيقولولك: ذاكر كله…" },
  { from: 12.26, to: 13.85, text: "وده بالظبط اللي بيغرّقك." },
  { from: 13.99, to: 15.57, text: "لأن الامتحان مش أربعمية صفحة…" },
  { from: 15.83, to: 17.59, text: "الامتحان عشرين سؤال." },
  { from: 17.79, to: 18.42, text: "والدكتور…" },
  { from: 18.55, to: 20.71, text: "بيرجع لنفس الأفكار كل سنة." },
  { from: 20.93, to: 22.39, text: "لو صاحبك بيغرق معاك دلوقتي…" },
  { from: 22.61, to: 23.19, text: "ابعتهوله." },
  { from: 23.36, to: 23.91, text: "فورًا." },
  { from: 24.16, to: 25.04, text: "طب مين يقولك…" },
  { from: 25.19, to: 25.96, text: "أنهي عشرين؟" },
  { from: 26.22, to: 26.93, text: "مش المستر…" },
  { from: 27.07, to: 28.0, text: "ولا جروب الدفعة…" },
  { from: 28.17, to: 30.49, text: "ولا الملخص اللي اسمه FINAL 2." },
  { from: 30.7, to: 31.64, text: "ورقك إنت.", caption: false },
  { from: 31.91, to: 33.33, text: "امتحانات السنين اللي فاتت…" },
  { from: 33.47, to: 34.08, text: "والملزمة…" },
  { from: 34.22, to: 35.57, text: "واللي الدكتور قاله في المحاضرة." },
  { from: 35.77, to: 37.07, text: "ارفعهم على توقّع." },
  { from: 37.3, to: 38.01, text: "وفي دقايق:" },
  { from: 38.2, to: 40.22, text: "أهم المواضيع… واللي الدكتور كرّره…" },
  { from: 40.4, to: 41.99, text: "وخطة لليلة دي بالساعة." },
  { from: 42.2, to: 43.4, text: "ويشرحلك على السبورة…" },
  { from: 43.56, to: 44.32, text: "ويختبرك…" },
  { from: 44.47, to: 45.9, text: "لحد ما تفهم بجد." },
  { from: 46.22, to: 46.96, text: "امتحانك إمتى؟" },
  { from: 47.22, to: 48.54, text: "اكتب اليوم بس في الكومنت." },
  { from: 48.82, to: 50.24, text: "الحاجة الوحيدة اللي تطلّعك؟" },
  { from: 50.4, to: 52.26, text: "إنك تبطّل تعوم في كل حاجة…" },
  { from: 52.45, to: 53.73, text: "وتمسك في اللي بيتسأل." },
  { from: 53.88, to: 54.47, text: "توقّع…", caption: false },
  { from: 54.69, to: 55.93, text: "طوق نجاتك الليلة دي.", caption: false },
  { from: 56.15, to: 57.17, text: "اللينك في البايو.", caption: false },
];

/** Scene windows (seconds). */
export const S12 = {
  hook: [0, 5.85],
  loop: [5.85, 9.75],
  lie: [9.75, 13.9],
  shrink: [13.9, 17.7],
  repeat: [17.7, 20.8],
  share: [20.8, 24.05],
  who: [24.05, 26.1],
  notThem: [26.1, 30.6],
  yours: [30.6, 31.85],
  upload: [31.85, 37.2],
  results: [37.2, 42.1],
  board: [42.1, 46.1],
  comment: [46.1, 48.7],
  grab: [48.7, 53.85],
  surface: [53.85, VOICE12 + 1.6],
} as const;

/** The second the student breaks the surface (the gasp). Everything after it is clear and warm. */
export const SURFACE = 53.55;
