/**
 * «✅ التوقعات اتحققت؟» — real proof from students who came out of the exam and logged the questions they got
 * (ExamDebrief → analyses.extras.recalledQuestions). Nothing is shown until there is enough of it to mean something.
 */
import * as cloud from "./cloud.js";

export interface Proof { ready: boolean; students: number; questions: number; hit: number; subjects: { subject: string; questions: number; hit: number }[] }
type Row = { user_id: string; subject: string; topics: { id: string; probability?: number }[] | null; recalled: { topicId: string | null }[] | null };

export const MIN_QUESTIONS = 12;
export const MIN_STUDENTS = 3;

/** Pure: a question «was in the prediction» when it matched a topic Tawaqqa ranked ≥ 50%. */
export function buildProof(rows: Row[], skip: Set<string> = new Set()): Proof {
  const students = new Set<string>();
  const per = new Map<string, { questions: number; hit: number }>();
  let questions = 0;
  let hit = 0;
  for (const r of rows) {
    if (skip.has(r.user_id) || !Array.isArray(r.recalled) || !r.recalled.length) continue;
    const likely = new Set((r.topics ?? []).filter((t) => (t.probability ?? 0) >= 0.5).map((t) => t.id));
    const s = per.get(r.subject) ?? { questions: 0, hit: 0 };
    for (const q of r.recalled.slice(0, 40)) {
      questions++;
      s.questions++;
      if (q.topicId && likely.has(q.topicId)) { hit++; s.hit++; }
    }
    per.set(r.subject, s);
    students.add(r.user_id);
  }
  const ready = questions >= MIN_QUESTIONS && students.size >= MIN_STUDENTS;
  return {
    ready,
    students: students.size,
    questions,
    hit,
    subjects: ready ? [...per].filter(([, v]) => v.questions >= 5).map(([subject, v]) => ({ subject, ...v })).sort((a, b) => b.questions - a.questions).slice(0, 6) : [],
  };
}

let cached: { at: number; value: Proof } | null = null;
export async function proof(): Promise<Proof> {
  if (cached && Date.now() - cached.at < 10 * 60_000) return cached.value;
  const db = cloud.admin!;
  const [{ data }, { data: admins }] = await Promise.all([
    db.from("analyses").select("user_id,subject,topics:result->topics,recalled:extras->recalledQuestions").not("extras->recalledQuestions", "is", null).limit(3000),
    db.from("profiles").select("id").eq("role", "admin").limit(50),
  ]);
  const value = buildProof((data ?? []) as Row[], new Set(((admins ?? []) as { id: string }[]).map((a) => a.id)));
  cached = { at: Date.now(), value };
  return value;
}
