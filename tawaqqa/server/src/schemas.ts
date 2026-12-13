import { z } from "zod";

/* ---------- Request (what the app sends) ---------- */

export const Level = z.enum(["thanaweya", "university"]);
export const Lang = z.enum(["ar", "en"]);

export const AnalyzeMeta = z.object({
  level: Level,
  /** Thanaweya track (e.g. "علمي علوم") or university faculty (e.g. "Engineering"). */
  track: z.string().max(120),
  subject: z.string().min(1).max(160),
  teacher: z.string().max(120).optional().default(""),
  examDate: z.string().max(40).optional().default(""),
  lang: Lang,
  /** Output language mode: auto follows the material; mixed = English terms + Arabic explanations. */
  out: z.enum(["auto", "ar", "en", "mixed"]).optional(),
  /** Catalog ids for the cascading picker (university → faculty → subject). */
  university_id: z.string().max(60).optional().default(""),
  faculty_id: z.string().max(60).optional().default(""),
  /** One entry per uploaded file, same order as the files. */
  files: z
    .array(
      z.object({
        kind: z.enum(["lecture", "past_exam", "notes"]),
        /** Year/term label for past exams, e.g. "2024" or "Midterm 2023". */
        label: z.string().max(60).optional().default(""),
      }),
    )
    .max(40),
  /** Free-text the student typed: things the teacher said were important, etc. */
  hints: z.string().max(4000).optional().default(""),
  /** Chosen by the client so it can find the saved result if the phone drops the long request. */
  request_id: z.string().uuid().optional(),
  /** «📚 شارك امتحاناتك مع دفعتك»: the uploaded past exams also go to the batch bank (pending admin review). */
  share_exams: z.boolean().optional().default(false),
});
export type AnalyzeMeta = z.infer<typeof AnalyzeMeta>;

/* ---------- Step 1: extraction (Claude → JSON) ---------- */

export const QuestionType = z.enum([
  "mcq",
  "true_false",
  "short_answer",
  "essay",
  "problem",
  "definition",
  "compare",
  "diagram",
  "case_study",
]);
export const Bloom = z.enum(["remember", "understand", "apply", "analyze", "evaluate", "create"]);

export const FileDetected = z.enum(["past_exam", "lecture", "notes", "book", "solutions", "other"]);

export const Extraction = z.object({
  course_title: z.string(),
  detected_language: z.enum(["ar", "en", "mixed"]).describe("main language of the material; mixed = English terms inside Arabic text or vice versa"),
  topics: z.array(
    z.object({
      id: z.string().describe("short stable id like t1, t2"),
      name: z.string(),
      chapter: z.string().describe("where the student finds it: lecture/chapter number + title as labelled in the material, e.g. «محاضرة 3: الدوائر» / «Lecture 5 — Enzymes»; empty only if nothing is labelled"),
      coverage: z
        .number()
        .describe("share of the lecture material spent on this topic, 0..1; all topics sum to ~1"),
      emphasis: z
        .number()
        .describe(
          "0..1 how strongly the teacher emphasised it (repetition, 'important', bold, summary slides, student hints)",
        ),
      emphasis_evidence: z.array(z.string()).describe("short quotes or observations, max 3"),
      key_points: z.array(z.string()).describe("3-6 concise facts/formulas a student must know"),
    }),
  ),
  past_exams: z.array(
    z.object({
      label: z.string().describe("year or term, as given or inferred"),
      order: z.number().describe("chronological index, 0 = oldest"),
      questions: z.array(
        z.object({
          summary: z.string().describe("the question, shortened to one line"),
          topic_ids: z.array(z.string()),
          type: QuestionType,
          bloom: Bloom,
          marks: z.number().nullable(),
          text: z.string().optional().describe("the full question as printed (with its options for mcq), cleaned up"),
          answer: z.string().optional().describe("an expert model answer: the correct option and why, or the worked solution step by step"),
        }),
      ),
    }),
  ),
  files: z.array(z.object({
    index: z.number().describe("1-based position in the uploaded files list"),
    kind: FileDetected,
    title: z.string().describe("what this file is, in a few words, e.g. «امتحان دور أول 2023» or «محاضرة 3: الدوائر الكهربية»"),
  })).optional().describe("what each uploaded file REALLY is, judged from its content"),
  examiner_style: z.object({
    summary: z.string().describe("2-3 sentences on how this examiner writes exams"),
    type_mix: z.array(z.object({ type: QuestionType, share: z.number() })),
    typical_question_count: z.number().nullable(),
    typical_duration_minutes: z.number().nullable(),
    repeats_questions: z.boolean().describe("whether near-identical questions recur across years"),
  }),
});
export type Extraction = z.infer<typeof Extraction>;

