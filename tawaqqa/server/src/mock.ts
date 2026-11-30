// Demo data used when no API key is configured (MOCK_AI=1), so the app can be
// tried end-to-end. Clearly labelled as a demo in the result title.
import type { AnalyzeMeta, Extraction, Generation, RankedTopic, ScanResult } from "./schemas.js";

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
      })),
    })),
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
