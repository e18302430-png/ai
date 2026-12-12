/** DEV-only: #preview=home&h=<hours until the exam, negative = already started>&paid=0|1 */
import { Home } from "../screens/Home";
import type { RankedTopic, SavedAnalysis } from "../lib/types";

const topic = (id: string, p: number): RankedTopic => ({
  id, name: id, chapter: "", probability: p, tier: "likely", score: p,
  signals: { frequency: 0, marks_share: 0.5, recency: 0, emphasis: 0, coverage: 0, gap_bonus: 0 },
  times_asked: 0, exams_seen: 0, last_asked: null, emphasis_evidence: [], key_points: [], why: "", likely_question_forms: [],
} as RankedTopic);

export function HomePreview({ hours, paid }: { hours: number; paid: boolean }) {
  const at = new Date(Date.now() + hours * 3_600_000);
  const item: SavedAnalysis = {
    result: { id: "a", created_at: new Date().toISOString(), meta: { level: "thanaweya", track: "", subject: "فيزياء", teacher: "", examDate: "", lang: "ar", hints: "", file_count: 1 },
      course_title: "فيزياء", confidence: "medium", confidence_reason: "", examiner_style: { summary: "", type_mix: [], typical_question_count: null, typical_duration_minutes: null, repeats_questions: false },
      topics: [topic("الكهربية التيارية", 0.9), topic("الحث الكهرومغناطيسي", 0.6)], mock_exam: { title: "", duration_minutes: 60, instructions: "", questions: [] }, last_night_summary: [], disclaimer: "" },
    mastery: {}, done: {}, examDate: "",
  } as unknown as SavedAnalysis;
  const noop = () => {};
  return (
    <Home name="إبراهيم أحمد" items={[item]} quota={{ paid, remaining: 1 } as never} onNew={noop} onBook={noop} onQuiz={noop} onGuide={noop}
      onOpen={noop} onSeeAll={noop} onProfile={noop} onSupport={noop} onUpgrade={noop} onNafas={noop} lectures={[]}
      exams={Number.isFinite(hours) ? [{ id: "e", subject: "فيزياء", exam_at: at.toISOString() } as never] : []}
      onSchedule={noop} onBank={noop} onLectures={noop} onUpload={noop} onAsk={noop} />
  );
}
