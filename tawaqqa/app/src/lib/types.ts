// Mirrors server/src/schemas.ts response types.
export type Lang = "ar" | "en";
/** Output language: mixed = English exam terms + Arabic explanations (Egyptian university style). */
export type Mode = "ar" | "en" | "mixed";
export type OutMode = Mode | "auto";
export type Tier = "very_likely" | "likely" | "possible" | "unlikely";
export type QuestionType = "mcq" | "true_false" | "short_answer" | "essay" | "problem" | "definition" | "compare" | "diagram" | "case_study";

export interface RankedTopic {
  id: string;
  name: string;
  chapter: string;
  probability: number;
  tier: Tier;
  score: number;
  signals: { frequency: number; marks_share: number; recency: number; emphasis: number; coverage: number; gap_bonus: number };
  times_asked: number;
  exams_seen: number;
  last_asked: string | null;
  emphasis_evidence: string[];
  key_points: string[];
  why: string;
  likely_question_forms: string[];
}

export interface MockQuestion {
  n: number;
  topic_id: string;
  type: QuestionType;
  prompt: string;
  options: string[];
  correct_option: number | null;
  model_answer: string;
  marks: number;
}

export interface ExamPaperEvidence {
  label: string;
  /** answer_source "ai" = suggested by the AI; answer_sure false = it wasn't sure → shown as «غير مؤكد». */
  questions: { summary: string; topic_ids: string[]; type: QuestionType; marks: number | null; text?: string; answer?: string; answer_source?: "paper" | "ai"; answer_sure?: boolean }[];
  withoutPaper: { id: string; rank: number }[];
}

export interface AnalysisResult {
  examPapers?: ExamPaperEvidence[];
  /** «🔎 بحث الدفعة»: past exams of the same subject from the batch bank that were added as evidence. */
  bankUsed?: { year: string; professor: string | null; official: boolean; sameProfessor: boolean; sameFaculty: boolean }[];
  /** What the AI recognised each uploaded file to be. */
  /** Some photos/scans couldn't be read this time: the analysis is from the rest of the files. */
  readNote?: string;
  detectedFiles?: { name: string; kind: "past_exam" | "lecture" | "notes" | "book" | "solutions" | "other"; title: string }[];
  id: string;
  created_at: string;
  meta: { level: "thanaweya" | "university"; track: string; subject: string; teacher: string; examDate: string; lang: Lang; hints: string; file_count: number; mode?: Mode; out?: OutMode; detected_language?: Mode; university_id?: string; faculty_id?: string };
  course_title: string;
  confidence: "low" | "medium" | "high";
  confidence_reason: string;
  examiner_style: { summary: string; type_mix: { type: QuestionType; share: number }[]; typical_question_count: number | null; typical_duration_minutes: number | null; repeats_questions: boolean };
  topics: RankedTopic[];
  mock_exam: { title: string; duration_minutes: number; instructions: string; questions: MockQuestion[] };
  last_night_summary: string[];
  flashcards?: { topic_id: string; front: string; back: string }[];
  disclaimer: string;
}

export interface Usage {
  used: number;
  limit: number;
  remaining: number;
}
export interface QuotaStatus {
  paid: boolean;
  paid_until?: string | null;
  used: number;
  limit: number;
  remaining: number | null;
  analysis?: Usage;
  tutor?: Usage;
  scan?: Usage;
}

/** What we keep on the device per analysis (results + the student's own progress). */
export interface SavedAnalysis {
  result: AnalysisResult;
  mastery: Record<string, 0 | 1 | 2>; // 0 = weak, 1 = ok, 2 = strong
  /** plan task id → completion date (YYYY-MM-DD). Legacy `true` values count as done with no date. */
  done: Record<string, string | boolean>;
  examDate: string; // editable after analysis
  /** Flashcard spaced-repetition state: card index → Leitner box (1–5) and next due date. */
  srs?: Record<string, { box: number; due: string; seen?: number }>;
  /** Question-bank sets, book guides and grading history. */
  extras?: Extras;
}

