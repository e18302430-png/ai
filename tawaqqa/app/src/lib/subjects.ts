// Common subjects per faculty (first years + core courses) so the student picks University →
// Faculty → Subject instead of typing. Not exhaustive: every list ends with a free "other"
// entry, and subjects other students used for the same university+faculty (exam bank) are
// merged in at runtime. Names are the ones Egyptian students actually use.
import type { Subject, Track } from "./catalog";

/** Main language the material usually comes in — drives the smart default output mode. */
export type MaterialLang = "en" | "ar" | "mixed";

const s = (ar: string, en: string): Subject => ({ ar, en });

const MED_BASIC = [s("التشريح", "Anatomy"), s("الفسيولوجي", "Physiology"), s("الكيمياء الحيوية", "Biochemistry"), s("الهستولوجي", "Histology"), s("الباثولوجي", "Pathology"), s("الفارماكولوجي", "Pharmacology"), s("الميكروبيولوجي", "Microbiology"), s("الباراسيتولوجي", "Parasitology")];
const ENG_PREP = [s("رياضيات (1)", "Mathematics 1"), s("رياضيات (2)", "Mathematics 2"), s("فيزياء", "Physics"), s("ميكانيكا", "Mechanics"), s("كيمياء هندسية", "Engineering chemistry"), s("رسم هندسي", "Engineering drawing"), s("إنتاج", "Production engineering")];

