/**
 * Question style per faculty family — the same engine serves every Egyptian faculty and
 * every Thanaweya track, but asks questions the way THAT field is examined.
 */
export interface Style {
  family: string;
  instructions: string;
}

const has = (s: string, words: string[]) => words.some((w) => s.includes(w));

export function facultyStyle(level: string, track: string): Style {
  const t = (track || "").toLowerCase();
  // Azhar secondary tracks are named "ثانوية أزهرية …"; at university only the Azhar-specific
  // faculties (not e.g. Azhar medicine, which is examined like any medicine faculty).
  const azharSecondary = level === "thanaweya" && has(t, ["أزهر", "azhar"]);
  const azharFaculty = level !== "thanaweya" && has(t, ["(أزهر)", "(azhar)", "أصول الدين", "الدعوة الإسلامية", "القرآن الكريم", "الدراسات الإسلامية", "usul al-din", "da'wa", "holy quran"]);
  if (azharSecondary || azharFaculty)
    return {
      family: "azhar",
      instructions:
        level === "thanaweya"
          ? "Al-Azhar secondary (الثانوية الأزهرية): written questions as in Azhar papers — إعراب ما تحته خط and extracting grammar/morphology rules with an example (نحو، صرف), balagha devices in a given text, explaining a verse/hadith/poem and its lessons, fiqh rulings with their evidence (الدليل) and the madhhab's opinion as given in the book, tawheed definitions with proofs, plus MCQs for science/literary subjects in ministry style. Quote Quran and hadith only exactly as in the material; never invent evidence."
          : "Al-Azhar university: definitions (لغة واصطلاحًا), the scholars' opinions with their evidence and the preferred view (الراجح) as given in the material, إعراب and شواهد for Arabic subjects, explaining texts, compare questions and short essays; quote Quran/hadith only exactly as in the material.",
    };
  if (level === "thanaweya") {
    if (has(t, ["بكالوريا", "baccalaureate"]))
      return { family: "baccalaureate", instructions: "Egyptian Baccalaureate: half multiple-choice (4 options, one best answer), half written answers that need reasoning; ministry wording and difficulty." };
    return { family: "thanaweya", instructions: "Thanaweya Amma (revised system): mostly multiple-choice with 4 options for the bubble sheet (one clearly correct, plausible distractors, no 'all of the above'), plus a few short written questions; ministry wording, Egyptian curriculum terms." };
  }
  if (has(t, ["تمريض", "nursing"]))
    return { family: "nursing", instructions: "Nursing: clinical scenario MCQs (patient, vitals, situation → the nurse's FIRST/PRIORITY action), nursing process (assessment, diagnosis, planning, intervention, evaluation), patient safety and infection control, and medication/dosage calculation problems with the formula shown." };
  if (has(t, ["طب بشري", "medicine", "طب ", "الطب"]) && !has(t, ["بيطري", "veterinary", "أسنان", "dent"]))
    return { family: "medicine", instructions: "Medicine: single-best-answer clinical vignettes (age, sex, presentation, findings → diagnosis / next best step / mechanism), anatomy/physiology/pathology/pharmacology recall where relevant, and a few 'most likely' questions in the style of the national licensing exam." };
  if (has(t, ["أسنان", "dent"]))
    return { family: "dentistry", instructions: "Dentistry: clinical dental case MCQs (patient complaint, oral findings, radiograph description → diagnosis / treatment), dental materials and oral anatomy recall." };
  if (has(t, ["صيدلة", "pharm"]))
    return { family: "pharmacy", instructions: "Pharmacy: mechanism of action, drug–drug interactions, side effects, dosage and pharmaceutical calculations (formula shown), and patient-counselling scenarios." };
  if (has(t, ["بيطري", "veterinary"]))
    return { family: "veterinary", instructions: "Veterinary medicine: animal case scenarios (species, signs → diagnosis / treatment), anatomy and infectious disease recall." };
  if (has(t, ["علاج طبيعي", "physical therapy", "physiotherapy"]))
    return { family: "physio", instructions: "Physical therapy: patient cases → assessment findings, contraindications and the most appropriate exercise/modality, plus biomechanics recall." };
  if (has(t, ["حاسب", "ذكاء", "computer", "معلومات", " ai"]))
    return { family: "computing", instructions: "Computing/AI: code-tracing ('what is the output?'), algorithm complexity, short problems to solve step by step, and concept MCQs; show any code in plain text." };
  if (has(t, ["هندسة", "engineering", "طاقة"]))
    return { family: "engineering", instructions: "Engineering: numerical problems with given values to solve step by step (units, formula, substitution, result), plus concept MCQs about principles; make the numbers consistent and the worked answer correct." };
  if (has(t, ["تجارة", "commerce", "business", "اقتصاد", "economics", "إدارة", "محاسب"]))
    return { family: "commerce", instructions: "Commerce/economics: calculation problems (accounting entries, ratios, cost, interest, statistics) with worked answers, short case questions, and concept MCQs/true-false as in Egyptian commerce exams." };
  if (has(t, ["حقوق", "law", "شريعة", "sharia"]))
    return { family: "law", instructions: "Law: legal case scenarios ('واقعة') asking for the applicable rule, legal characterisation and the reasoning, plus definitions and compare questions; reference articles/principles only if they appear in the material." };
  if (has(t, ["علوم", "science", "زراعة", "agricult", "biotech"]))
    return { family: "science", instructions: "Science: concept MCQs, short explanations, labelled-diagram descriptions in words, and calculations with formula and units." };
  if (has(t, ["آداب", "arts", "ألسن", "لغات", "languages", "تربية", "education", "إعلام", "mass", "سياحة", "tourism", "آثار", "archae", "دار العلوم", "خدمة اجتماعية", "social"]))
    return { family: "humanities", instructions: "Humanities/social sciences: definitions, compare-and-contrast, 'explain with examples', short essay prompts with a model outline, and recall MCQs/true-false." };
  return { family: "general", instructions: "Mix exam-style multiple-choice (4 options), true/false with correction, short answers and one or two applied questions, matching how this subject is usually examined." };
}
