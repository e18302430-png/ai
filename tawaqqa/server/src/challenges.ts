import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { admin, cloudMode } from "./cloud.js";
import type { Generation } from "./schemas.js";

/**
 * «تحدّي الدفعة» — a student turns their mock exam into a 10-question challenge link
 * and shares it in the class WhatsApp group. Friends answer without an account;
 * scoring happens server-side so answers are never sent to the browser first.
 */

type MockQ = Generation["mock_exam"]["questions"][number];
export interface ChallengeQuestion {
  prompt: string;
  options: string[];
  correct: number;
  explanation: string;
}
interface Challenge {
  id: string;
  owner: string;
  subject: string;
  title: string;
  questions: ChallengeQuestion[];
  created_at: string;
  expires_at: string;
}
interface Attempt {
  name: string;
  score: number;
  total: number;
  seconds: number | null;
  created_at: string;
}

export const MAX_QUESTIONS = 10;

export function pickQuestions(questions: MockQ[]): ChallengeQuestion[] {
  return questions
    .filter((q) => q.correct_option !== null && q.options.length >= 2 && q.correct_option < q.options.length)
    .slice(0, MAX_QUESTIONS)
    .map((q) => ({
      prompt: q.prompt.slice(0, 1000),
      options: q.options.slice(0, 6).map((o) => o.slice(0, 300)),
      correct: q.correct_option!,
      explanation: q.model_answer.slice(0, 1200),
    }));
}

const code = () => randomBytes(6).toString("base64url").replace(/[-_]/g, "x").slice(0, 8);

/* ---------- local store (demo / single server) ---------- */
const FILE = process.env.CHALLENGES_FILE || path.resolve("data/challenges.json");
type LocalDb = { challenges: Record<string, Challenge>; attempts: Record<string, Attempt[]> };
function readLocal(): LocalDb {
  try {
    return JSON.parse(fs.readFileSync(FILE, "utf8"));
  } catch {
    return { challenges: {}, attempts: {} };
  }
}
function writeLocal(db: LocalDb) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, FILE);
}

export async function createChallenge(owner: string, subject: string, title: string, questions: ChallengeQuestion[]): Promise<string> {
  if (questions.length < 3) throw new Error("not_enough_questions");
  const id = code();
  const now = new Date();
  const expires = new Date(now.getTime() + 30 * 86_400_000);
  if (cloudMode) {
    const { error } = await admin!.from("challenges").insert({ id, owner_id: owner, subject, title, questions });
    if (error) throw error;
  } else {
    const db = readLocal();
    db.challenges[id] = { id, owner, subject, title, questions, created_at: now.toISOString(), expires_at: expires.toISOString() };
    writeLocal(db);
  }
  return id;
}

async function load(id: string): Promise<{ c: Challenge; attempts: Attempt[] } | null> {
  if (!/^[A-Za-z0-9]{6,12}$/.test(id)) return null;
  if (cloudMode) {
    const { data: c } = await admin!.from("challenges").select("*").eq("id", id).maybeSingle();
    if (!c) return null;
    const { data: attempts } = await admin!
      .from("challenge_attempts")
      .select("name, score, total, seconds, created_at")
      .eq("challenge_id", id)
      .order("score", { ascending: false })
      .order("seconds", { ascending: true })
      .limit(50);
    return { c: { ...(c as Challenge), owner: (c as { owner_id: string }).owner_id }, attempts: (attempts as Attempt[]) ?? [] };
  }
  const db = readLocal();
  const c = db.challenges[id];
  return c ? { c, attempts: db.attempts[id] ?? [] } : null;
}

const board = (attempts: Attempt[]) =>
  [...attempts]
    .sort((a, b) => b.score - a.score || (a.seconds ?? 1e9) - (b.seconds ?? 1e9))
    .slice(0, 20)
    .map((a) => ({ name: a.name, score: a.score, total: a.total, seconds: a.seconds }));

/** Public view: questions WITHOUT answers + leaderboard. */
export async function getPublic(id: string) {
  const r = await load(id);
  if (!r || new Date(r.c.expires_at) < new Date()) return null;
  return {
    id,
    subject: r.c.subject,
    title: r.c.title,
    questions: r.c.questions.map((q) => ({ prompt: q.prompt, options: q.options })),
    board: board(r.attempts),
    attempts: r.attempts.length,
  };
}

export async function submit(id: string, name: string, answers: number[], seconds: number | null) {
  const r = await load(id);
  if (!r || new Date(r.c.expires_at) < new Date()) return null;
  const qs = r.c.questions;
  const results = qs.map((q, i) => ({ correct: q.correct, chosen: Number.isInteger(answers[i]) ? answers[i] : null, explanation: q.explanation }));
  const score = results.filter((x) => x.chosen === x.correct).length;
  const attempt: Attempt = {
    name: name.trim().slice(0, 40) || "?",
    score,
    total: qs.length,
    seconds: seconds && seconds > 0 && seconds < 36_000 ? Math.round(seconds) : null,
    created_at: new Date().toISOString(),
  };
  if (cloudMode) {
    const { error } = await admin!.from("challenge_attempts").insert({ challenge_id: id, ...attempt });
    if (error) throw error;
  } else {
    const db = readLocal();
    (db.attempts[id] ??= []).push(attempt);
    writeLocal(db);
  }
  const all = [...r.attempts, attempt];
  const ranked = board(all);
  const rank = [...all].sort((a, b) => b.score - a.score || (a.seconds ?? 1e9) - (b.seconds ?? 1e9)).indexOf(attempt) + 1;
  return { score, total: qs.length, results, rank, of: all.length, board: ranked };
}
