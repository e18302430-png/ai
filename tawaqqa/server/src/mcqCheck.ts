/**
 * «الشرح لازم يوافق الإجابة»: a cheap, deterministic check that a generated MCQ's own answer/explanation does not
 * point at a DIFFERENT option than its key (models sometimes write the reasoning for one option and key another).
 * Only clear evidence counts — an explicit «الإجابة الصحيحة: ب» / "the answer is (C)", or an `answer` field that is
 * exactly another option's text. Anything unclear is not a conflict (the blind checker still re-solves every key).
 */
const AR_LETTER: Record<string, number> = { "أ": 0, "ا": 0, "ب": 1, "ج": 2, "د": 3, "ه": 4, "هـ": 4 };
const EN_LETTER: Record<string, number> = { a: 0, b: 1, c: 2, d: 3, e: 4 };

/** Arabic/English text reduced to its letters and digits, so «(ب) الماء.» and "ب- الماء" compare equal to «الماء». */
export function normOption(s: string): string {
  return s
    .replace(/^\s*[([]?\s*(?:(?:[أابجده]|هـ|[A-Ea-e])\s*[)\].:\-–]|\d\s*[)\]\-–])\s*/u, "") // a leading label «ب)» «(C)» «2)»
    .replace(/[ً-ْٰـ]/g, "")
    .replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

/** The option index an explanation explicitly names as correct, or null. */
export function namedOption(text: string): number | null {
  const ar = text.match(/(?:الإجابة|الاجابة|الإجابه|الاجابه|الاختيار|الخيار)\s*(?:الصحيحة|الصحيحه|الصح|الصواب|السليمة)?\s*(?:هي|هو|:|=|-)?\s*[«(]?\s*(هـ|[أابجد])\s*(?:[)»]|(?=[\s.,،:؛!]|$))/u);
  if (ar) return AR_LETTER[ar[1]] ?? null;
  // English: "(c)" or a capital "C" only — "the answer is a mixture" names no option.
  const en = text.match(/\b(?:correct\s+(?:answer|option|choice)|the\s+answer|answer)\s*(?:is|:|=)\s*(?:option\s+)?(?:\(([A-Ea-e])\)|([A-E])(?=[\s.,;:!)]|$))/i);
  if (en) { const l = en[1] ?? en[2]; if (en[2] && en[2] !== en[2].toUpperCase()) return null; return EN_LETTER[l.toLowerCase()] ?? null; }
  return null;
}

/**
 * True when the question's own text contradicts its key: `answer` is exactly another option, or the
 * explanation explicitly names another option as the correct one.
 */
export function keyConflict(q: { options: string[]; correct: number | null; answer?: string; explanation?: string }): boolean {
  if (q.correct === null || q.correct < 0 || q.correct >= q.options.length) return false;
  if (q.answer?.trim()) {
    const a = normOption(q.answer);
    const norms = q.options.map(normOption);
    const hits = norms.map((o, i) => (o && o === a ? i : -1)).filter((i) => i >= 0);
    if (hits.length && !hits.includes(q.correct)) return true;
    const named = namedOption(q.answer);
    if (named !== null && named < q.options.length && named !== q.correct) return true;
  }
  if (q.explanation?.trim()) {
    const named = namedOption(q.explanation);
    if (named !== null && named < q.options.length && named !== q.correct) return true;
  }
  return false;
}