export const FACULTY_SUBJECTS: Record<string, { lang: MaterialLang; subjects: Subject[] }> = {
  med: { lang: "en", subjects: [...MED_BASIC, s("الطب الشرعي والسموم", "Forensic medicine & toxicology"), s("طب المجتمع", "Community medicine"), s("الباطنة", "Internal medicine"), s("الجراحة", "Surgery"), s("النسا والتوليد", "Obstetrics & gynaecology"), s("الأطفال", "Paediatrics"), s("الرمد", "Ophthalmology"), s("الأنف والأذن", "ENT")] },
  dent: { lang: "en", subjects: [s("تشريح الأسنان", "Dental anatomy"), s("مواد الأسنان", "Dental materials"), s("بيولوجيا الفم", "Oral biology"), s("باثولوجيا الفم", "Oral pathology"), s("علاج تحفظي", "Operative dentistry"), s("تركيبات", "Prosthodontics"), s("جراحة الفم", "Oral surgery"), s("تقويم", "Orthodontics"), s("علاج الجذور", "Endodontics"), s("اللثة", "Periodontics"), ...MED_BASIC.slice(0, 4)] },
  pharm: { lang: "en", subjects: [s("كيمياء تحليلية", "Analytical chemistry"), s("كيمياء عضوية", "Organic chemistry"), s("صيدلانيات", "Pharmaceutics"), s("عقاقير", "Pharmacognosy"), s("فارماكولوجي", "Pharmacology"), s("كيمياء دوائية", "Medicinal chemistry"), s("ميكروبيولوجي", "Microbiology"), s("كيمياء حيوية", "Biochemistry"), s("صيدلة إكلينيكية", "Clinical pharmacy"), s("سموم", "Toxicology")] },
  nurs: { lang: "en", subjects: [s("أساسيات التمريض", "Fundamentals of nursing"), s("تمريض باطني جراحي", "Medical-surgical nursing"), s("تمريض الأطفال", "Paediatric nursing"), s("تمريض النساء والتوليد", "Maternity nursing"), s("تمريض الحالات الحرجة", "Critical care nursing"), s("تمريض الصحة النفسية", "Psychiatric nursing"), s("تمريض صحة المجتمع", "Community health nursing"), s("إدارة التمريض", "Nursing administration"), s("تشريح", "Anatomy"), s("فسيولوجي", "Physiology"), s("فارماكولوجي", "Pharmacology")] },
  pt: { lang: "en", subjects: [s("تشريح", "Anatomy"), s("فسيولوجي", "Physiology"), s("بيوميكانيكا", "Biomechanics"), s("كينزيولوجي", "Kinesiology"), s("علاج طبيعي للعظام", "Orthopaedic PT"), s("علاج طبيعي للأعصاب", "Neurological PT"), s("علاج طبيعي للأطفال", "Paediatric PT"), s("وسائل كهربية", "Electrotherapy")] },
  vet: { lang: "en", subjects: [s("تشريح", "Anatomy"), s("فسيولوجي", "Physiology"), s("هستولوجي", "Histology"), s("باثولوجي", "Pathology"), s("فارماكولوجي", "Pharmacology"), s("طفيليات", "Parasitology"), s("أمراض معدية", "Infectious diseases"), s("جراحة", "Surgery"), s("ولادة وتناسليات", "Theriogenology"), s("رقابة صحية على اللحوم", "Meat hygiene")] },
  applied_med: { lang: "en", subjects: [s("تشريح", "Anatomy"), s("فسيولوجي", "Physiology"), s("كيمياء حيوية", "Biochemistry"), s("تحاليل طبية", "Clinical laboratory"), s("أشعة", "Radiology"), s("ميكروبيولوجي", "Microbiology"), s("هيماتولوجي", "Haematology")] },
  eng: { lang: "en", subjects: [...ENG_PREP, s("دوائر كهربية", "Electric circuits"), s("إلكترونيات", "Electronics"), s("ديناميكا حرارية", "Thermodynamics"), s("ميكانيكا موائع", "Fluid mechanics"), s("مقاومة مواد", "Strength of materials"), s("تحليل إنشائي", "Structural analysis"), s("خرسانة", "Reinforced concrete"), s("برمجة", "Programming"), s("نظم تحكم", "Control systems"), s("إشارات ونظم", "Signals & systems")] },
  energy_eng: { lang: "en", subjects: [...ENG_PREP, s("ديناميكا حرارية", "Thermodynamics"), s("طاقة متجددة", "Renewable energy"), s("محطات قوى", "Power plants"), s("آلات كهربية", "Electrical machines")] },
  cs: { lang: "en", subjects: [s("برمجة (1)", "Programming 1"), s("هياكل بيانات", "Data structures"), s("خوارزميات", "Algorithms"), s("رياضيات متقطعة", "Discrete mathematics"), s("قواعد بيانات", "Databases"), s("نظم تشغيل", "Operating systems"), s("شبكات", "Computer networks"), s("ذكاء اصطناعي", "Artificial intelligence"), s("تعلم آلي", "Machine learning"), s("هندسة برمجيات", "Software engineering"), s("برمجة كائنية", "Object-oriented programming"), s("إحصاء واحتمالات", "Probability & statistics"), s("أمن معلومات", "Information security")] },
  sci: { lang: "en", subjects: [s("كيمياء عامة", "General chemistry"), s("كيمياء عضوية", "Organic chemistry"), s("كيمياء فيزيائية", "Physical chemistry"), s("فيزياء عامة", "General physics"), s("رياضيات بحتة", "Pure mathematics"), s("علم الحيوان", "Zoology"), s("علم النبات", "Botany"), s("جيولوجيا", "Geology"), s("ميكروبيولوجي", "Microbiology"), s("كيمياء حيوية", "Biochemistry"), s("إحصاء", "Statistics")] },
  biotech: { lang: "en", subjects: [s("بيولوجيا جزيئية", "Molecular biology"), s("هندسة وراثية", "Genetic engineering"), s("كيمياء حيوية", "Biochemistry"), s("ميكروبيولوجي", "Microbiology"), s("بيوانفورماتكس", "Bioinformatics")] },
  agri: { lang: "mixed", subjects: [s("محاصيل", "Crop science"), s("أراضي", "Soil science"), s("وقاية نبات", "Plant protection"), s("بساتين", "Horticulture"), s("إنتاج حيواني", "Animal production"), s("اقتصاد زراعي", "Agricultural economics"), s("كيمياء زراعية", "Agricultural chemistry"), s("وراثة", "Genetics")] },
  com: { lang: "ar", subjects: [s("محاسبة مالية", "Financial accounting"), s("محاسبة تكاليف", "Cost accounting"), s("مراجعة", "Auditing"), s("اقتصاد جزئي", "Microeconomics"), s("اقتصاد كلي", "Macroeconomics"), s("مبادئ إدارة", "Principles of management"), s("تسويق", "Marketing"), s("رياضيات مالية", "Financial mathematics"), s("إحصاء", "Statistics"), s("تأمين", "Insurance"), s("قانون تجاري", "Commercial law"), s("نظم معلومات محاسبية", "Accounting information systems"), s("ضرائب", "Taxation")] },
  bus: { lang: "en", subjects: [s("مبادئ إدارة", "Principles of management"), s("تسويق", "Marketing"), s("محاسبة", "Accounting"), s("تمويل", "Finance"), s("موارد بشرية", "Human resources"), s("إدارة عمليات", "Operations management"), s("اقتصاد", "Economics"), s("إحصاء", "Business statistics")] },
  econ: { lang: "mixed", subjects: [s("اقتصاد جزئي", "Microeconomics"), s("اقتصاد كلي", "Macroeconomics"), s("علوم سياسية", "Political science"), s("إحصاء", "Statistics"), s("نظم سياسية", "Political systems"), s("علاقات دولية", "International relations"), s("اقتصاد قياسي", "Econometrics"), s("إدارة عامة", "Public administration")] },
  law: { lang: "ar", subjects: [s("المدخل للعلوم القانونية", "Introduction to law"), s("القانون المدني", "Civil law"), s("القانون الجنائي (العقوبات)", "Criminal law"), s("الإجراءات الجنائية", "Criminal procedure"), s("القانون الدستوري", "Constitutional law"), s("القانون الإداري", "Administrative law"), s("المرافعات", "Civil procedure"), s("القانون التجاري", "Commercial law"), s("القانون الدولي العام", "Public international law"), s("الشريعة الإسلامية", "Islamic sharia"), s("الأحوال الشخصية", "Personal status law"), s("قانون العمل", "Labour law"), s("المالية العامة", "Public finance")] },
  arts: { lang: "ar", subjects: [s("علم النفس", "Psychology"), s("علم الاجتماع", "Sociology"), s("التاريخ", "History"), s("الجغرافيا", "Geography"), s("الفلسفة", "Philosophy"), s("اللغة العربية", "Arabic language"), s("اللغة الإنجليزية", "English language"), s("المكتبات والمعلومات", "Library & information science"), s("الإعلام", "Media")] },
  alsun: { lang: "mixed", subjects: [s("ترجمة", "Translation"), s("لغويات", "Linguistics"), s("أدب", "Literature"), s("قواعد", "Grammar"), s("مقال", "Essay writing"), s("ترجمة فورية", "Interpretation")] },
  lang: { lang: "mixed", subjects: [s("ترجمة", "Translation"), s("لغويات", "Linguistics"), s("أدب", "Literature"), s("قواعد", "Grammar"), s("مقال", "Essay writing")] },
  edu: { lang: "ar", subjects: [s("أصول التربية", "Foundations of education"), s("علم النفس التربوي", "Educational psychology"), s("المناهج وطرق التدريس", "Curricula & teaching methods"), s("تكنولوجيا التعليم", "Educational technology"), s("الصحة النفسية", "Mental health"), s("القياس والتقويم", "Measurement & evaluation"), s("التربية المقارنة", "Comparative education")] },
  spec_edu: { lang: "ar", subjects: [s("تكنولوجيا التعليم", "Educational technology"), s("علم النفس التربوي", "Educational psychology"), s("المناهج وطرق التدريس", "Curricula & teaching methods"), s("الحاسب الآلي", "Computer"), s("الاقتصاد المنزلي", "Home economics"), s("الإعلام التربوي", "Educational media")] },
  kg: { lang: "ar", subjects: [s("سيكولوجية الطفل", "Child psychology"), s("أدب الأطفال", "Children's literature"), s("مناهج رياض الأطفال", "Kindergarten curricula"), s("الصحة النفسية للطفل", "Child mental health")] },
  phys_ed: { lang: "ar", subjects: [s("التشريح الرياضي", "Sports anatomy"), s("فسيولوجيا الرياضة", "Exercise physiology"), s("الميكانيكا الحيوية", "Biomechanics"), s("التدريب الرياضي", "Sports training"), s("علم النفس الرياضي", "Sports psychology"), s("الإدارة الرياضية", "Sports management")] },
  mass: { lang: "ar", subjects: [s("مدخل إلى الإعلام", "Introduction to media"), s("الصحافة", "Journalism"), s("الإذاعة والتلفزيون", "Radio & TV"), s("العلاقات العامة والإعلان", "PR & advertising"), s("نظريات الإعلام", "Media theories"), s("الإعلام الرقمي", "Digital media"), s("التشريعات الإعلامية", "Media law")] },
  fine: { lang: "ar", subjects: [s("تاريخ الفن", "Art history"), s("رسم", "Drawing"), s("تصوير", "Painting"), s("نحت", "Sculpture"), s("جرافيك", "Graphics"), s("عمارة", "Architecture")] },
  applied_arts: { lang: "ar", subjects: [s("تاريخ الفن", "Art history"), s("تصميم", "Design"), s("طباعة ونشر", "Printing & publishing"), s("تصميم داخلي", "Interior design"), s("نسيج", "Textiles")] },
  music_ed: { lang: "ar", subjects: [s("نظريات الموسيقى", "Music theory"), s("تاريخ الموسيقى", "Music history"), s("صولفيج", "Solfège"), s("هارموني", "Harmony")] },
  art_ed: { lang: "ar", subjects: [s("تاريخ الفن", "Art history"), s("طرق تدريس التربية الفنية", "Art teaching methods"), s("رسم", "Drawing"), s("أشغال فنية", "Crafts")] },
  tour: { lang: "mixed", subjects: [s("مبادئ السياحة", "Principles of tourism"), s("إدارة فنادق", "Hotel management"), s("إرشاد سياحي", "Tour guiding"), s("آثار مصرية", "Egyptian antiquities"), s("تسويق سياحي", "Tourism marketing"), s("لغة فرنسية", "French")] },
  archaeo: { lang: "ar", subjects: [s("آثار مصرية قديمة", "Ancient Egyptian archaeology"), s("آثار إسلامية", "Islamic archaeology"), s("آثار يونانية رومانية", "Graeco-Roman archaeology"), s("اللغة المصرية القديمة", "Ancient Egyptian language"), s("ترميم", "Conservation")] },
  dar: { lang: "ar", subjects: [s("النحو والصرف", "Grammar & morphology"), s("البلاغة", "Rhetoric"), s("الأدب العربي", "Arabic literature"), s("النقد الأدبي", "Literary criticism"), s("علم اللغة", "Linguistics"), s("الشريعة الإسلامية", "Islamic sharia"), s("الفلسفة الإسلامية", "Islamic philosophy"), s("التاريخ الإسلامي", "Islamic history")] },
  social: { lang: "ar", subjects: [s("مدخل الخدمة الاجتماعية", "Introduction to social work"), s("خدمة الفرد", "Casework"), s("خدمة الجماعة", "Group work"), s("تنظيم المجتمع", "Community organisation"), s("علم النفس", "Psychology"), s("علم الاجتماع", "Sociology"), s("الإحصاء الاجتماعي", "Social statistics")] },
  home_econ: { lang: "ar", subjects: [s("التغذية وعلوم الأطعمة", "Nutrition & food science"), s("الملابس والنسيج", "Clothing & textiles"), s("إدارة المنزل", "Home management"), s("السكن", "Housing")] },
  urban: { lang: "en", subjects: [s("تخطيط عمراني", "Urban planning"), s("تخطيط إقليمي", "Regional planning"), s("نظم معلومات جغرافية", "GIS"), s("إسكان", "Housing")] },
  african: { lang: "ar", subjects: [s("جغرافيا أفريقيا", "African geography"), s("تاريخ أفريقيا", "African history"), s("سياسة واقتصاد أفريقيا", "African politics & economics")] },
  tech_ind: { lang: "mixed", subjects: [s("رياضيات", "Mathematics"), s("فيزياء", "Physics"), s("رسم صناعي", "Technical drawing"), s("كهرباء", "Electricity"), s("ميكانيكا", "Mechanics"), s("طرق تدريس", "Teaching methods")] },
  archi: { lang: "en", subjects: [s("تصميم معماري", "Architectural design"), s("تاريخ العمارة", "History of architecture"), s("إنشاءات", "Building construction"), s("رسم معماري", "Architectural drawing")] },
  // Al-Azhar faculties (Arabic material)
  usul: { lang: "ar", subjects: [s("التفسير", "Tafsir"), s("الحديث", "Hadith"), s("العقيدة", "Aqidah"), s("الفلسفة", "Philosophy"), s("الدعوة", "Da'wa"), s("علوم القرآن", "Quranic sciences"), s("مصطلح الحديث", "Hadith terminology"), s("النحو", "Grammar"), s("الفقه", "Fiqh")] },
  sharia_law: { lang: "ar", subjects: [s("الفقه المقارن", "Comparative fiqh"), s("أصول الفقه", "Usul al-fiqh"), s("الفقه (حسب المذهب)", "Fiqh (madhhab)"), s("القانون المدني", "Civil law"), s("القانون الجنائي", "Criminal law"), s("القانون الدستوري", "Constitutional law"), s("القانون الإداري", "Administrative law"), s("التفسير", "Tafsir"), s("الحديث", "Hadith"), s("الأحوال الشخصية", "Personal status")] },
  islamic: { lang: "ar", subjects: [s("الفقه", "Fiqh"), s("أصول الفقه", "Usul al-fiqh"), s("التفسير", "Tafsir"), s("الحديث", "Hadith"), s("النحو", "Grammar"), s("الصرف", "Morphology"), s("البلاغة", "Rhetoric"), s("الأدب", "Literature"), s("التاريخ الإسلامي", "Islamic history")] },
  arabic_lang: { lang: "ar", subjects: [s("النحو", "Grammar"), s("الصرف", "Morphology"), s("البلاغة", "Rhetoric"), s("الأدب والنصوص", "Literature & texts"), s("النقد", "Criticism"), s("العروض والقافية", "Prosody"), s("فقه اللغة", "Philology"), s("علم اللغة", "Linguistics")] },
  dawa: { lang: "ar", subjects: [s("الدعوة", "Da'wa"), s("الخطابة", "Rhetoric & preaching"), s("الثقافة الإسلامية", "Islamic culture"), s("الأديان والمذاهب", "Religions & sects"), s("التفسير", "Tafsir"), s("الحديث", "Hadith")] },
  quran: { lang: "ar", subjects: [s("القراءات", "Qira'at"), s("التجويد", "Tajweed"), s("التفسير", "Tafsir"), s("علوم القرآن", "Quranic sciences"), s("رسم المصحف", "Mushaf orthography")] },
  tech: { lang: "mixed", subjects: [s("رياضيات", "Mathematics"), s("فيزياء", "Physics"), s("تكنولوجيا المعلومات", "Information technology"), s("ميكاترونكس", "Mechatronics"), s("طاقة متجددة", "Renewable energy"), s("أوتوترونكس", "Autotronics")] },
  other: { lang: "ar", subjects: [] },
};

