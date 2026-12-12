/**
 * Language intelligence. Egyptian courses come in Arabic, English, or a mix (medicine,
 * engineering, pharmacy… study from English books but think and talk in Arabic). The
 * student picks a mode — or leaves it on "auto" and we follow the material itself.
 *
 *  ar    → everything in Arabic
 *  en    → everything in English
 *  mixed → exam questions, terms and definitions in English exactly as in the course;
 *          explanations, notes and feedback in simple Arabic (how Egyptian students study)
 *  auto  → resolved from the detected material language + the student's UI language
 */
export type Mode = "ar" | "en" | "mixed";
export type OutMode = Mode | "auto";

export function resolveMode(out: OutMode | undefined, uiLang: "ar" | "en", detected?: string): Mode {
  if (out && out !== "auto") return out;
  if (!out) return uiLang; // older clients: lang was the output language
  if (detected === "ar") return "ar";
  if (detected === "en" || detected === "mixed") return uiLang === "ar" ? "mixed" : "en";
  return uiLang;
}

/** Language for fixed UI-ish strings (disclaimers, fallbacks, mock data). */
export const baseLang = (m: Mode): "ar" | "en" => (m === "en" ? "en" : "ar");

/** Foreign-language SUBJECTS (English, French…): their content stays in that language whatever the mode. */
const FOREIGN: [RegExp, string][] = [
  [/إنجليز|انجليز|إنكليز|انكليز|انجلش|إنجلش|\benglish\b/i, "English"],
  [/فرنس(ي|ية|اوي)|\bfrench\b|fran[cç]ais/i, "French"],
  [/ألمان(ي|ية)|المان(ي|ية)|\bgerman\b|deutsch/i, "German"],
  [/إيطالي|ايطالي|\bitalian\b/i, "Italian"],
  [/إسبان|اسبان|\bspanish\b/i, "Spanish"],
];
export function foreignLanguageOf(subject = ""): string | null {
  for (const [re, name] of FOREIGN) if (re.test(subject)) return name;
  return null;
}
/**
 * A subject named in English letters («Chemistry», «Physics») = a languages-school / English-taught student:
 * their book's scientific terms are English. An Arabic name («كيمياء») = the Arabic track: Arabic terms.
 */
export const subjectInEnglish = (subject = "") => /[A-Za-z]{3,}/.test(subject) && !/[\u0621-\u064A]/.test(subject);

/** Spelling discipline for every Arabic answer (production: «يححصل», «التي طردية وعكسية», «بنفس العكس»). */
const AR_QUALITY = "Arabic quality: correct spelling — every word with its right letters, never a letter typed twice (e.g. «يحصل» not «يححصل»), no broken, half-finished or meaningless phrases, no words from other languages or scripts. Re-read each sentence before you answer.";

/**
 * One instruction block every prompt uses so the whole platform speaks the same way.
 * ctx.subject (optional): lets the zero-upload teacher pick the right terminology without any uploaded course.
 */
export function langDirective(m: Mode, purpose: "exam" | "chat" | "feedback" | "notes" = "exam", ctx: { subject?: string; stage?: string } = {}): string {
  const foreign = foreignLanguageOf(ctx.subject);
  if (m === "en") return "Output language: English — plain, concise, keeping the course's terminology.";
  const lines: string[] = [];
  if (m === "ar") {
    lines.push(purpose === "chat" || purpose === "feedback"
      ? "Output language: Arabic — warm, simple Egyptian Arabic (عامية مصرية بسيطة)."
      : "Output language: Arabic — clear Modern Standard Arabic with a friendly tone.");
    if (foreign) lines.push(`This is a ${foreign} language subject: texts, vocabulary, grammar rules' examples, questions, options and model answers stay in ${foreign} exactly as the student must write them in the exam; only your explanations to the student are in Arabic.`);
    else if (ctx.subject && subjectInEnglish(ctx.subject)) lines.push("The subject is named in English, so the student studies it in English (languages school / English-taught course): keep scientific terms, symbols and definitions in English exactly as an English textbook writes them; explain around them in Arabic.");
    else if (ctx.stage && /universit|جامع/i.test(ctx.stage)) lines.push("Scientific terms: as the student's faculty teaches them — Arabic where the course is taught in Arabic; where the field is taught in English (medicine, engineering, pharmacy, science…), the English term once in brackets after its Arabic meaning. Never leave a sentence half Arabic, half English.");
    else lines.push("Scientific terms: the Arabic terms of the Egyptian curriculum (Arabic-track students study in Arabic), e.g. «الاتزان الكيميائي»، «قاعدة لوشاتيليه»، «تفاعل انعكاسي»، «معدل التفاعل». Do not write English words; only if it really helps, give the English term ONCE in brackets right after the Arabic one, e.g. «قاعدة لوشاتيليه (Le Chatelier)». Exception: a term the student's own course material writes in English stays as the material writes it. Chemical formulas, symbols and units stay as usual (H2O، Kc، mol/L).");
    lines.push(AR_QUALITY);
    return lines.join("\n");
  }
  // mixed
  return [
    "Output language: MIXED (Egyptian university style).",
    purpose === "exam"
      ? "- Exam questions, options, model answers and flashcard fronts in ENGLISH, worded exactly like the course/examiner (the real exam is in English)."
      : "- Technical terms, definitions, formulas and anything the student must write in the exam stay in ENGLISH exactly as the course writes them.",
    "- Explanations, why-notes, tips, summaries and feedback in simple Egyptian Arabic, with the English term in brackets the first time, e.g. «الانقسام الميوزي (Meiosis)».",
    `- ${AR_QUALITY.replace("no words from other languages or scripts", "no words from scripts other than Arabic and English")}`,
  ].join("\n");
}

export const modeSchemaValues = ["ar", "en", "mixed"] as const;
export const outModeValues = ["auto", "ar", "en", "mixed"] as const;
