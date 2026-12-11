import { schoolLevel } from "./prompts.js";
import type { AnalysisResult } from "./schemas.js";

/**
 * Compact, grounded context for the tutor: what we know about THIS student's course.
 * (Original lecture files are deleted after analysis; we keep the structured extract.)
 */
export interface DoctorPoint { topicId: string | null; point: string; count: number; quotes?: { quote: string; title?: string }[] }

export function tutorContext(a: AnalysisResult, doctor: DoctorPoint[] = []): string {
  const lines: string[] = [];
  lines.push(`Course: ${a.meta.subject} (${schoolLevel(a.meta.level, a.meta.track ?? "")}${a.meta.track ? `, ${a.meta.track}` : ""})`);
  if (a.examiner_style?.summary) lines.push(`Examiner style: ${a.examiner_style.summary}`);
  // In the ORDER OF THE LECTURES (t1, t2… are numbered in course order), so the tutor walks through the
  // material the way the student's own file does and they can find what was explained.
  const courseOrder = (id: string) => Number(/\d+/.exec(id)?.[0] ?? 999);
  lines.push("", "Topics IN THE ORDER OF THE LECTURES (course order), with how likely each is in the exam and where it is in the student's file:");
  for (const t of [...a.topics].sort((x, y) => courseOrder(x.id) - courseOrder(y.id)).slice(0, 25)) {
    lines.push(`- ${t.name} [${Math.round(t.probability * 100)}%]${t.chapter ? ` (${t.chapter})` : ""}`);
    for (const k of t.key_points.slice(0, 6)) lines.push(`    • ${k}`);
    if (t.likely_question_forms.length) lines.push(`    asked as: ${t.likely_question_forms.slice(0, 3).join(" | ")}`);
  }
  if (doctor.length) {
    // What the lecturer explicitly stressed in class beats any statistic: teach it first, say so.
    const names = new Map(a.topics.map((t) => [t.id, t.name]));
    lines.push("", "THE DOCTOR SAID IT'S IMPORTANT (from the student's recorded lectures — prioritise these, and say «الدكتور قال إن ده مهم» when you teach or quiz them):");
    for (const d of [...doctor].sort((x, y) => y.count - x.count).slice(0, 12)) {
      const q = d.quotes?.[0]?.quote;
      lines.push(`- ${d.point}${d.topicId && names.get(d.topicId) ? ` [topic: ${names.get(d.topicId)}]` : ""}${d.count > 1 ? ` (said ${d.count} times)` : ""}${q ? ` — quote: «${q.slice(0, 160)}»` : ""}`);
    }
  }
  lines.push("", "Night-before summary:");
  for (const s of a.last_night_summary.slice(0, 12)) lines.push(`- ${s}`);
  lines.push("", "Mock exam (questions with model answers):");
  for (const q of a.mock_exam.questions.slice(0, 12)) {
    lines.push(`Q${q.n}: ${q.prompt}`);
    if (q.options.length) lines.push(`  options: ${q.options.join(" / ")}`);
    lines.push(`  answer: ${q.model_answer}`);
  }
  return lines.join("\n").slice(0, 18_000);
}
