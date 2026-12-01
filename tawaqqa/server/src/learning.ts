import { randomUUID } from "node:crypto";
import * as cloud from "./cloud.js";

type Question = { stem: string; options: string[]; explanation: string; correct_option: number };
type Meta = { system: "thanaweya" | "azhar" | "bac" | "university"; track: string; subject: string; lesson: string };
type Result = { score: number; total: number; results: { chosen: number; correct_option: number; correct: boolean; explanation: string }[] };
type Attempt = {
  id: string; user_id: string; system: Meta["system"]; track: string; subject: string; lesson: string;
  questions: Question[]; answers: (number | null)[]; score: number | null; results: Result["results"] | null; submitted_at: string | null;
};
const memory = new Map<string, Attempt>();

export function publicQuestions(questions: Question[]) {
  return questions.map(({ stem, options }) => ({ stem, options }));
}
function grade(attempt: Attempt): Result {
  const results = attempt.questions.map((q, i) => ({
    chosen: attempt.answers[i] as number, correct_option: q.correct_option,
    correct: attempt.answers[i] === q.correct_option, explanation: q.explanation,
  }));
  return { score: results.filter((r) => r.correct).length, total: results.length, results };
}
export async function createAttempt(uid: string, meta: Meta, questions: Question[]): Promise<string> {
  const id = randomUUID();
  const row: Attempt = { id, user_id: uid, ...meta, questions, answers: Array(questions.length).fill(null), score: null, results: null, submitted_at: null };
  if (!cloud.cloudMode) { memory.set(id, row); return id; }
  const { error } = await cloud.admin!.from("learning_attempts").insert({
    id, user_id: uid, system: meta.system, track: meta.track, subject: meta.subject, lesson: meta.lesson, questions, answers: row.answers,
  });
  if (error) throw new Error(`learning_attempts insert: ${error.message}`);
  return id;
}
export async function recordAnswer(uid: string, id: string, index: number, choice: number) {
  let row: Attempt | null;
  if (!cloud.cloudMode) row = memory.get(id) ?? null;
  else {
    const { data, error } = await cloud.admin!.from("learning_attempts").select("id,user_id,system,track,subject,lesson,questions,answers,score,results,submitted_at").eq("id", id).eq("user_id", uid).maybeSingle();
    if (error) throw new Error(`learning_attempts read: ${error.message}`);
    row = data as Attempt | null;
  }
  if (!row || row.user_id !== uid) return { status: "not_found" as const };
  if (row.submitted_at) return { status: "already_submitted" as const, result: { score: row.score ?? 0, total: row.questions.length, results: row.results ?? [] } };
  if (index < 0 || index >= row.questions.length) return { status: "invalid_index" as const };
  if (row.answers[index] !== null && row.answers[index] !== undefined) return { status: "already_answered" as const };
  const answers = [...row.answers]; answers[index] = choice;
  const complete = answers.every((v) => v !== null && v !== undefined);
  const result = complete ? grade({ ...row, answers }) : null;
  if (!cloud.cloudMode) {
    memory.set(id, { ...row, answers, score: result?.score ?? null, results: result?.results ?? null, submitted_at: complete ? new Date().toISOString() : null });
  } else {
    const patch: Record<string, unknown> = { answers };
    if (result) Object.assign(patch, { score: result.score, results: result.results, submitted_at: new Date().toISOString() });
    const { data, error } = await cloud.admin!.from("learning_attempts").update(patch).eq("id", id).eq("user_id", uid).is("submitted_at", null).select("id").maybeSingle();
    if (error) throw new Error(`learning_attempts update: ${error.message}`);
    if (!data) {
      const { data: current } = await cloud.admin!.from("learning_attempts").select("score,questions,results,submitted_at").eq("id", id).eq("user_id", uid).maybeSingle();
      if (current?.submitted_at) return { status: "already_submitted" as const, result: { score: current.score ?? 0, total: (current.questions as Question[]).length, results: current.results ?? [] } };
      return { status: "already_answered" as const };
    }
  }
  return complete ? { status: "completed" as const, answered: answers.length, total: answers.length, result: result! }
    : { status: "saved" as const, answered: answers.filter((v) => v !== null).length, total: answers.length };
}
export function _resetLearningMemory() { memory.clear(); }