export interface QItem {
  topic_id: string;
  type: "mcq" | "true_false" | "case" | "problem" | "short_answer";
  difficulty: "easy" | "medium" | "hard";
  stem: string;
  options: string[];
  correct_option: number | null;
  answer: string;
  explanation: string;
}
export interface QSet {
  work?: Record<number, string>;
  id: string;
  created_at: string;
  questions: QItem[];
  answers: Record<number, number | "shown">;
}
export interface BookGuide {
  relocated?: { title: string; from: string; to: string }[];
  sourceHash?: string;
  parentId?: string;
  changes?: { changed: number[]; moved: { from: number; to: number }[]; removed: number[] };
  title: string;
  chapters: { title: string; pages: string; summary: string; key_points: string[]; terms: { term: string; meaning: string }[]; likely_questions: { question: string; type: string; why: string }[]; linked_topics: string[] }[];
  study_order: string[];
  unclear: string[];
  /** Whole-book mode only. */
  overview?: string;
  highest_yield?: string[];
  pages?: number;
}
export interface GradeResult {
  criteria?: { criterion: string; evidence: string; earned: number; possible: number }[];
  first_error?: string | null;
  unit_check?: string | null;
  follow_up?: { question: string; options: string[]; correct: number; explanation: string } | null;
  transcription: string;
  score: number;
  max: number;
  verdict: "excellent" | "good" | "partial" | "weak";
  strengths: string[];
  missing: string[];
  mistakes: string[];
  improved_answer: string;
  exam_tip: string;
}
export interface MindMap {
  center: string;
  branches: { label: string; children: { label: string; children: string[] }[] }[];
}
export interface LectureNotes {
  title: string;
  tldr?: string[];
  summary: string;
  sections?: { heading: string; ref: string; points: string[]; simple: string }[];
  formulas?: { name: string; formula: string; when: string }[];
  common_mistakes?: string[];
  mind_map?: MindMap;
  flashcards?: { front: string; back: string }[];
  quiz?: { question: string; options: string[]; correct: number; explanation: string }[];
  podcast?: { speaker: "A" | "B"; line: string }[];
  connections?: string[];
  key_points: string[];
  /** topic_id: the map topic the moment belongs to ("" / absent = matched on the device). */
  emphasis: { time: string; quote: string; point: string; topic_id?: string }[];
  terms: { term: string; meaning: string }[];
  examples: string[];
  assignments: string[];
  likely_questions: { question: string; why: string; model_answer?: string }[];
  unclear: string[];
}
export interface LectureResult {
  /** "audio" when Gemini listened to the recording directly (no transcript returned). */
  source?: "audio" | "doc";
  /** Absent when the lecture came from a PDF/photos instead of a recording. */
  transcript?: { text: string; language: string; duration: number; segments: { start: number; end: number; text: string }[] };
  notes: LectureNotes;
}
export interface LectureExcerpt {
  lectureId: string;
  title: string;
  at: number;
  text: string;
  speaker: "unknown" | "lecturer" | "student";
}
export interface DoctorSaid {
  key: string;
  topicId: string | null;
  point: string;
  quotes: { quote: string; time: string; lectureId: string; title: string }[];
  /** How many times (across lectures) the doctor stressed it. */
  count: number;
  last: string;
}
export interface Extras {
  meetingQuestions?: { id: string; when: string; question: string; source: LectureExcerpt }[];
  lectureComparisons?: { id: string; topic: string; first: LectureExcerpt; second: LectureExcerpt; conclusion: string }[];
  recalledQuestions?: { id: string; question: string; topicId: string | null }[];
  lectures?: (LectureResult & { id: string; created_at: string })[];
  /** «⭐ الدكتور قال مهم»: every emphasis moment from the lectures, merged per point — feeds map, plan and Telegram. */
  doctorSaid?: DoctorSaid[];
  qbank?: QSet[];
  books?: (BookGuide & { id: string; created_at: string })[];
  grades?: { id: string; created_at: string; question: string; result: GradeResult }[];
  /** «🎯 مراحل المهم»: per important topic, its stage (lesson, picture, 5 questions) and the best score. */
  stages?: Record<string, StageSaved>;
  /** «دفتر الأخطاء»: every MCQ the student got wrong, brought back on a spaced schedule until mastered. */
  mistakes?: Mistake[];
  /** The student's goal, set (mandatory) in «ابدأ بموادك»: the score they're aiming for. */
  goal?: StudyTarget;
  /** Who makes the study plan: «🤖 توقّع» (auto, default) or «✍️ أنا» (the student's own plan below). */
  planMode?: "auto" | "mine";
  /** The student's own plan (planMode "mine"): days with the tasks they added. */
  myPlan?: { date: string; tasks: { id: string; kind: "learn" | "review" | "mock" | "summary"; topicId: string | null; minutes: number; title?: string }[] }[];
}
export interface StudyTarget {
  /** Target score in percent (50–100). */
  target: number;
  /** ISO date it was set. */
  set: string;
}
export interface Mistake {
  id: string;
  source: "mock" | "qbank";
  topicId: string;
  stem: string;
  options: string[];
  correct: number;
  chosen: number;
  explanation: string;
  added: string; // ISO date
  box: number; // 0 new … 4 mastered
  due: string; // ISO date
  wrongCount: number;
}

/** «🎯 مراحل المهم»: one important topic as a stage. */
export interface StageVisual {
  kind: "compare" | "steps" | "analogy" | "poster";
  title: string;
  left: string; right: string; rows: { aspect: string; left: string; right: string }[];
  steps: string[];
  everyday: string; pairs: { idea: string; like: string }[];
  cards: { name: string; note: string; example: string }[];
}
export interface StageQ { stem: string; options: string[]; answer: string; correct_option: number; why: string }
export interface Stage { explain: string; example: string; visual: StageVisual; questions: StageQ[] }
export interface StageSaved { stage: Stage; best: number | null; last: number | null; at: string }
