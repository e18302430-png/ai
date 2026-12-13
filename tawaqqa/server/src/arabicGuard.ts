/**
 * «🧹 تنضيف الكلام»: a cheap, deterministic last pass over AI teaching text. It fixes only artefacts we are
 * SURE are wrong, never correct Arabic:
 *  - a root letter typed twice at the start of a word's stem («يححصل» → «يحصل»), and runs of 3+ («يحححصل»);
 *  - an Arabic word glued to a Latin one («التفاعلReversible» → «التفاعل Reversible»);
 *  - markdown the student's screen shows as symbols (### headings, ``` fences, a lone **, \( LaTeX \)).
 *
 * Why the doubled-letter rule is safe: Arabic writes a doubled consonant ONCE (with shadda), so two identical
 * letters side by side only happen at a morpheme seam — a prefix meeting the stem (تتعلم، للطالب، ممكن، ببساطة،
 * ففي، ككل، ننتظر، وجهه) or a geminate root's last two letters followed only by suffixes (صحح، يحدد، تحققت،
 * مخططات، تشعع، أصححلك، ماصححتش). So we touch a pair ONLY when the letter can never be a prefix (ث ج ح خ د ذ ر ز
 * ش ص ض ط ظ ع غ ق) AND what follows it in the same word contains a letter no suffix is made of. A pair followed
 * by suffix letters only is left alone, even if it is a typo — being wrong there would damage real words.
 */

/** Letters that are never a prefix/proclitic, so a pair of them can only be a geminate root's end. */
const NO_PREFIX = "ثجحخدذرزشصضطظعغق";
/** Letters suffixes and attached pronouns are made of (incl. Egyptian «ـلك» «ـش»). */
const SUFFIX = new Set("اأإآءئؤىةتنهويكملش".split(""));
const HARAKAT = /[ً-ْٰـ]/g;

const TRIPLE = new RegExp(`([${NO_PREFIX}])\\1{2,}`, "g");
const PAIR = new RegExp(`([${NO_PREFIX}])\\1`, "g");
const AR_WORD = /[ء-يً-ْٰـ]+/g;

function fixWord(word: string): string {
  let w = word.replace(TRIPLE, "$1$1");
  // Re-scan after each fix (indexes move).
  for (let guard = 0; guard < 4; guard++) {
    let changed = false;
    PAIR.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = PAIR.exec(w))) {
      const tail = w.slice(m.index + 2).replace(HARAKAT, "");
      if ([...tail].some((ch) => !SUFFIX.has(ch))) {
        w = w.slice(0, m.index + 1) + w.slice(m.index + 2);
        changed = true;
        break;
      }
    }
    if (!changed) break;
  }
  return w;
}

/** Only the doubled/tripled-letter repair (safe for any Arabic string). */
export function fixDoubledLetters(text: string): string {
  return text.replace(AR_WORD, fixWord);
}

/** «ال» «بال» «لل» «و» … glued to an English term is normal Egyptian writing («الـDNA»): keep those. */
const CLITIC = /^(?:[وفبلك]?ال|لل|[وفبلك])ـ*$/;

export function polishArabic(text: string): string {
  if (!text) return text;
  let t = text.replace(/[\u200B\uFEFF]/g, "");
  t = fixDoubledLetters(t);
  // Arabic word glued to Latin letters (either side) → one space, except a clitic prefix like «الـ».
  t = t.replace(/([\u0621-\u064A\u0640]+)(?=[A-Za-z])/g, (ar) => (CLITIC.test(ar) || ar.endsWith("\u0640") ? ar : `${ar} `));
  t = t.replace(/([A-Za-z])(?=[\u0621-\u064A])/g, "$1 ");
  // A code answer (programming help) keeps its symbols exactly.
  if (t.includes("```")) return t;
  // Markdown that shows up as raw symbols: ## headings (a single # only before Arabic text, never a code comment),
  // a lone ** on a line (pairs stay: the try page renders them bold), \( LaTeX \) and $$ wrappers.
  t = t.replace(/^([ \t]{0,3})#{2,6}[ \t]+/gm, "$1").replace(/^([ \t]{0,3})#[ \t]+(?=[^\n]*[\u0621-\u064A])/gm, "$1");
  t = t.split("\n").map((line) => ((line.match(/\*\*/g)?.length ?? 0) % 2 ? line.replace(/\*\*/g, "") : line)).join("\n");
  t = t.replace(/\\\(([^\n]*?)\\\)/g, "$1").replace(/\\\[([^\n]*?)\\\]/g, "$1").replace(/\$\$/g, "");
  return t.replace(/\n{4,}/g, "\n\n\n");
}

/**
 * «📋 السبورة»: the same Arabic fixes, but the math is left exactly as written — «$$ … $$» and «$ … $» are what
 * the board draws (polishArabic strips them), and «# title» stays (it is the board's title line).
 */
export function polishBoard(text: string): string {
  if (!text) return text;
  const fix = (s: string) => {
    let t = fixDoubledLetters(s);
    t = t.replace(/([\u0621-\u064A\u0640]+)(?=[A-Za-z])/g, (ar) => (CLITIC.test(ar) || ar.endsWith("\u0640") ? ar : `${ar} `));
    t = t.replace(/([A-Za-z])(?=[\u0621-\u064A])/g, "$1 ");
    return t.split("\n").map((line) => line.replace(/\*\*/g, "")).join("\n");
  };
  const parts = text.replace(/[\u200B\uFEFF]/g, "").split(/(\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\$[^$\n]{1,200}\$)/g);
  return parts.map((p, i) => (i % 2 ? p : fix(p))).join("").replace(/\n{4,}/g, "\n\n\n");
}

/** Every string inside a generated JSON result (questions, options, explanations…). */
export function polishDeep<T>(v: T): T {
  if (typeof v === "string") return fixDoubledLetters(v) as T;
  if (Array.isArray(v)) return v.map((x) => polishDeep(x)) as T;
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, polishDeep(x)])) as T;
  return v;
}

/** Letters of a script that never belongs in an Arabic/English study answer (a model slipping into Chinese…). */
const STRAY = /[\u0400-\u04FF\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF\u0E00-\u0E7F\u0900-\u097F]/;
const STRAY_ALL = new RegExp(STRAY.source, "g");
const FOREIGN_SUBJECT = /صين|روس|ياباني|كوري|اللغة الهندية|chinese|mandarin|russian|japanese|korean|hindi|thai/i;
/**
 * True when an answer drifted into a script the student never asked for (the chain then asks the next
 * provider instead of showing it). `context` = the prompt: a Chinese-language course legitimately has Chinese.
 */
export function strayScript(answer: string, context = ""): boolean {
  if (FOREIGN_SUBJECT.test(context) || STRAY.test(context)) return false;
  return (answer.match(STRAY_ALL)?.length ?? 0) >= 3;
}