/**
 * What the AI must return when reading: file detection and each question's text — but NOT the
 * solutions. Solving every question in the same call made it huge and slow (over the 280 s budget);
 * solutions are written afterwards by a separate call that runs in parallel with generation.
 */
const PastQ = Extraction.shape.past_exams.element.shape.questions.element;
export const ExtractionOut = Extraction.extend({
  past_exams: z.array(Extraction.shape.past_exams.element.extend({
    questions: z.array(PastQ.omit({ answer: true }).extend({ text: z.string().describe(PastQ.shape.text.description ?? "") })),
  })),
  files: z.array(Extraction.shape.files.unwrap().element),
});

/** Expert solutions for one past paper (written after extraction, in parallel with generation). */
export const PaperSolutions = z.object({
  answers: z.array(z.object({
    n: z.number().describe("the question number given"),
    answer: z.string().describe("the suggested model answer"),
    confidence: z.enum(["high", "low"]).describe("high only if you are sure (clear question, standard answer, consistent with the course notes); low if the question is unclear, cut off, depends on a figure you can't see, or experts could disagree"),
  })),
});

/** «🔍 المراجِع»: an independent second expert checks every suggested answer. */
export const AnswerChecks = z.object({
  checks: z.array(z.object({
    n: z.number().describe("the question number given"),
    verdict: z.enum(["correct", "wrong", "unsure"]).describe("correct = you worked it out yourself and reached the same result; wrong = the answer is incorrect or misses what the examiner expects; unsure = the question is unclear or experts could disagree"),
    fix: z.string().describe("only when wrong: the corrected model answer; otherwise empty"),
  })),
});

/** Generation split in two parallel calls: study notes, and the mock exam. */
export const GenerationNotes = z.object({
  topic_notes: z.array(z.object({ topic_id: z.string(), why: z.string(), likely_question_forms: z.array(z.string()) })),
  last_night_summary: z.array(z.string()).describe("8-12 bullets to revise the night before"),
  flashcards: z.array(z.object({ topic_id: z.string(), front: z.string(), back: z.string() })).describe("15-30 active-recall cards weighted toward likely topics"),
});

/* ---------- Step 3: generation (Claude → JSON) ---------- */

export const Generation = z.object({
  topic_notes: z.array(
    z.object({
      topic_id: z.string(),
      why: z.string().describe("one sentence: why this topic is likely/unlikely, citing the evidence"),
      likely_question_forms: z.array(z.string()).describe("2-3 ways the examiner tends to ask it"),
    }),
  ),
  mock_exam: z.object({
    title: z.string(),
    duration_minutes: z.number(),
    instructions: z.string(),
    questions: z.array(
      z.object({
        n: z.number(),
        topic_id: z.string(),
        type: QuestionType,
        prompt: z.string(),
        options: z.array(z.string()).describe("4 options for mcq, 2 for true_false, empty otherwise"),
        // Solve first, then pick: the key follows the worked answer instead of contradicting it.
        model_answer: z.string(),
        correct_option: z.number().nullable().describe("0-based index for mcq/true_false (must match model_answer), else null"),
        marks: z.number(),
      }),
    ),
  }),
  last_night_summary: z.array(z.string()).describe("8-12 bullets to revise the night before"),
  flashcards: z
    .array(z.object({ topic_id: z.string(), front: z.string(), back: z.string() }))
    .describe("15-30 active-recall cards weighted toward likely topics: front = a short question/cue, back = the concise answer"),
});
export type Generation = z.infer<typeof Generation>;

/* ---------- Response (what the app receives) ---------- */

export type Tier = "very_likely" | "likely" | "possible" | "unlikely";

export interface RankedTopic {
  id: string;
  name: string;
  chapter: string;
  probability: number; // 0.05..0.95, never certainty
  tier: Tier;
  score: number;
  signals: {
    frequency: number;
    marks_share: number;
    recency: number;
    emphasis: number;
    coverage: number;
    gap_bonus: number;
  };
  times_asked: number;
  exams_seen: number;
  last_asked: string | null;
  emphasis_evidence: string[];
  key_points: string[];
  why: string;
  likely_question_forms: string[];
}

