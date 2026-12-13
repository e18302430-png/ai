// Episode 14 «ممنوع تدخل الامتحان!» (Baccalaureate) — voice timing in seconds on public/ep14-voice.mp3
// (ElevenLabs «Roger», pauses trimmed to 0.18 s, 1.2×, -14 LUFS). Lines fitted to the speech segments.
import { FPS, type Line } from "../timeline";

export const VOICE14 = 43.55;
export const TOTAL14 = Math.ceil((VOICE14 + 1.2) * FPS);

export const L14: Line[] = [
  { from: 0.0, to: 1.36, text: "ممنوع تدخل الامتحان!", caption: false },
  { from: 1.51, to: 2.97, text: "أيوه إنت… لو إنت بكالوريا." },
  { from: 3.12, to: 5.07, text: "ده مش كلامي… ده قرار وزير التعليم." },
  { from: 5.22, to: 8.02, text: "والسبب حاجة واحدة بس… هقولهالك في الآخر." },
  { from: 8.16, to: 10.66, text: "قبلها، تلات حاجات في عشر ثواني:" },
  { from: 10.8, to: 14.61, text: "واحد: إنت أول دفعة… مفيش ولا امتحان قديم تتدرب عليه." },
  { from: 14.73, to: 20.16, text: "اتنين: المجموع أربع مواد بس… العربي، والتاريخ، واللغة الأجنبية… ومادة مسارك." },
  { from: 20.27, to: 25.21, text: "تلاتة: الامتحان مش فرصة واحدة… الأولى ببلاش… وتقدر تدخل تاني… وتتحسبلك أعلى درجة!" },
  { from: 25.35, to: 28.55, text: "لو صاحبك بكالوريا… ابعتهوله قبل ما يكمّل الفيديو." },
  { from: 28.7, to: 29.7, text: "بس كل ده مش هيفرق…" },
  { from: 29.83, to: 31.04, text: "لو اتمنعت من الامتحان أصلًا!" },
  { from: 31.16, to: 32.95, text: "اكتب مسارك في الكومنت: طب، هندسة، أعمال، ولا آداب؟" },
  { from: 33.09, to: 36.58, text: "ارفع كتابك على توقّع… يقسّمه دروس، ويرتّبلك الأهم، ويعملك خطة لحد الامتحان." },
  { from: 36.69, to: 37.3, text: "الحاجة الواحدة؟", caption: false },
  { from: 37.45, to: 39.77, text: "لو ماخلّصتش ستين في المية من تقييمات المادة…" },
  { from: 39.89, to: 41.08, text: "مش هتدخل امتحانها!", caption: false },
  { from: 41.21, to: 43.39, text: "احسبها لكل مادة ببلاش… اللينك في البايو." },
];

/** Scene windows (seconds): hard cuts on the breath between lines. */
export const S14 = {
  hook: [0, 1.45],
  you: [1.45, 3.05],
  decree: [3.05, 5.15],
  secret: [5.15, 8.1],
  three: [8.1, 10.75],
  one: [10.75, 14.68],
  two: [14.68, 20.22],
  tri: [20.22, 25.28],
  share: [25.28, 28.63],
  twist: [28.63, 31.1],
  comment: [31.1, 33.03],
  app: [33.03, 36.64],
  reveal: [36.64, 41.15],
  cta: [41.15, VOICE14 + 1.2],
} as const;
