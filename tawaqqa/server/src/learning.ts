import { randomUUID } from "node:crypto";
import * as cloud from "./cloud.js";

type SourceMeta = { id: string; label: string; year: string; kind: string; official: boolean };
type Question = { stem: string; concept?: string; options: string[]; explanation: string; correct_option: number; source?: SourceMeta };
type Meta = { system: "thanaweya" | "azhar" | "bac" | "university"; track: string; subject: string; lesson: string; curriculumKey?: string; subjectKey?: string; source?: SourceMeta };
type Result = { score: number; total: number; results: { chosen: number; correct_option: number; correct: boolean; explanation: string; concept?: string; source?: SourceMeta }[] };
type Attempt = {
  id: string; user_id: string; system: Meta["system"]; track: string; subject: string; lesson: string;
  curriculum_key?: string | null; subject_key?: string | null; lesson_key?: string | null;
  questions: Question[]; answers: (number | null)[]; score: number | null; results: Result["results"] | null; submitted_at: string | null;
};
const memory = new Map<string, Attempt>();

/** Stable comparison key; display labels remain untouched for the student. */
export function normalizeLearningKey(value: string): string {
  return value.normalize("NFKC").toLocaleLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآ]/g, "ا").replace(/ى/g, "ي")
    .replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 180);
}
function curriculumIdentity(meta: Pick<Meta, "system" | "track" | "curriculumKey">): string {
  return meta.curriculumKey?.trim() || [meta.system, normalizeLearningKey(meta.track)].join(":");
}

export function publicQuestions(questions: Question[]) {
  return questions.map(({ stem, options }) => ({ stem, options }));
}
function grade(attempt: Attempt): Result {
  const results = attempt.questions.map((q, i) => ({
    chosen: attempt.answers[i] as number, correct_option: q.correct_option,
    correct: attempt.answers[i] === q.correct_option, explanation: q.explanation, concept: q.concept, source: q.source,
  }));
  return { score: results.filter((r) => r.correct).length, total: results.length, results };
}

function attachQuestionEvidence(result: Result, questions: Question[]): Result {
  return {
    ...result,
    results: result.results.map((answer, index) => ({
      ...answer,
      concept: answer.concept ?? questions[index]?.concept,
      source: answer.source ?? questions[index]?.source,
    })),
  };
}

