// Demo data used when no API key is configured (MOCK_AI=1), so the app can be
// tried end-to-end. Clearly labelled as a demo in the result title.
import type { AnalyzeMeta, BookSummary, Extraction, Generation, Grade, LectureNotes, QBank, Stage, RankedTopic, ScanResult } from "./schemas.js";
import type { Transcript } from "./stt.js";

const AR = [
  ["التيار الكهربي وقانون أوم", "الفصل 1", 0.14, 0.8, ["قانون أوم: V = IR", "المقاومة النوعية ρ = RA/L", "التوصيل على التوالي والتوازي"]],
  ["قانونا كيرشوف", "الفصل 1", 0.1, 0.7, ["مجموع التيارات عند نقطة = صفر", "مجموع فروق الجهد في مسار مغلق = صفر"]],
  ["التأثير المغناطيسي للتيار", "الفصل 2", 0.13, 0.6, ["كثافة الفيض حول سلك مستقيم B = μI/2πd", "قاعدة اليد اليمنى لأمبير"]],
  ["القوة المؤثرة على سلك في مجال", "الفصل 2", 0.09, 0.4, ["F = BIL sinθ", "عزم الازدواج على ملف"]],
  ["أجهزة القياس الكهربي", "الفصل 2", 0.08, 0.5, ["الجلفانومتر", "تحويله لأميتر بمجزئ تيار", "تحويله لفولتميتر بمضاعف جهد"]],
  ["الحث الكهرومغناطيسي", "الفصل 3", 0.15, 0.9, ["قانون فاراداي emf = -N ΔΦ/Δt", "قاعدة لنز", "المحول الكهربي"]],
  ["دوائر التيار المتردد", "الفصل 4", 0.12, 0.5, ["المفاعلة الحثية XL = 2πfL", "المعاوقة Z", "دائرة الرنين"]],
  ["ازدواجية الموجة والجسيم", "الفصل 5", 0.1, 0.3, ["الظاهرة الكهروضوئية", "معادلة أينشتاين hf = W + KE"]],
  ["الليزر", "الفصل 7", 0.09, 0.2, ["الانبعاث المستحث", "خصائص شعاع الليزر"]],
] as const;

const EN = [
  ["Electric current & Ohm's law", "Ch 1", 0.14, 0.8, ["Ohm's law V = IR", "Resistivity ρ = RA/L", "Series vs parallel"]],
  ["Kirchhoff's laws", "Ch 1", 0.1, 0.7, ["Junction rule ΣI = 0", "Loop rule ΣV = 0"]],
  ["Magnetic effect of current", "Ch 2", 0.13, 0.6, ["B = μI/2πd for a straight wire", "Ampère's right-hand rule"]],
  ["Force on a wire in a field", "Ch 2", 0.09, 0.4, ["F = BIL sinθ", "Torque on a coil"]],
  ["Measuring instruments", "Ch 2", 0.08, 0.5, ["Galvanometer", "Shunt → ammeter", "Multiplier → voltmeter"]],
  ["Electromagnetic induction", "Ch 3", 0.15, 0.9, ["Faraday: emf = -N ΔΦ/Δt", "Lenz's rule", "Transformer"]],
  ["AC circuits", "Ch 4", 0.12, 0.5, ["XL = 2πfL", "Impedance Z", "Resonance"]],
  ["Wave–particle duality", "Ch 5", 0.1, 0.3, ["Photoelectric effect", "hf = W + KE"]],
  ["Lasers", "Ch 7", 0.09, 0.2, ["Stimulated emission", "Properties of laser light"]],
] as const;

// Past exams: which topic indexes each year asked (oldest → newest).
const PAST: { label: string; asked: number[] }[] = [
  { label: "2022", asked: [0, 1, 2, 5, 6, 7] },
  { label: "2023", asked: [0, 2, 4, 5, 6, 8] },
  { label: "2024", asked: [0, 1, 5, 3, 7] },
  { label: "2025", asked: [0, 2, 5, 4, 6] },
];

