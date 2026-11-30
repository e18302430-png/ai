// Subjects per Thanaweya Amma track (2026/27 revised system) and university faculties.
// Source: docs/experts/04-exam-pedagogy.md — editable here when the ministry changes things.

export type Level = "thanaweya" | "university";

export interface Track {
  id: string;
  ar: string;
  en: string;
  subjects: { ar: string; en: string }[];
}

const S = (ar: string, en: string) => ({ ar, en });
const COMMON = [S("اللغة العربية", "Arabic"), S("اللغة الأجنبية الأولى (إنجليزي)", "First foreign language (English)")];
const EXTRA = [S("اللغة الأجنبية الثانية", "Second foreign language"), S("التربية الدينية", "Religious education"), S("التربية الوطنية", "Civic education")];

export const THANAWEYA_TRACKS: Track[] = [
  { id: "sci", ar: "علمي علوم", en: "Science", subjects: [...COMMON, S("الفيزياء", "Physics"), S("الكيمياء", "Chemistry"), S("الأحياء", "Biology"), ...EXTRA] },
  { id: "math", ar: "علمي رياضة", en: "Mathematics", subjects: [...COMMON, S("الرياضيات (تفاضل وتكامل)", "Calculus"), S("الرياضيات (جبر وهندسة فراغية)", "Algebra & solid geometry"), S("الرياضيات (ديناميكا واستاتيكا)", "Mechanics"), S("الفيزياء", "Physics"), S("الكيمياء", "Chemistry"), ...EXTRA] },
  { id: "lit", ar: "أدبي", en: "Literary", subjects: [...COMMON, S("التاريخ", "History"), S("الجغرافيا", "Geography"), S("الإحصاء", "Statistics"), ...EXTRA] },
  {
    id: "bac",
    ar: "البكالوريا المصرية",
    en: "Egyptian Baccalaureate",
    subjects: [...COMMON, S("التاريخ", "History"), S("الأحياء", "Biology"), S("الكيمياء متقدم", "Advanced chemistry"), S("الرياضيات", "Mathematics"), S("الفيزياء متقدم", "Advanced physics"), S("الاقتصاد متقدم", "Advanced economics"), S("الجغرافيا متقدم", "Advanced geography"), S("الإحصاء", "Statistics")],
  },
];

export const FACULTIES: { id: string; ar: string; en: string }[] = [
  { id: "med", ar: "طب بشري", en: "Medicine" },
  { id: "dent", ar: "طب أسنان", en: "Dentistry" },
  { id: "pharm", ar: "صيدلة", en: "Pharmacy" },
  { id: "nurs", ar: "تمريض", en: "Nursing" },
  { id: "vet", ar: "طب بيطري", en: "Veterinary medicine" },
  { id: "pt", ar: "علاج طبيعي", en: "Physical therapy" },
  { id: "eng", ar: "هندسة", en: "Engineering" },
  { id: "cs", ar: "حاسبات ومعلومات / ذكاء اصطناعي", en: "Computer science / AI" },
  { id: "sci", ar: "علوم", en: "Science" },
  { id: "agri", ar: "زراعة", en: "Agriculture" },
  { id: "com", ar: "تجارة", en: "Commerce / Business" },
  { id: "econ", ar: "اقتصاد وعلوم سياسية", en: "Economics & political science" },
  { id: "law", ar: "حقوق", en: "Law" },
  { id: "arts", ar: "آداب", en: "Arts" },
  { id: "lang", ar: "ألسن / لغات وترجمة", en: "Languages & translation" },
  { id: "edu", ar: "تربية", en: "Education" },
  { id: "mass", ar: "إعلام", en: "Mass communication" },
  { id: "fa", ar: "فنون جميلة / تطبيقية", en: "Fine / applied arts" },
  { id: "tour", ar: "سياحة وفنادق", en: "Tourism & hotels" },
  { id: "azhar", ar: "كليات الأزهر", en: "Al-Azhar faculties" },
  { id: "other", ar: "كلية أخرى", en: "Other faculty" },
];
