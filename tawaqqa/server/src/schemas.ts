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

export const Extraction = z.object({
  course_title: z.string(),
  detected_language: Lang,
  topics: z.array(
    z.object({
      id: z.string().describe("short stable id like t1, t2"),
      name: z.string(),
      chapter: z.string().describe("chapter/unit/lecture the topic belongs to, or empty"),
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
        }),
      ),
    }),
  ),
  examiner_style: z.object({
    summary: z.string().describe("2-3 sentences on how this examiner writes exams"),
    type_mix: z.array(z.object({ type: QuestionType, share: z.number() })),
    typical_question_count: z.number().nullable(),
    typical_duration_minutes: z.number().nullable(),
    repeats_questions: z.boolean().describe("whether near-identical questions recur across years"),
  }),
});
export type Extraction = z.infer<typeof Extraction>;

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
        correct_option: z.number().nullable().describe("0-based index for mcq/true_false, else null"),
        model_answer: z.string(),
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

export interface AnalysisResult {
  id: string;
  created_at: string;
  meta: Omit<AnalyzeMeta, "files"> & { file_count: number };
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