export function mockExtraction(meta: AnalyzeMeta): Extraction {
  const rows = meta.lang === "ar" ? AR : EN;
  const topics = rows.map(([name, chapter, coverage, emphasis, key_points], i) => ({
    id: `t${i + 1}`,
    name,
    chapter,
    coverage,
    emphasis,
    emphasis_evidence:
      emphasis >= 0.7
        ? [meta.lang === "ar" ? "اتكرر في 3 محاضرات وعليه نجمة \"مهم\"" : "Repeated in 3 lectures, starred as important"]
        : [],
    key_points: [...key_points],
  }));
  return {
    course_title: `${meta.subject} (${meta.lang === "ar" ? "عرض تجريبي" : "demo"})`,
    detected_language: meta.lang,
    topics,
    past_exams: PAST.map((p, order) => ({
      label: p.label,
      order,
      questions: p.asked.map((ti) => ({
        summary: `${rows[ti][0]} — Q`,
        topic_ids: [`t${ti + 1}`],
        type: ti % 3 === 0 ? ("problem" as const) : ("mcq" as const),
        bloom: "apply" as const,
        marks: ti % 3 === 0 ? 4 : 2,
        text: meta.lang === "ar" ? `سؤال عن «${rows[ti][0]}» كما ورد في امتحان ${p.label}.` : `A question on "${rows[ti][0]}" from the ${p.label} paper.`,
        answer: meta.lang === "ar" ? `الحل النموذجي: ${rows[ti][4][0]} — ثم طبّق القاعدة خطوة بخطوة واكتب الوحدة.` : `Model answer: ${rows[ti][4][0]} — then apply it step by step with units.`,
      })),
    })),
    files: meta.files.map((f, i) => ({ index: i + 1, kind: f.kind === "past_exam" ? ("past_exam" as const) : f.kind === "lecture" ? ("lecture" as const) : ("notes" as const), title: f.label || f.kind })),
    examiner_style: {
      summary:
        meta.lang === "ar"
          ? "الممتحن بيعتمد على الاختيار من متعدد مع مسألتين مقالي في الآخر، وبيحب مسائل الحث الكهرومغناطيسي وقانون أوم كل سنة تقريبًا."
          : "Mostly multiple choice plus two written problems at the end; Ohm's law and induction problems appear almost every year.",
      type_mix: [
        { type: "mcq", share: 0.8 },
        { type: "problem", share: 0.2 },
      ],
      typical_question_count: 10,
      typical_duration_minutes: 120,
      repeats_questions: true,
    },
  };
}

export function mockGeneration(meta: AnalyzeMeta, ranked: RankedTopic[]): Generation {
  const ar = meta.lang === "ar";
  const top = ranked.slice(0, 6);
  return {
    topic_notes: ranked.map((t) => ({
      topic_id: t.id,
      why: ar
        ? `اتسأل في ${t.times_asked} من ${t.exams_seen} امتحانات${t.last_asked ? `، آخر مرة ${t.last_asked}` : ""}.`
        : `Asked in ${t.times_asked} of ${t.exams_seen} exams${t.last_asked ? `, last in ${t.last_asked}` : ""}.`,
      likely_question_forms: ar ? ["مسألة حسابية", "اختر الإجابة الصحيحة"] : ["Numerical problem", "Choose the correct answer"],
    })),
    mock_exam: {
      title: ar ? `امتحان تجريبي — ${meta.subject}` : `Mock exam — ${meta.subject}`,
      duration_minutes: 120,
      instructions: ar ? "أجب عن جميع الأسئلة. (هذا امتحان تجريبي من وضع العرض)" : "Answer all questions. (Demo-mode mock exam)",
      questions: [
        ...top.slice(0, 4).map((t, i) => ({
          n: i + 1,
          topic_id: t.id,
          type: "mcq" as const,
          prompt: ar ? `أي مما يلي صحيح بخصوص: ${t.name}؟` : `Which statement about "${t.name}" is correct?`,
          options: [t.key_points[0] ?? "A", ar ? "عبارة خاطئة 1" : "Wrong 1", ar ? "عبارة خاطئة 2" : "Wrong 2", ar ? "عبارة خاطئة 3" : "Wrong 3"],
          correct_option: 0,
          model_answer: t.key_points[0] ?? "",
          marks: 2,
        })),
        {
          n: 5,
          topic_id: top[0]?.id ?? "t1",
          type: "problem" as const,
          prompt: ar
            ? "سلك مقاومته 10 أوم يمر به تيار 2 أمبير. احسب فرق الجهد بين طرفيه."
            : "A 10 Ω wire carries 2 A. Find the potential difference across it.",
          options: [],
          correct_option: null,
          model_answer: ar ? "V = IR = 2 × 10 = 20 فولت" : "V = IR = 2 × 10 = 20 V",
          marks: 4,
        },
      ],
    },
    last_night_summary: top.flatMap((t) => t.key_points.slice(0, 2)).slice(0, 10),
    flashcards: ranked.flatMap((t) =>
      t.key_points.slice(0, 2).map((k) => {
        const i = k.indexOf(":");
        const [a, b] = i > 0 ? [k.slice(0, i), k.slice(i + 1)] : [k, ""];
        return b.trim() ? { topic_id: t.id, front: a.trim(), back: b.trim() } : { topic_id: t.id, front: ar ? `${t.name}: اذكر نقطة مهمة` : `${t.name}: key point?`, back: k };
      }),
    ),
  };
}