async function enrichCloudResult(uid: string, attemptId: string, result: Result): Promise<Result> {
  const { data, error } = await cloud.admin!.from("learning_attempts")
    .select("questions").eq("id", attemptId).eq("user_id", uid).maybeSingle();
  if (error || !data) throw new Error("learning_attempts evidence lookup failed");
  const enriched = attachQuestionEvidence(result, (data as { questions: Question[] }).questions);
  const { error: updateError } = await cloud.admin!.from("learning_attempts")
    .update({ results: enriched.results }).eq("id", attemptId).eq("user_id", uid);
  if (updateError) throw new Error("learning_attempts result evidence update failed");
  return enriched;
}
export async function createAttempt(uid: string, meta: Meta, questions: Question[]): Promise<string> {
  const id = randomUUID();
  const { source, ...courseMeta } = meta;
  const storedQuestions = source ? questions.map((question) => ({ ...question, source })) : questions;
  const row: Attempt = { id, user_id: uid, ...courseMeta, curriculum_key: curriculumIdentity(meta), subject_key: meta.subjectKey?.trim() || normalizeLearningKey(meta.subject), lesson_key: normalizeLearningKey(meta.lesson), questions: storedQuestions, answers: Array(questions.length).fill(null), score: null, results: null, submitted_at: null };
  if (!cloud.cloudMode) { memory.set(id, row); return id; }
  const { error } = await cloud.admin!.from("learning_attempts").insert({
    id, user_id: uid, system: meta.system, track: meta.track, subject: meta.subject, lesson: meta.lesson, curriculum_key: row.curriculum_key, subject_key: row.subject_key, lesson_key: row.lesson_key, questions: storedQuestions, answers: row.answers,
  });
  if (error) throw new Error(`learning_attempts insert: ${error.message}`);
  return id;
}
export async function getActiveAttempt(uid: string, id?: string) {
  if (cloud.cloudMode) {
    let query = cloud.admin!.from("learning_attempts")
      .select("id,system,track,subject,lesson,curriculum_key,subject_key,lesson_key,questions,answers,score,results,submitted_at,created_at")
      .eq("user_id", uid).is("submitted_at", null);
    if (id) query = query.eq("id", id);
    const { data, error } = await query.order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (error) throw new Error(`learning_attempts active lookup: ${error.message}`);
    if (!data) return null;
    const row = data as unknown as Attempt & { created_at: string };
    return {
      quiz: { id: row.id, coverage_note: row.questions[0]?.source ? `استكمال تدريب من الملف «${row.questions[0].source.label}» (${row.questions[0].source.year})` : "استكمال اختبار سابق", questions: publicQuestions(row.questions) },
      answers: row.answers,
      meta: { system: row.system, track: row.track, subject: row.subject, lesson: row.lesson, curriculumKey: row.curriculum_key, subjectKey: row.subject_key, sourceId: row.questions[0]?.source?.id },
    };
  }
  const row = [...memory.values()].reverse().find((item) => item.user_id === uid && !item.submitted_at && (!id || item.id === id));
  if (!row) return null;
  return {
    quiz: { id: row.id, coverage_note: row.questions[0]?.source ? `استكمال تدريب من الملف «${row.questions[0].source.label}» (${row.questions[0].source.year})` : "استكمال اختبار سابق", questions: publicQuestions(row.questions) },
    answers: row.answers,
    meta: { system: row.system, track: row.track, subject: row.subject, lesson: row.lesson, curriculumKey: row.curriculum_key, subjectKey: row.subject_key, sourceId: row.questions[0]?.source?.id },
  };
}
export async function listAttemptHistory(uid: string, limit = 20) {
  const safeLimit = Math.max(1, Math.min(50, Math.floor(limit)));
  if (cloud.cloudMode) {
    const { data, error } = await cloud.admin!.from("learning_attempts")
      .select("id,system,track,subject,lesson,curriculum_key,subject_key,lesson_key,questions,answers,score,results,submitted_at,created_at")
      .eq("user_id", uid).order("created_at", { ascending: false }).limit(safeLimit);
    if (error) throw new Error(`learning_attempts history lookup: ${error.message}`);
    return (data ?? []).map((raw) => {
      const row = raw as unknown as Attempt & { created_at: string };
      return {
        id: row.id, system: row.system, track: row.track, subject: row.subject, lesson: row.lesson, curriculumKey: row.curriculum_key ?? curriculumIdentity(row), subjectKey: row.subject_key ?? normalizeLearningKey(row.subject), lessonKey: row.lesson_key ?? normalizeLearningKey(row.lesson),
        total: row.questions.length, answered: row.answers.filter((v) => v !== null && v !== undefined).length,
        score: row.score, submitted_at: row.submitted_at, created_at: row.created_at,
        result: row.submitted_at && row.results ? attachQuestionEvidence({ score: row.score ?? 0, total: row.questions.length, results: row.results }, row.questions) : null,
      };
    });
  }
  return [...memory.values()].filter((row) => row.user_id === uid).reverse().slice(0, safeLimit).map((row) => ({
    id: row.id, system: row.system, track: row.track, subject: row.subject, lesson: row.lesson, curriculumKey: row.curriculum_key ?? curriculumIdentity(row), subjectKey: row.subject_key ?? normalizeLearningKey(row.subject), lessonKey: row.lesson_key ?? normalizeLearningKey(row.lesson),
    total: row.questions.length, answered: row.answers.filter((v) => v !== null && v !== undefined).length,
    score: row.score, submitted_at: row.submitted_at, created_at: row.submitted_at,
    result: row.submitted_at && row.results ? attachQuestionEvidence({ score: row.score ?? 0, total: row.questions.length, results: row.results }, row.questions) : null,
  }));
}
export async function getLearningProfile(uid: string) {
  const history = await listAttemptHistory(uid, 50);
  const completed = history.filter((item) => item.submitted_at && item.result);
  const groups = new Map<string, { system: Meta["system"]; track: string; subject: string; lesson: string; curriculumKey: string; subjectKey: string; lessonKey: string; attempts: number; questions: number; correct: number; latest: string | null }>();
  const conceptGroups = new Map<string, { system: Meta["system"]; track: string; subject: string; lesson: string; curriculumKey: string; subjectKey: string; lessonKey: string; concept: string; attempts: Set<string>; questions: number; correct: number; latest: string | null }>();
  for (const item of completed) {
    const curriculumKey = item.curriculumKey || [item.system, normalizeLearningKey(item.track)].join(":");
    const subjectKey = item.subjectKey || normalizeLearningKey(item.subject);
    const lessonKey = item.lessonKey || normalizeLearningKey(item.lesson);
    const key = [curriculumKey, subjectKey, lessonKey].join("\\u0000");
    const group = groups.get(key) ?? { system: item.system, track: item.track, subject: item.subject, lesson: item.lesson, curriculumKey, subjectKey, lessonKey, attempts: 0, questions: 0, correct: 0, latest: null };
    group.attempts += 1;
    group.questions += item.result!.total;
    group.correct += item.result!.results.filter((answer) => answer.correct).length;
    if (!group.latest || (item.submitted_at && item.submitted_at > group.latest)) group.latest = item.submitted_at;
    groups.set(key, group);
    for (const answer of item.result!.results) {
      const concept = answer.concept?.trim();
      if (!concept) continue;
      const conceptKey = [curriculumKey, subjectKey, lessonKey, normalizeLearningKey(concept)].join("\\u0000");
      const signal = conceptGroups.get(conceptKey) ?? { system: item.system, track: item.track, subject: item.subject, lesson: item.lesson, curriculumKey, subjectKey, lessonKey, concept, attempts: new Set<string>(), questions: 0, correct: 0, latest: null };
      signal.attempts.add(item.id);
      signal.questions += 1;
      if (answer.correct) signal.correct += 1;
      if (!signal.latest || (item.submitted_at && item.submitted_at > signal.latest)) signal.latest = item.submitted_at;
      conceptGroups.set(conceptKey, signal);
    }
  }
  const lessons = [...groups.values()].map((group) => {
    const accuracy = group.questions ? Math.round((group.correct / group.questions) * 100) : 0;
    const status = group.attempts < 2 ? "needs_more_data" as const : accuracy < 60 ? "focus" as const : accuracy >= 80 ? "strong" as const : "practice" as const;
    return { ...group, accuracy, status };
  }).sort((a, b) => a.accuracy - b.accuracy);
  const concepts = [...conceptGroups.values()].map((group) => {
    const attempts = group.attempts.size;
    const accuracy = group.questions ? Math.round((group.correct / group.questions) * 100) : 0;
    const status = attempts < 2 ? "needs_more_data" as const : accuracy < 60 ? "focus" as const : accuracy >= 80 ? "strong" as const : "practice" as const;
    return { ...group, attempts, accuracy, status };
  }).sort((a, b) => a.accuracy - b.accuracy);
  return {
    completedAttempts: completed.length,
    totalQuestions: lessons.reduce((sum, item) => sum + item.questions, 0),
    lessons,
    concepts,
    note: "المؤشرات مبنية على إجابات الاختبارات المحفوظة فقط. يلزم تكرار قياس المفهوم في اختبارين على الأقل قبل تصنيفه كنقطة تحتاج تركيزًا. الاختبارات القديمة التي لا تحتوي على وسم مفهوم تظهر على مستوى الدرس فقط.",
  };
}
export async function recordAnswer(uid: string, id: string, index: number, choice: number) {
  if (cloud.cloudMode) {
    // A single Postgres transaction locks the attempt row, validates the answer slot,
    // stores the choice and grades the completed attempt. Concurrent clicks cannot overwrite each other.
    const { data, error } = await cloud.admin!.rpc("record_learning_answer", {
      p_user: uid, p_attempt: id, p_index: index, p_choice: choice,
    });
    if (error) throw new Error(`record_learning_answer: ${error.message}`);
    const response = data as { status: string; answered?: number; total?: number; result?: Result };
    if (response.status === "completed") {
      const result = await enrichCloudResult(uid, id, response.result!);
      return { status: "completed" as const, answered: response.answered!, total: response.total!, result };
    }
    if (response.status === "saved") return { status: "saved" as const, answered: response.answered!, total: response.total! };
    if (response.status === "already_submitted") {
      const result = await enrichCloudResult(uid, id, response.result!);
      return { status: "completed" as const, answered: result.total, total: result.total, result };
    }
    if (response.status === "already_answered") return { status: "already_answered" as const };
    if (response.status === "invalid_index") return { status: "invalid_index" as const };
    return { status: "not_found" as const };
  }

  const row = memory.get(id) ?? null;
  if (!row || row.user_id !== uid) return { status: "not_found" as const };
  if (row.submitted_at) { const result = { score: row.score ?? 0, total: row.questions.length, results: row.results ?? [] }; return { status: "completed" as const, answered: result.total, total: result.total, result }; }
  if (index < 0 || index >= row.questions.length) return { status: "invalid_index" as const };
  if (row.answers[index] !== null && row.answers[index] !== undefined) return row.answers[index] === choice ? { status: "saved" as const, answered: row.answers.filter((v) => v !== null).length, total: row.answers.length } : { status: "already_answered" as const };
  const answers = [...row.answers]; answers[index] = choice;
  const complete = answers.every((v) => v !== null && v !== undefined);
  const result = complete ? grade({ ...row, answers }) : null;
  memory.set(id, { ...row, answers, score: result?.score ?? null, results: result?.results ?? null, submitted_at: complete ? new Date().toISOString() : null });
  return complete ? { status: "completed" as const, answered: answers.length, total: answers.length, result: result! }
    : { status: "saved" as const, answered: answers.filter((v) => v !== null).length, total: answers.length };
}
export function _resetLearningMemory() { memory.clear(); }