export interface ExamPaperEvidence {
  label: string;
  /** answer_sure: false = AI-suggested answer the solver itself wasn't sure about (shown as «غير مؤكد»). */
  questions: { summary: string; topic_ids: string[]; type: z.infer<typeof QuestionType>; marks: number | null; text?: string; answer?: string; answer_source?: "paper" | "ai"; answer_sure?: boolean }[];
  withoutPaper: { id: string; rank: number }[];
}

export interface AnalysisResult {
  /** Some photos/scans couldn't be read (Gemini out, free vision failed): the analysis is from the rest. */
  readNote?: string;
  examPapers?: ExamPaperEvidence[];
  /** «🔎 بحث الدفعة»: approved past exams of the same subject from the batch bank that were added as evidence. */
  bankUsed?: { year: string; professor: string | null; official: boolean; sameProfessor: boolean; sameFaculty: boolean }[];
  /** What the AI recognised each uploaded file to be. */
  detectedFiles?: { name: string; kind: z.infer<typeof FileDetected>; title: string }[];
  id: string;
  created_at: string;
  meta: Omit<AnalyzeMeta, "files"> & { file_count: number; /** resolved output mode every follow-up tool reuses */ mode?: "ar" | "en" | "mixed"; detected_language?: "ar" | "en" | "mixed" };
  course_title: string;
  confidence: "low" | "medium" | "high";
  confidence_reason: string;
  examiner_style: Extraction["examiner_style"];
  topics: RankedTopic[];
  mock_exam: Generation["mock_exam"];
  last_night_summary: string[];
  flashcards: Generation["flashcards"];
  disclaimer: string;
}

/** JSON schema for structured outputs (zod 4 emits additionalProperties:false + required). */
export function toOutputSchema(schema: z.ZodType): Record<string, unknown> {
  const json = z.toJSONSchema(schema) as Record<string, unknown>;
  delete json.$schema;
  return json;
}

/* ---------- «صوّرها وخلاص»: photographed sheets → clean notes ---------- */
export const ScanResult = z.object({
  title: z.string(),
  language: Lang,
  sections: z.array(
    z.object({
      heading: z.string(),
      paragraphs: z.array(z.string()),
      bullets: z.array(z.string()),
      formulas: z.array(z.string()).describe("equations/formulas written in plain text or simple LaTeX-like notation"),
      definitions: z.array(z.object({ term: z.string(), meaning: z.string() })),
    }),
  ),
  unclear: z.array(z.string()).describe("short notes about parts that were unreadable or ambiguous, with page number"),
});
export type ScanResult = z.infer<typeof ScanResult>;

/* ---------- question bank (every faculty, faculty-aware style) ---------- */
export const QBank = z.object({
  questions: z.array(
    z.object({
      topic_id: z.string(),
      type: z.enum(["mcq", "true_false", "case", "problem", "short_answer"]),
      difficulty: z.enum(["easy", "medium", "hard"]),
      stem: z.string(),
      options: z.array(z.string()).describe("4 options for mcq/case MCQ, 2 for true_false, empty for problem/short_answer"),
      answer: z.string().describe("the correct answer / worked solution — written BEFORE choosing correct_option"),
      explanation: z.string().describe("why it's correct and why the distractors are wrong, 1-3 sentences"),
      correct_option: z.number().nullable().describe("0-based index of the option that matches `answer`; null for problem/short_answer"),
    }),
  ),
});
export type QBank = z.infer<typeof QBank>;

/* ---------- textbook / long PDF summary ---------- */
export const BookSummary = z.object({
  title: z.string(),
  chapters: z.array(
    z.object({
      title: z.string(),
      pages: z.string().describe("page range if visible, else empty"),
      summary: z.string().describe("complete study notes for this chapter in teaching order: every definition, rule, step and example on these pages (as long as needed)"),
      key_points: z.array(z.string()),
      terms: z.array(z.object({ term: z.string(), meaning: z.string() })),
      likely_questions: z.array(z.object({ question: z.string(), type: z.enum(["essay", "short", "mcq", "problem"]), why: z.string() })),
      linked_topics: z.array(z.string()).describe("names of topics from the student's prediction map this chapter covers, if a map was given"),
    }),
  ),
  study_order: z.array(z.string()).describe("recommended order to study the chapters with a one-line reason each"),
  unclear: z.array(z.string()),
});
export type BookSummary = z.infer<typeof BookSummary>;

