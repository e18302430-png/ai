// Ep27 — 25s premium sales ad on the ep2 champion visual system.
// Voice: Gohary warm read (public/ep27b-voice.wav, time-compressed 1.30x → 24.37s, WAV/clear).
// Caption line timings below are the ElevenLabs per-word times divided by 1.30 to match the compressed audio.
import { FPS, type Line } from "../timeline";

export const VOICE27 = 24.43;
export const TAIL27 = 1.0;
export const TOTAL27 = Math.ceil((VOICE27 + TAIL27) * FPS);

// spoken lines (from/to in seconds, already scaled for the 1.30x audio)
export const L27: Line[] = [
  { from: 0.15, to: 2.55, text: "معاك تمن ساعات… والامتحان بُكره.", caption: false },
  { from: 2.71, to: 4.0, text: "وإنت لسه ما فتحتش الكتاب.", caption: false },
  { from: 4.28, to: 4.74, text: "متقلقش…", caption: false },
  { from: 4.86, to: 6.09, text: "بس متبدأش من أول صفحة.", caption: false },
  { from: 6.22, to: 7.38, text: "ارفع ملفاتك على توقّع…" },
  { from: 7.45, to: 9.88, text: "يطلّعلك أهم النقط بالترتيب، اللي الدكتور كرّرها." },
  { from: 9.91, to: 11.11, text: "امتحانات السنين اللي فاتت؟" },
  { from: 11.14, to: 13.14, text: "يحلّها، ويوريك اللي بيتكرر كل سنة." },
  { from: 13.17, to: 13.94, text: "وبعد ما تذاكر…" },
  { from: 13.97, to: 15.98, text: "يختبرك، واللي تغلط فيه يشرحه تاني." },
  { from: 16.02, to: 16.72, text: "والساعة الأخيرة؟", caption: false },
  { from: 16.76, to: 17.54, text: "متذاكرش جديد…", caption: false },
  { from: 17.6, to: 18.86, text: "غطّي وحلّه من دماغك.", caption: false },
  { from: 18.89, to: 19.7, text: "ده اللي بيثبّت." },
  { from: 19.75, to: 21.5, text: "الترم كله… بعشرين جنيه بس.", caption: false },
  { from: 21.52, to: 22.68, text: "أقل من تمن حصة درس.", caption: false },
  { from: 22.71, to: 23.67, text: "ادخل جرّبه ببلاش.", caption: false },
  { from: 23.71, to: 24.43, text: "اللينك في البايو.", caption: false },
];

// scene boundaries (seconds)
export const S27 = {
  hook: [0.0, 4.2] as [number, number],
  rescue: [4.2, 6.15] as [number, number],
  plan: [6.15, 9.9] as [number, number],
  exams: [9.9, 13.15] as [number, number],
  test: [13.15, 16.0] as [number, number],
  last: [16.0, 19.72] as [number, number],
  offer: [19.72, 22.7] as [number, number],
  cta: [22.7, 25.4] as [number, number],
};

// exam counter: 08:00 at the hook → ~01:00 at «الساعة الأخيرة» → winds down after.
export const remainingAt = (t: number): number => {
  if (t <= 16) return 8 * 3600 - (t / 16) * (7 * 3600);
  return Math.max(0, 3600 - ((t - 16) / 9) * 3600 * 0.75);
};

export { FPS };
