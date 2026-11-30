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

/** One instruction block every prompt uses so the whole platform speaks the same way. */
export function langDirective(m: Mode, purpose: "exam" | "chat" | "feedback" | "notes" = "exam"): string {
  if (m === "en") return "Output language: English — plain, concise, keeping the course's terminology.";
  if (m === "ar")
    return purpose === "chat" || purpose === "feedback"
      ? "Output language: Arabic — warm, simple Egyptian Arabic (عامية مصرية بسيطة); keep any technical term the course writes in English in English."
      : "Output language: Arabic — clear Modern Standard Arabic with a friendly tone; keep any technical term the course writes in English in English.";
  // mixed
  return [
    "Output language: MIXED (Egyptian university style).",
    purpose === "exam"
      ? "- Exam questions, options, model answers and flashcard fronts in ENGLISH, worded exactly like the course/examiner (the real exam is in English)."
      : "- Technical terms, definitions, formulas and anything the student must write in the exam stay in ENGLISH exactly as the course writes them.",
    "- Explanations, why-notes, tips, summaries and feedback in simple Egyptian Arabic, with the English term in brackets the first time, e.g. «الانقسام الميوزي (Meiosis)».",
  ].join("\n");
}

export const modeSchemaValues = ["ar", "en", "mixed"] as const;
export const outModeValues = ["auto", "ar", "en", "mixed"] as const;