/** Material language guess for a faculty at a university type (private/international teach in English). */
export function materialLang(facultyId: string, uniType?: string): MaterialLang {
  const base = FACULTY_SUBJECTS[facultyId]?.lang ?? "ar";
  if ((uniType === "private" || uniType === "international") && base !== "ar") return "en";
  if ((uniType === "private" || uniType === "international") && ["com", "econ", "mass", "arts"].includes(facultyId)) return "mixed";
  return base;
}

/* ---------- Al-Azhar secondary (الثانوية الأزهرية) — docs/experts/17; verify yearly ----------
 * 2026/27: 1st year follows the Baccalaureate (one shared year: Azhar sharia/Arabic subjects +
 * the ministry's general subjects). 2nd/3rd year keep the science/literary split. */
const out = (ar: string, en: string): Subject => ({ ar, en, counted: false });
const AZ_SHARIA = [s("القرآن الكريم", "Holy Quran"), s("التفسير", "Tafsir"), s("الحديث", "Hadith"), s("التوحيد", "Tawheed"), s("الفقه", "Fiqh")];
const AZ_ARABIC = [s("النحو", "Grammar (Nahw)"), s("الصرف", "Morphology (Sarf)"), s("البلاغة", "Rhetoric (Balagha)"), s("الأدب والنصوص", "Literature & texts"), s("المطالعة", "Reading"), s("الإنشاء", "Composition")];
const AZ_MATH = [s("الجبر والهندسة الفراغية", "Algebra & solid geometry"), s("التفاضل والتكامل", "Calculus"), s("الاستاتيكا", "Statics"), s("الديناميكا", "Dynamics")];
const AZ_SCI = [s("الفيزياء", "Physics"), s("الكيمياء", "Chemistry"), s("الأحياء", "Biology"), ...AZ_MATH];
const AZ_LIT = [s("التاريخ", "History"), s("الجغرافيا", "Geography"), s("المنطق", "Logic"), s("علم النفس والاجتماع", "Psychology & sociology"), s("الإحصاء", "Statistics"), s("العروض والقافية", "Prosody")];
const AZ_LANG = [s("اللغة الأجنبية الأولى", "First foreign language"), out("اللغة الأجنبية الثانية", "Second foreign language")];
const AZ_G1 = [...AZ_SHARIA, ...AZ_ARABIC.slice(0, 4), s("العلوم المتكاملة", "Integrated science"), s("الرياضيات", "Mathematics"), s("الفلسفة والمنطق", "Philosophy & logic"), s("التاريخ المصري", "Egyptian history"), s("اللغة الأجنبية الأولى", "First foreign language"), out("اللغة الأجنبية الثانية", "Second foreign language"), out("البرمجة", "Programming")];

