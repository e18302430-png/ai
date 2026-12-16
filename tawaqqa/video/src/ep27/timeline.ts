// Episode 27 «استنى ✋ مش عارف تذاكر إيه؟» — sales ad. Voice: public/ep27-voice.mp3
// (Ibrahim's ElevenLabs recording 16 Dec, voice «Jessica», loudnorm -14 LUFS, no trimming).
// Phrase times come from the pauses (tools/align.py + a hand check of the loudness envelope);
// word times inside a phrase are spread by word length, good enough for 1–2 word captions.
import { FPS } from "../timeline";

export type W27 = [text: string, from: number, to: number];
export type L27T = { from: number; to: number; text: string; words: W27[] };

export const VOICE27 = 45.79;
export const TOTAL27 = Math.ceil((VOICE27 + 1.2) * FPS);

const P: [number, number, string][] = [
  [0.00, 1.84, "استنى! عندك امتحان…"],
  [2.02, 3.16, "ومش عارف تذاكر إيه؟"],
  [3.54, 7.28, "الملزمة تقيلة، والوقت قليل، وكل حاجة شكلها مهم."],
  [7.64, 9.43, "الحل اسمه «توقّع»."],
  [9.73, 11.43, "ترفع ملزمتك أو محاضرتك…"],
  [11.58, 12.87, "صورة أو PDF."],
  [13.13, 14.26, "و«توقّع» يقولك:"],
  [14.39, 16.40, "دي أهم النقاط، ابدأ بيها."],
  [16.65, 19.48, "ويعملك أسئلة عليها بحلّها وشرحها…"],
  [19.61, 20.30, "واللي مش فاهمه،"],
  [20.49, 22.23, "اسأله بالمصري ويشرحهولك."],
  [22.50, 24.70, "ابعت الفيديو ده لصاحبك اللي هيمتحن معاك."],
  [25.20, 26.05, "طب بكام؟"],
  [26.30, 27.32, "الترم كله…"],
  [27.42, 28.55, "بعشرين جنيه بس!"],
  [29.09, 30.63, "أرخص من حصة درس واحدة."],
  [30.88, 31.88, "ولو مالقيتش فايدة…"],
  [32.06, 34.27, "فلوسك ترجعلك خلال سبع أيام."],
  [34.52, 37.24, "وتقدر تجرّبه الأول ببلاش، من غير تسجيل."],
  [37.54, 38.50, "وقولّي في كومنت:"],
  [38.65, 40.31, "امتحانك الجاي في أنهي مادة؟"],
  [40.62, 41.95, "ادخل «توقّع»"],
  [42.12, 43.00, "دلوقتي، اللينك في البايو…"],
  [43.18, 45.57, "وادخل امتحانك وإنت عارف تذاكر إيه."],
];

const spread = (from: number, to: number, text: string): W27[] => {
  const ws = text.split(/\s+/).filter(Boolean);
  const len = ws.map((x) => x.replace(/[^\p{L}\p{N}]/gu, "").length + 1);
  const sum = len.reduce((a, b) => a + b, 0);
  let t = from;
  return ws.map((x, i) => { const d = ((to - from) * len[i]) / sum; const w: W27 = [x, +t.toFixed(2), +(t + d).toFixed(2)]; t += d; return w; });
};

export const L27: L27T[] = P.map(([from, to, text]) => ({ from, to, text, words: spread(from, to, text) }));
