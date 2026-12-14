// Episode 22 «أنام ولا أكمّل؟» — voice timing (seconds).
// Student voice note: ElevenLabs eleven_v4 «Mawardy» (word times from ElevenLabs). Narrator: eleven_v4 «Alqis», natural speed,
// phrase times from tools/align.py on public/ep22/narr-raw.mp3 (checked against librosa pauses in narr-cues.json).
// public/ep22/narr.mp3 = narr-raw with the share line (raw 25.32–29.08 s) moved up to right after «أخطر واحدة» (raw 10.68 s),
// so the share ask lands at ~17 s instead of ~32 s. PH below is in narr.mp3 time; PH keeps the script order of the lines.
import { FPS } from "../timeline";

export const STUDENT_END = 6.24;
/** The narrator starts right after the voice note. */
export const OFF = 6.45;
export const NARR = 70.69;
export const END22 = OFF + NARR + 0.9;
export const TOTAL22 = Math.ceil((END22 + 0.6) * FPS);

export const STUDENT: [string, number, number][] = [["يا", 0, 0.16], ["جماعة…", 0.44, 0.96], ["أنام", 1.28, 1.76], ["ولا", 2, 2.24], ["أكمّل؟", 2.32, 2.8], ["لسه", 3.2, 3.48], ["فاضل", 3.52, 3.76], ["فصلين…", 3.92, 4.72], ["والامتحان", 4.8, 5.2], ["تسعة", 5.32, 5.52], ["الصبح.", 5.56, 6.24]];
/** Real loudness of the voice note (librosa RMS, 36 bars) for the bubble's waveform. */
export const WAVE = [0.301, 0.662, 0.62, 0.321, 0.065, 0.029, 0.024, 0.047, 0.665, 1.0, 0.666, 0.277, 0.623, 0.56, 0.606, 0.119, 0.023, 0.01, 0.044, 0.316, 0.264, 0.511, 0.258, 0.214, 0.524, 0.265, 0.014, 0.038, 0.461, 0.275, 0.472, 0.424, 0.227, 0.324, 0.04, 0.02];

export type P22 = { from: number; to: number; text: string };
/** Narrator phrases, seconds from the narrator's own start (add OFF). */
export const PH: P22[] = [
  { from: 0.00, to: 1.04, text: "فيه إجابة تالتة…" },
  { from: 1.32, to: 2.54, text: "محدش في الجروب قالها." },
  { from: 2.95, to: 4.16, text: "الجروب كله رد." },
  { from: 4.45, to: 5.90, text: "وكله رد بإحساسه…" },
  { from: 6.29, to: 7.42, text: "محدش رد بالعلم." },
  { from: 7.96, to: 9.07, text: "نبدأ بـ \"كمّل\"…" },
  { from: 9.27, to: 10.56, text: "علشان دي أخطر واحدة." },
  { from: 14.69, to: 19.74, text: "من مية سنة تقريبًا، باحثين حفّظوا ناس كلام مالوش معنى، وقاسوا هينسوا قد إيه." },
  { from: 20.06, to: 21.44, text: "لما ناموا بعد ما ذاكروا…" },
  { from: 21.65, to: 23.63, text: "نسيوا أقل من لما فضلوا صاحيين." },
  { from: 24.00, to: 26.31, text: "يعني وإنت سهران بتحشر فصلين جداد…" },
  { from: 26.50, to: 28.90, text: "اللي ذاكرته من بدري بيتزحلق من دماغك." },
  { from: 10.66, to: 13.20, text: "ابعت الفيديو ده لصاحبك اللي بعت الفويس ده…" },
  { from: 13.50, to: 14.26, text: "هو عارف نفسه." },
  { from: 29.29, to: 31.02, text: "طب يبقى \"نام\" هي الصح؟" },
  { from: 31.34, to: 31.76, text: "لسه." },
  { from: 32.09, to: 33.75, text: "النوم بيحفظ اللي في دماغك…" },
  { from: 33.91, to: 35.73, text: "بس مش بيقولك إيه اللي في دماغك." },
  { from: 36.00, to: 38.00, text: "لو نمت وإنت مش عارف إنت فاهم إيه…" },
  { from: 38.20, to: 39.62, text: "هتصحى برضه مش عارف." },
  { from: 39.85, to: 41.76, text: "وده بالظبط اللي بيوقّعك في اللجنة." },
  { from: 42.11, to: 43.44, text: "قبل ما أقولك الإجابة التالتة:" },
  { from: 43.71, to: 45.36, text: "إنت من فريق \"نام\" ولا \"كمّل\"؟" },
  { from: 45.62, to: 46.55, text: "اكتبها في الكومنت." },
  { from: 46.76, to: 47.38, text: "كلمة واحدة." },
  { from: 47.77, to: 48.67, text: "الإجابة التالتة:" },
  { from: 48.95, to: 50.93, text: "آخر عشرين دقيقة قبل ما تنام…" },
  { from: 51.13, to: 53.04, text: "اقفل الكتاب، واختبر نفسك." },
  { from: 53.24, to: 56.00, text: "جاوب من دماغك، وصحّح غلطك بس." },
  { from: 56.22, to: 58.89, text: "الاسترجاع بيثبّت أكتر من إنك تقرا تاني." },
  { from: 59.18, to: 61.51, text: "وعلشان ماتقعدش تألّف أسئلة الساعة اتنين:" },
  { from: 61.69, to: 65.35, text: "ارفع ملزمتك على توقّع، يطلعلك أسئلة عليها في ثواني." },
  { from: 65.59, to: 66.78, text: "وبعدها نام…" },
  { from: 67.04, to: 68.50, text: "وإنت عارف إنت واقف فين." },
  { from: 68.86, to: 69.61, text: "ردّ عليه بقى…" },
  { from: 69.82, to: 70.69, text: "بالفيديو ده." },
];
