/** DEV-ONLY: the tutor tab with a sample subject (screenshots of «📋 السبورة»). */
import type { RankedTopic, SavedAnalysis } from "../lib/types";
import { TutorTab } from "../screens/TutorTab";

const topic = (name: string, p: number): RankedTopic => ({
  id: name, name, chapter: "", probability: p, tier: "very_likely", score: p,
  signals: { frequency: 0, marks_share: 0.5, recency: 0, emphasis: 0, coverage: 0, gap_bonus: 0 },
  times_asked: 0, exams_seen: 0, last_asked: null, emphasis_evidence: [], key_points: [], why: "", likely_question_forms: [],
} as RankedTopic);

export function TutorPreview() {
  const item = {
    result: { id: "dev-tutor", created_at: new Date().toISOString(), meta: { level: "thanaweya", track: "", subject: "فيزياء", teacher: "", examDate: "", lang: "ar", hints: "", file_count: 1 },
      course_title: "فيزياء", confidence: "medium", confidence_reason: "", examiner_style: { summary: "", type_mix: [], typical_question_count: null, typical_duration_minutes: null, repeats_questions: false },
      topics: [topic("قانون أوم", 0.9), topic("الحث الكهرومغناطيسي", 0.7)], mock_exam: { title: "", duration_minutes: 60, instructions: "", questions: [] }, last_night_summary: [], disclaimer: "" },
    mastery: {}, done: {}, examDate: "",
  } as unknown as SavedAnalysis;
  return <TutorTab item={item} />;
}