export const AZHAR_TRACKS: Track[] = [
  { id: "az3:sci", ar: "الثانوية الأزهرية — الصف الثالث — علمي", en: "Azhar secondary — 3rd year — Science", subjects: [...AZ_SCI, ...AZ_SHARIA, ...AZ_ARABIC.slice(0, 4), ...AZ_LANG] },
  { id: "az3:lit", ar: "الثانوية الأزهرية — الصف الثالث — أدبي", en: "Azhar secondary — 3rd year — Literary", subjects: [...AZ_SHARIA, ...AZ_ARABIC, ...AZ_LIT, ...AZ_LANG] },
  { id: "az2:sci", ar: "الثانوية الأزهرية — الصف الثاني — علمي", en: "Azhar secondary — 2nd year — Science", subjects: [...AZ_SCI, ...AZ_SHARIA, ...AZ_ARABIC.slice(0, 4), ...AZ_LANG] },
  { id: "az2:lit", ar: "الثانوية الأزهرية — الصف الثاني — أدبي", en: "Azhar secondary — 2nd year — Literary", subjects: [...AZ_SHARIA, ...AZ_ARABIC, ...AZ_LIT, ...AZ_LANG] },
  { id: "az1:general", ar: "الثانوية الأزهرية — الصف الأول (بكالوريا أزهرية)", en: "Azhar secondary — 1st year (Azhar Baccalaureate)", subjects: AZ_G1 },
];

/** Thanaweya subjects taught in English in language schools — still Arabic by default. */
export function subjectsFor(facultyId: string): Subject[] {
  return FACULTY_SUBJECTS[facultyId]?.subjects ?? [];
}