/** Text-only merge of all parts of a whole book into one map. */
export const BookMerge = z.object({
  title: z.string(),
  overview: z.string().describe("3-5 sentences: what the whole book covers and how its parts connect"),
  study_order: z.array(z.string()).describe("whole-book study order (chapter titles) with a one-line reason each, most important first"),
  highest_yield: z.array(z.string()).describe("the 5-8 chapters/sections most likely to be examined, with why"),
});
export type BookMerge = z.infer<typeof BookMerge>;

/* ---------- handwritten answer grading ---------- */
export const Grade = z.object({
  criteria: z.array(z.object({ criterion: z.string(), evidence: z.string(), earned: z.number(), possible: z.number() })),
  first_error: z.string().nullable(),
  unit_check: z.string().nullable(),
  follow_up: z.object({ question: z.string(), options: z.array(z.string()), correct: z.number(), explanation: z.string() }).nullable(),
  transcription: z.string().describe("what the student wrote, transcribed faithfully"),
  score: z.number(),
  max: z.number(),
  verdict: z.enum(["excellent", "good", "partial", "weak"]),
  strengths: z.array(z.string()),
  missing: z.array(z.string()).describe("points the examiner expects that are missing"),
  mistakes: z.array(z.string()),
  improved_answer: z.string().describe("how a full-mark answer should be written, in exam style"),
  exam_tip: z.string(),
});
export type Grade = z.infer<typeof Grade>;

/* ---------- «استوديو المحاضرة»: PDF / photos / recording → everything a student needs ---------- */
const Leaf = z.object({ label: z.string(), children: z.array(z.string()).describe("2-5 short leaf ideas") });
export const LectureNotes = z.object({
  title: z.string(),
  tldr: z.array(z.string()).describe("the lecture in exactly 3 short lines"),
  summary: z.string().describe("6-10 sentence summary of the lecture"),
  sections: z
    .array(
      z.object({
        heading: z.string(),
        ref: z.string().describe("page number(s) for documents or mm:ss for recordings, empty if unknown"),
        points: z.array(z.string()).describe("structured study notes for this part, complete enough to study from"),
        simple: z.string().describe("one-paragraph explanation in simple Egyptian Arabic with an everyday analogy («تخيّل إن…»)"),
      }),
    )
    .describe("the lecture re-organised into clean study sections, in teaching order"),
  key_points: z.array(z.string()),
  emphasis: z
    .array(z.object({ time: z.string().describe("mm:ss for recordings or 'ص 12' for documents"), quote: z.string().describe("what the lecturer said / wrote, short"), point: z.string(), topic_id: z.string().describe("id of the matching topic from <course_topics>, or empty string if none matches / no list given") }))
    .describe("what the lecturer stressed: 'مهم', 'هييجي في الامتحان', repeated, 'اكتبوا دي', boxed/starred/bold, 'I will ask about this'"),
  terms: z.array(z.object({ term: z.string(), meaning: z.string() })).describe("term exactly as in the course + meaning; for English terms add the Arabic word in the meaning"),
  formulas: z.array(z.object({ name: z.string(), formula: z.string(), when: z.string().describe("when/how to use it") })),
  examples: z.array(z.string()).describe("worked examples / numbers the lecturer gave"),
  common_mistakes: z.array(z.string()).describe("mistakes students typically make on this content and how to avoid them"),
  assignments: z.array(z.string()).describe("homework, reading, next-lecture announcements, exam dates mentioned"),
  mind_map: z.object({ center: z.string(), branches: z.array(z.object({ label: z.string(), children: z.array(Leaf) })).describe("4-7 main branches") }),
  flashcards: z.array(z.object({ front: z.string(), back: z.string() })).describe("10-20 cards"),
  quiz: z
    .array(z.object({ question: z.string(), options: z.array(z.string()).describe("exactly 4"), correct: z.number().describe("index 0-3"), explanation: z.string() }))
    .describe("6-10 exam-style multiple-choice questions"),
  likely_questions: z.array(z.object({ question: z.string(), why: z.string(), model_answer: z.string() })),
  podcast: z
    .array(z.object({ speaker: z.enum(["A", "B"]), line: z.string() }))
    .describe("a lively 3-5 minute study podcast in Egyptian Arabic between two students (A explains, B asks the questions a confused student would ask), covering the most important ideas and the lecturer's emphasis; English terms stay English"),
  connections: z.array(z.string()).describe("how this lecture connects to earlier/later topics or other lectures if obvious"),
  unclear: z.array(z.string()).describe("parts that were unreadable/inaudible, with page or time"),
});
export type LectureNotes = z.infer<typeof LectureNotes>;

