import { schoolLevel } from "./prompts.js";
import type { AnalysisResult } from "./schemas.js";

/**
 * Compact, grounded context for the tutor: what we know about THIS student's course.
 * (Original lecture files are deleted after analysis; we keep the structured extract.)
 */
export function tutorContext(a: AnalysisResult): string {
  const lines: string[] = [];
  lines.push(`Course: ${a.meta.subject} (${schoolLevel(a.meta.level, a.meta.track ?? "")}${a.meta.track ? `, ${a.meta.track}` : ""})`);
  if (a.examiner_style?.summary) lines.push(`Examiner style: ${a.examiner_style.summary}`);
  lines.push("", "Topics (most likely first):");
  for (const t of a.topics.slice(0, 25)) {
    lines.push(`- ${t.name} [${Math.round(t.probability * 100)}%]${t.chapter ? ` (${t.chapter})` : ""}`);
    for (const k of t.key_points.slice(0, 6)) lines.push(`    • ${k}`);
    if (t.likely_question_forms.length) lines.push(`    asked as: ${t.likely_question_forms.slice(0, 3).join(" | ")}`);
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