export function mockScan(lang: "ar" | "en"): ScanResult {
  const ar = lang === "ar";
  return {
    title: ar ? "الحث الكهرومغناطيسي (عرض تجريبي)" : "Electromagnetic induction (demo)",
    language: lang,
    sections: [
      {
        heading: ar ? "قانون فاراداي" : "Faraday's law",
        paragraphs: [ar ? "تتولد قوة دافعة كهربية مستحثة في الملف عندما يتغير الفيض المغناطيسي الذي يقطعه." : "An emf is induced in a coil whenever the magnetic flux through it changes."],
        bullets: [ar ? "تزداد القوة الدافعة بزيادة عدد اللفات" : "emf increases with the number of turns", ar ? "وتزداد بزيادة معدل تغير الفيض" : "and with the rate of change of flux"],
        formulas: ["emf = -N ΔΦ / Δt"],
        definitions: [{ term: ar ? "الفيض المغناطيسي" : "Magnetic flux", meaning: ar ? "عدد خطوط المجال التي تخترق سطحًا ما عموديًا" : "Field lines passing perpendicularly through a surface" }],
      },
      {
        heading: ar ? "قاعدة لنز" : "Lenz's rule",
        paragraphs: [ar ? "اتجاه التيار المستحث يكون بحيث يقاوم التغير المسبب له." : "The induced current opposes the change that produced it."],
        bullets: [],
        formulas: [],
        definitions: [],
      },
    ],
    unclear: [ar ? "صفحة 2: سطر في آخر الصفحة مش واضح بسبب الظل." : "Page 2: last line unreadable because of a shadow."],
  };
}

export function mockQBank(lang: "ar" | "en", family: string, count: number): QBank {
  const ar = lang === "ar";
  const base: QBank["questions"] = [
    family === "nursing"
      ? { topic_id: "t1", type: "case", difficulty: "medium", stem: ar ? "مريض بعد عملية، ضغطه 85/50 ونبضه 118 وشاحب. إيه أول إجراء تعمله الممرضة؟" : "Post-op patient, BP 85/50, pulse 118, pale. The nurse's FIRST action?", options: ar ? ["تبلّغ الطبيب فورًا وتقيس العلامات الحيوية تاني", "تدّي مسكن", "تخلّي المريض يتمشى", "تسجّل في الملف وبس"] : ["Notify the physician and recheck vitals", "Give analgesia", "Ambulate the patient", "Document only"], correct_option: 0, answer: ar ? "تبلّغ الطبيب فورًا" : "Notify the physician", explanation: ar ? "علامات صدمة نزفية محتملة — الأولوية للتقييم والإبلاغ." : "Possible haemorrhagic shock — assess and escalate." }
      : { topic_id: "t1", type: "mcq", difficulty: "easy", stem: ar ? "وحدة قياس المقاومة الكهربية هي:" : "The unit of electrical resistance is:", options: ar ? ["الأوم", "الفولت", "الأمبير", "الوات"] : ["Ohm", "Volt", "Ampere", "Watt"], correct_option: 0, answer: ar ? "الأوم" : "Ohm", explanation: ar ? "R = V/I ووحدتها فولت/أمبير = أوم." : "R = V/I, volt/ampere = ohm." },
    { topic_id: "t6", type: "problem", difficulty: "medium", stem: ar ? "ملف عدد لفاته 200 تغيّر الفيض خلاله من 0.02 إلى 0.05 ويبر في 0.1 ثانية. احسب القوة الدافعة المستحثة." : "A 200-turn coil's flux changes from 0.02 to 0.05 Wb in 0.1 s. Find the induced emf.", options: [], correct_option: null, answer: "emf = N ΔΦ/Δt = 200 × 0.03 / 0.1 = 60 V", explanation: ar ? "طبّق قانون فاراداي مباشرة." : "Apply Faraday's law." },
    { topic_id: "t2", type: "true_false", difficulty: "easy", stem: ar ? "مجموع التيارات الداخلة لنقطة يساوي مجموع الخارجة منها." : "Currents entering a junction equal currents leaving it.", options: ar ? ["صح", "غلط"] : ["True", "False"], correct_option: 0, answer: ar ? "صح" : "True", explanation: ar ? "قانون كيرشوف الأول." : "Kirchhoff's first law." },
  ];
  return { questions: Array.from({ length: Math.min(count, 12) }, (_, i) => ({ ...base[i % base.length] })) };
}

