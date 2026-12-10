// Voice-over timing (seconds), measured from the speech gaps in public/voice.mp3.
// Each line is one spoken chunk; words inside it are timed by their length.

export const FPS = 30;
export const VOICE_SECONDS = 68.91;
export const TAIL_SECONDS = 1.6;
export const TOTAL_FRAMES = Math.ceil((VOICE_SECONDS + TAIL_SECONDS) * FPS);

export type Line = { from: number; to: number; text: string; caption?: boolean };

export const LINES: Line[] = [
  { from: 0.0, to: 1.0, text: "إنت مش كسلان.", caption: false },
  { from: 1.36, to: 2.85, text: "إنت بس بتذاكر غلط.", caption: false },
  { from: 3.16, to: 4.74, text: "تلات ساعات على فصل واحد…" },
  { from: 5.0, to: 7.97, text: "وتقفل الكتاب، وتلاقي نفسك مش فاكر حاجة." },
  { from: 8.27, to: 8.51, text: "صح؟" },
  { from: 8.89, to: 9.33, text: "طب بص…" },
  { from: 9.6, to: 10.5, text: "خليني أوريك حاجة." },
  { from: 10.81, to: 11.91, text: "ارفع المحاضرة بتاعتك." },
  { from: 12.22, to: 15.53, text: "PDF، صورة السبورة، حتى تسجيل الدكتور بصوته." },
  { from: 15.85, to: 16.22, text: "ثواني…" },
  { from: 16.48, to: 20.87, text: "وتوقّع يقرا المنهج كله، ويطلّعلك أهم النقط اللي الدكتور ركّز عليها." },
  { from: 21.17, to: 21.77, text: "مش فاهم جزء؟" },
  { from: 22.06, to: 22.45, text: "اسأله." },
  { from: 22.76, to: 25.07, text: "الساعة تلاتة الفجر، والكل نايم…" },
  { from: 25.39, to: 26.13, text: "هو صاحي." },
  { from: 26.38, to: 29.15, text: "ويشرحلك بالراحة، لحد ما تفهم بجد." },
  { from: 29.43, to: 34.05, text: "عندك امتحانات السنين اللي فاتت؟ ارفعها… ويحلّهالك، ويقولك إيه اللي بيتكرر." },
  { from: 34.32, to: 35.12, text: "وبعد ما تذاكر؟" },
  { from: 35.37, to: 38.64, text: "يختبرك. أسئلة على اللي إنت ذاكرته… مش أسئلة من بره." },
  { from: 38.89, to: 42.98, text: "راجع في المواصلات؟ اسمع المحاضرة بودكاست… بدل ما تقلّب في الموبايل على الفاضي." },
  { from: 43.31, to: 47.69, text: "والامتحان بكرة… وإنت لسه ما بدأتش؟ آه… كلنا عدّينا بيها." },
  { from: 47.95, to: 51.64, text: "قوله فاضلّك كام ساعة… ويعملك خطة طوارئ، خطوة بخطوة." },
  { from: 51.9, to: 56.36, text: "وفي كمان أوضة لدفعتك. تسأل زمايلك براحتك… ومحدش يعرف إنت مين." },
  { from: 56.75, to: 57.1, text: "شفت؟", caption: false },
  { from: 57.4, to: 59.1, text: "المشكلة عمرها ما كانت فيك.", caption: false },
  { from: 59.38, to: 60.26, text: "كانت في الطريقة.", caption: false },
  { from: 60.55, to: 64.36, text: "توقّع مش هيذاكر بدالك… بس هيخلّي كل دقيقة بتذاكرها…", caption: false },
  { from: 64.66, to: 65.16, text: "تفرق.", caption: false },
  { from: 65.46, to: 68.9, text: "ادخل على توقّع، ارفع أول محاضرة… وشوف بنفسك.", caption: false },
];

export type Word = { text: string; from: number; to: number };

/** Split a line into words, each getting a slice of the line's time proportional to its length. */
export const wordsOf = (line: Line): Word[] => {
  const words = line.text.split(/\s+/).filter(Boolean);
  const weight = words.map((w) => w.replace(/[،.؟…,!?]/g, "").length + 1.5);
  const total = weight.reduce((a, b) => a + b, 0);
  let t = line.from;
  return words.map((w, i) => {
    const d = ((line.to - line.from) * weight[i]) / total;
    const out = { text: w, from: t, to: t + d };
    t += d;
    return out;
  });
};

/** Scenes: [start, end) seconds. */
export const SCENES = {
  hook: [0, 3.05],
  pain: [3.05, 8.75],
  turn: [8.75, 10.7],
  upload: [10.7, 21.05],
  ask: [21.05, 29.3],
  papers: [29.3, 34.2],
  quiz: [34.2, 38.78],
  podcast: [38.78, 43.15],
  rush: [43.15, 51.8],
  room: [51.8, 56.6],
  payoff: [56.6, 60.42],
  closing: [60.42, 65.35],
  cta: [65.35, VOICE_SECONDS + TAIL_SECONDS],
} as const;

export const f = (s: number) => Math.round(s * FPS);