/* ---------- MCQ answer-key check: blind re-answer (docs/experts/19) ---------- */
export const BlindAnswers = z.object({
  answers: z.array(z.object({ n: z.number(), choice: z.number().nullable().describe("0-based index, or null if no option is clearly correct or more than one is") })),
});
export type BlindAnswers = z.infer<typeof BlindAnswers>;

/* ---------- «فرّغ دماغك» free recall check ---------- */
export const RecallCheck = z.object({
  score: z.number().describe("0-100: how much of the topic's key content the student recalled correctly"),
  remembered: z.array(z.string()).describe("key points the student recalled correctly (short)"),
  missed: z.array(z.string()).describe("important key points from the material the student did NOT mention, most exam-relevant first"),
  wrong: z.array(z.object({ said: z.string(), correct: z.string() })).describe("things the student stated incorrectly, with the correct version from the material"),
  tip: z.string().describe("one concrete next step in the student's language"),
});
export type RecallCheck = z.infer<typeof RecallCheck>;

/* ---------- zero-upload practice set (general knowledge, keys cross-checked) ---------- */
export const PracticeSet = z.object({
  questions: z.array(z.object({
    stem: z.string(),
    concept: z.string().describe("short canonical concept or skill label tested by this question; use a concise reusable label, not a sentence"),
    options: z.array(z.string()).describe("exactly 4 options"),
    explanation: z.string().describe("why the right option is right (written BEFORE choosing the key)"),
    correct_option: z.number().int().describe("0-based index of the correct option"),
  })),
  coverage_note: z.string().describe("one line: what this quiz covers and that it is general practice, not the official exam"),
});
export type PracticeSet = z.infer<typeof PracticeSet>;

/** Telegram: a photographed / PDF exam (or one question) solved like an expert examiner. */
export const SolvedUpload = z.object({
  subject: z.string().describe("the subject this paper looks like, in a few words"),
  questions: z.array(z.object({
    label: z.string().describe("the question number as printed, e.g. «1», «2-ب», «Q3»"),
    question: z.string().describe("the question, shortened to at most two lines"),
    answer: z.string().describe("the expert model answer"),
  })),
  tip: z.string().describe("one short exam tip about this paper, or empty"),
});
export type SolvedUploadT = z.infer<typeof SolvedUpload>;

/* ---------- «مراحل المهم»: one important topic → a one-minute lesson, one picture, 5 checked questions ---------- */
export const Stage = z.object({
  explain: z.string().describe("the topic explained in about one minute (70-110 words), simple, from THE STUDENT'S material only"),
  example: z.string().describe("one concrete example from the material (or a worked mini-example built only from its facts), 1-3 sentences"),
  visual: z.object({
    kind: z.enum(["compare", "steps", "analogy", "poster"]).describe("compare = two things side by side; steps = an ordered process or solution method; analogy = an abstract idea through an everyday thing; poster = types/parts/categories with examples"),
    title: z.string().describe("short heading for the picture"),
    left: z.string().describe("compare only: name of the first thing; empty otherwise"),
    right: z.string().describe("compare only: name of the second thing; empty otherwise"),
    rows: z.array(z.object({ aspect: z.string(), left: z.string(), right: z.string() })).describe("compare only: 3-5 rows (aspect, first, second); empty otherwise"),
    steps: z.array(z.string()).describe("steps only: 3-6 short ordered steps; empty otherwise"),
    everyday: z.string().describe("analogy only: the everyday thing, e.g. «بيتزا» or «ماسورة مية»; empty otherwise"),
    pairs: z.array(z.object({ idea: z.string(), like: z.string() })).describe("analogy only: 2-4 pairs mapping a part of the idea to a part of the everyday thing; empty otherwise"),
    cards: z.array(z.object({ name: z.string(), note: z.string(), example: z.string() })).describe("poster only: 3-6 cards; empty otherwise"),
  }),
  questions: z.array(z.object({
    stem: z.string(),
    options: z.array(z.string()).describe("exactly 4 options"),
    answer: z.string().describe("the correct option's text, written BEFORE choosing correct_option"),
    correct_option: z.number().describe("0-based index of the option that matches `answer`"),
    why: z.string().describe("why it's right (and the common mistake), 1-2 sentences"),
  })).describe("exactly 5 MCQs on this topic only, easy → hard, answerable from the material"),
});
export type Stage = z.infer<typeof Stage>;