export function mockBook(lang: "ar" | "en", topicNames: string[]): BookSummary {
  const ar = lang === "ar";
  return {
    title: ar ? "الكتاب (عرض تجريبي)" : "Textbook (demo)",
    chapters: [
      { title: ar ? "الفصل الأول: التيار الكهربي" : "Chapter 1: Electric current", pages: "1-24", summary: ar ? "بيعرّف التيار وشدته وقانون أوم والمقاومة النوعية وطرق توصيل المقاومات." : "Defines current, Ohm's law, resistivity and resistor networks.", key_points: ["V = IR", "ρ = RA/L"], terms: [{ term: ar ? "المقاومة النوعية" : "Resistivity", meaning: ar ? "مقاومة موصل طوله 1م ومساحة مقطعه 1م²" : "Resistance of a 1 m, 1 m² conductor" }], likely_questions: [{ question: ar ? "اشرح العوامل اللي بتتوقف عليها مقاومة موصل." : "Explain the factors affecting a conductor's resistance.", type: "essay", why: ar ? "متكرر في آخر الفصل ومتعلّم عليه «مهم»" : "End-of-chapter, marked important" }], linked_topics: topicNames.slice(0, 1) },
      { title: ar ? "الفصل التالت: الحث الكهرومغناطيسي" : "Chapter 3: Induction", pages: "61-90", summary: ar ? "قانون فاراداي وقاعدة لنز والمحول والمولد." : "Faraday's law, Lenz's rule, transformers and generators.", key_points: ["emf = -N ΔΦ/Δt"], terms: [], likely_questions: [{ question: ar ? "مسألة على المحول الكهربي" : "Transformer problem", type: "problem", why: ar ? "جه في 4 امتحانات قديمة" : "In 4 past exams" }], linked_topics: topicNames.slice(1, 2) },
    ],
    study_order: [ar ? "الفصل التالت أولًا — أعلى احتمال" : "Chapter 3 first — highest probability", ar ? "الفصل الأول" : "Chapter 1"],
    unclear: [],
  };
}

export function mockGrade(lang: "ar" | "en", marks: number): Grade {
  const ar = lang === "ar";
  return {
    criteria: [{ criterion: ar ? "القانون والتعويض" : "Law and substitution", evidence: "V = IR", earned: marks - 1, possible: marks - 1 },
      { criterion: ar ? "وحدة الجهد" : "Voltage unit", evidence: "20", earned: 0, possible: 1 }],
    first_error: ar ? "الناتج 20 ناقص وحدة الجهد." : "The result 20 omits the voltage unit.",
    unit_check: "A × Ω = V",
    follow_up: { question: "3 A × 4 Ω = ?", options: ["12 V", "12 A", "7 V", "7 Ω"], correct: 0, explanation: "V = I × R = 12 V" },
    transcription: ar ? "(عرض تجريبي) V = IR = 2 × 10 = 20" : "(demo) V = IR = 2 × 10 = 20",
    score: Math.max(0, marks - 1),
    max: marks,
    verdict: "good",
    strengths: [ar ? "القانون صح والتعويض صح" : "Correct law and substitution"],
    missing: [ar ? "نسيت تكتب الوحدة (فولت)" : "Missing the unit (volt)"],
    mistakes: [],
    improved_answer: "V = I × R = 2 A × 10 Ω = 20 V",
    exam_tip: ar ? "دايمًا اكتب الوحدة في آخر خطوة — المصحح بيخصم عليها." : "Always write the unit — examiners deduct for it.",
  };
}

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function mockLecture(lang: "ar" | "en", t?: Transcript): LectureNotes {
  const ar = lang === "ar";
  const stressed = (t?.segments ?? []).filter((s) => /مهم|امتحان|هسأل|اكتبوا|important|exam|ask|write/i.test(s.text));
  return {
    title: ar ? "(عرض تجريبي) محاضرة: انقسام الخلية" : "(demo) Lecture: cell division",
    tldr: ar
      ? ["الخلية بتنقسم بطريقتين: Mitosis للنمو وMeiosis للتكاثر.", "الـ Meiosis بيدّي 4 خلايا كل واحدة فيها نص الكروموسومات (n).", "العبور (Crossing over) في Prophase I هو سبب التنوع الوراثي — والدكتور هيسأل فيه."]
      : ["Cells divide by mitosis (growth) or meiosis (reproduction).", "Meiosis gives 4 haploid cells.", "Crossing over in prophase I creates variation — he will ask about it."],
    summary: ar
      ? "الدكتور كمّل الفصل التالت عن انقسام الخلية (Cell Division)، وفرّق بين الانقسام الميتوزي (Mitosis) والميوزي (Meiosis)، وشرح إن الـ Meiosis بيدّي 4 خلايا فيها نص عدد الكروموسومات، وإن العبور (Crossing over) بيحصل في Prophase I. وضرب مثال بـ 46 → 23 كروموسوم، وطلب قراية الفصل الرابع."
      : "The lecturer continued chapter three on cell division, contrasted mitosis and meiosis, explained that meiosis yields four haploid cells, and that crossing over happens in prophase I.",
    sections: [
      { heading: ar ? "الانقسام الميتوزي Mitosis" : "Mitosis", ref: t ? "00:00" : "ص 1", points: ar ? ["بيحصل في الخلايا الجسدية", "الناتج خليتين متطابقتين 2n", "المراحل: Prophase → Metaphase → Anaphase → Telophase"] : ["Somatic cells", "Two identical 2n cells", "PMAT"], simple: ar ? "تخيّل إنك بتصوّر ورقة فوتوكوبي: نسختين زي بعض بالظبط — ده الـ Mitosis." : "Like photocopying a page: two identical copies." },
      { heading: ar ? "الانقسام الميوزي Meiosis" : "Meiosis", ref: t ? "01:35" : "ص 2", points: ar ? ["بيحصل في الخلايا التناسلية", "انقسامين ورا بعض: Meiosis I وMeiosis II", "الناتج 4 خلايا n", "العبور في Prophase I"] : ["Germ cells", "Two divisions", "4 haploid cells", "Crossing over in prophase I"], simple: ar ? "تخيّل إنك بتخلط كوتشينة اتنين وبتوزع نصها بس — كل خلية بتاخد نص ومخلوط بطريقة جديدة." : "Like shuffling two decks and dealing half." },
    ],
    key_points: ar ? ["Meiosis بيحصل في الخلايا التناسلية", "الناتج 4 خلايا كل واحدة n", "Crossing over في Prophase I", "46 كروموسوم → gamete فيها 23"] : ["Meiosis occurs in germ cells", "Produces 4 haploid cells", "Crossing over in prophase I", "46 → 23 chromosomes"],
    emphasis: (stressed.length ? stressed.map((s) => ({ time: mmss(s.start), quote: s.text.slice(0, 90) })) : [{ time: "ص 2", quote: "مهم جدًا ★" }]).map((e) => ({ ...e, point: ar ? "الدكتور قال إنها مهمة/هيسأل فيها" : "Lecturer stressed this for the exam", topic_id: "" })),
    terms: [
      { term: "Mitosis", meaning: ar ? "انقسام غير مباشر بيدّي خليتين زي الأم بالظبط" : "Division giving two identical cells" },
      { term: "Meiosis", meaning: ar ? "انقسام اختزالي بيدّي 4 خلايا n" : "Reduction division giving four haploid cells" },
      { term: "Crossing over", meaning: ar ? "العبور: تبادل أجزاء بين الكروموسومات المتماثلة" : "Exchange between homologous chromosomes" },
    ],
    formulas: [{ name: ar ? "عدد الكروموسومات في الجاميت" : "Gamete chromosome number", formula: "n = 2n ÷ 2", when: ar ? "لما يسألك الخلية الناتجة من Meiosis فيها كام كروموسوم" : "Chromosomes after meiosis" }],
    examples: [ar ? "خلية فيها 46 كروموسوم → الجاميت فيه 23" : "46 chromosomes → gamete has 23"],
    common_mistakes: [ar ? "الخلط بين عدد الخلايا الناتجة (2 في Mitosis و4 في Meiosis)" : "Mixing up 2 vs 4 daughter cells", ar ? "إن العبور بيحصل في Prophase II — غلط، هو في Prophase I" : "Crossing over is prophase I, not II"],
    assignments: [ar ? "قراية الفصل الرابع (Genetics) قبل المحاضرة الجاية" : "Read chapter four (genetics) before next lecture"],
    mind_map: {
      center: ar ? "انقسام الخلية" : "Cell division",
      branches: [
        { label: "Mitosis", children: [{ label: ar ? "فين؟" : "Where", children: [ar ? "خلايا جسدية" : "Somatic cells"] }, { label: ar ? "الناتج" : "Result", children: ["2 × 2n", ar ? "متطابقين" : "Identical"] }] },
        { label: "Meiosis", children: [{ label: ar ? "فين؟" : "Where", children: [ar ? "خلايا تناسلية" : "Germ cells"] }, { label: ar ? "الناتج" : "Result", children: ["4 × n", ar ? "مختلفين وراثيًا" : "Genetically different"] }] },
        { label: "Crossing over", children: [{ label: ar ? "إمتى؟" : "When", children: ["Prophase I"] }, { label: ar ? "أهميته" : "Why", children: [ar ? "تنوع وراثي" : "Variation"] }] },
        { label: ar ? "أمثلة" : "Examples", children: [{ label: ar ? "الإنسان" : "Humans", children: ["46 → 23"] }] },
      ],
    },
    flashcards: [
      { front: ar ? "Meiosis بيدّي كام خلية؟" : "Meiosis gives how many cells?", back: ar ? "4 خلايا n" : "4 haploid cells" },
      { front: ar ? "العبور بيحصل إمتى؟" : "When does crossing over happen?", back: "Prophase I" },
      { front: ar ? "Mitosis بيحصل فين؟" : "Where does mitosis happen?", back: ar ? "الخلايا الجسدية" : "Somatic cells" },
    ],
    quiz: [
      { question: "Crossing over occurs during:", options: ["Prophase I", "Metaphase II", "Anaphase I", "Telophase II"], correct: 0, explanation: ar ? "العبور بيحصل بين الكروموسومات المتماثلة وهي متزاوجة في Prophase I." : "Homologues pair in prophase I." },
      { question: "A human gamete contains:", options: ["46 chromosomes", "23 chromosomes", "92 chromosomes", "12 chromosomes"], correct: 1, explanation: ar ? "الجاميت n = نص الـ 46." : "n = 23." },
      { question: "Mitosis produces:", options: ["4 haploid cells", "2 identical diploid cells", "2 haploid cells", "4 diploid cells"], correct: 1, explanation: ar ? "خليتين 2n زي الأم." : "Two identical 2n cells." },
    ],
    likely_questions: [
      { question: "Compare between mitosis and meiosis.", why: ar ? "الدكتور قال بييجي كل سنة" : "Said it comes every year", model_answer: "Mitosis: somatic cells, 1 division, 2 identical 2n cells. Meiosis: germ cells, 2 divisions, 4 genetically different n cells, crossing over in prophase I." },
      { question: "In which phase does crossing over occur? Explain its importance.", why: ar ? "قال «هسألكم فيها»" : "Said he will ask", model_answer: "Prophase I; exchange between homologous chromatids → genetic variation." },
    ],
    podcast: [
      { speaker: "A", line: "بص يا سيدي، النهارده هنفهم انقسام الخلية في 3 دقايق." },
      { speaker: "B", line: "استنى بس، هو ليه فيه نوعين انقسام أصلًا؟" },
      { speaker: "A", line: "عشان الجسم محتاج حاجتين: يكبر ويصلّح نفسه، ده الـ Mitosis، ويعمل خلايا للتكاثر، ده الـ Meiosis." },
      { speaker: "B", line: "طب والفرق في الناتج؟" },
      { speaker: "A", line: "الـ Mitosis بيطلع خليتين زي الأم بالظبط، إنما الـ Meiosis بيطلع 4 خلايا كل واحدة فيها نص الكروموسومات." },
      { speaker: "B", line: "يعني لو 46 يبقوا 23؟" },
      { speaker: "A", line: "بالظبط! وخلي بالك، الدكتور قال الـ Crossing over في Prophase I هيسأل فيه — ده اللي بيعمل التنوع الوراثي." },
      { speaker: "B", line: "تمام، يعني أحفظ: Mitosis اتنين زي بعض، Meiosis أربعة نص ومخلوطين." },
    ],
    connections: [ar ? "ده أساس الفصل الرابع (الوراثة): العبور هو سبب اختلاف الأبناء عن الآباء." : "Foundation for chapter four (genetics)."],
    unclear: [],
  };
}

export function mockStage(lang: "ar" | "en", topic: string): Stage {
  const ar = lang === "ar";
  const q = (stem: string, options: string[], why: string) => ({ stem, options, answer: options[0], correct_option: 0, why });
  return {
    explain: ar ? `(عرض تجريبي) ${topic}: المقاومة بتقول الموصّل بيعطّل التيار قد إيه. كل ما المقاومة تزيد، التيار يقل لو الجهد ثابت. ده قانون أوم: V = IR.` : `(demo) ${topic}: resistance says how much a conductor holds back current. More resistance, less current at the same voltage: Ohm's law V = IR.`,
    example: ar ? "بطارية 12 فولت ومقاومة 4 أوم: التيار = 12 ÷ 4 = 3 أمبير." : "A 12 V battery across 4 Ω: I = 12 / 4 = 3 A.",
    visual: {
      kind: "analogy", title: ar ? "الكهربا زي المية في ماسورة" : "Electricity is like water in a pipe",
      left: "", right: "", rows: [], steps: [], cards: [],
      everyday: ar ? "ماسورة مية" : "a water pipe",
      pairs: ar
        ? [{ idea: "الجهد V", like: "ضغط المية" }, { idea: "التيار I", like: "كمية المية اللي بتعدّي" }, { idea: "المقاومة R", like: "ضيق الماسورة" }]
        : [{ idea: "Voltage V", like: "water pressure" }, { idea: "Current I", like: "how much water flows" }, { idea: "Resistance R", like: "how narrow the pipe is" }],
    },
    questions: [
      q(ar ? "وحدة قياس المقاومة:" : "Unit of resistance:", ar ? ["الأوم", "الفولت", "الأمبير", "الوات"] : ["Ohm", "Volt", "Ampere", "Watt"], ar ? "R = V/I يعني فولت/أمبير = أوم." : "R = V/I, volt/ampere = ohm."),
      q(ar ? "لو الجهد ثابت والمقاومة زادت، التيار:" : "Same voltage, more resistance, the current:", ar ? ["يقل", "يزيد", "ثابت", "يبقى صفر"] : ["drops", "rises", "stays", "becomes zero"], ar ? "I = V/R: المقام كبر فالناتج صغر." : "I = V/R."),
      q(ar ? "12 فولت على 4 أوم، التيار:" : "12 V across 4 Ω gives:", ["3 A", "48 A", "8 A", "0.33 A"], ar ? "12 ÷ 4 = 3. الغلطة المشهورة إنك تضرب." : "12 / 4 = 3."),
    ],
  };
}
