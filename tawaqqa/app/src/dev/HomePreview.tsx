/** DEV-only: #preview=home&h=<hours until the exam, negative = already started>&paid=0|1 */
import { Home } from "../screens/Home";
import type { RankedTopic, SavedAnalysis } from "../lib/types";

const topic = (id: string, p: number): RankedTopic => ({
  id, name: id, chapter: "", probability: p, tier: p >= 0.7 ? "very_likely" : p >= 0.4 ? "likely" : "possible", score: p,
  signals: { frequency: 0, marks_share: 0.5, recency: 0, emphasis: 0, coverage: 0, gap_bonus: 0 },
  times_asked: 0, exams_seen: 0, last_asked: null, emphasis_evidence: [], key_points: [], why: "", likely_question_forms: [],
} as RankedTopic);

export function HomePreview({ hours, paid, queued, empty }: { hours: number; paid: boolean; queued?: boolean; empty?: boolean }) {
  const at = new Date(Date.now() + hours * 3_600_000);
  const mk = (id: string, subject: string, names: string[], mastery: Record<string, number> = {}): SavedAnalysis => ({
    result: { id, created_at: new Date().toISOString(), meta: { level: "thanaweya", track: "", subject, teacher: "", examDate: "", lang: "ar", hints: "", file_count: 1 },
      course_title: subject, confidence: "medium", confidence_reason: "", examiner_style: { summary: "", type_mix: [], typical_question_count: null, typical_duration_minutes: null, repeats_questions: false },
      topics: names.map((n, i) => topic(n, Math.max(0.15, 0.95 - i * 0.09))), mock_exam: { title: "", duration_minutes: 60, instructions: "", questions: [] }, last_night_summary: [], disclaimer: "" },
    mastery, done: {}, examDate: "",
  }) as unknown as SavedAnalysis;
  const items = queued || empty ? [] : [
    mk("a", "فيزياء", ["الكهربية التيارية", "الحث الكهرومغناطيسي", "قانون أوم", "الدوائر", "التيار المتردد", "الفيزياء الحديثة", "الإلكترونيات", "المغناطيسية"], { "قانون أوم": 2, "الدوائر": 1 }),
    mk("b", "كيمياء", ["الاتزان الكيميائي", "الكيمياء الكهربية", "الأحماض والقواعد", "الكيمياء العضوية", "التحليل الكيميائي"], { "الاتزان الكيميائي": 2 }),
    mk("c", "أحياء", ["الدعامة والحركة", "التنسيق الهرموني", "التكاثر", "المناعة", "الوراثة", "DNA"]),
  ];
  const noop = () => {};
  return (
    <Home name="إبراهيم أحمد" items={items} quota={{ paid, remaining: 1 } as never} onNew={noop} onBook={noop} onQuiz={noop} onGuide={noop}
      onOpen={noop} onSeeAll={noop} onProfile={noop} onSupport={noop} onUpgrade={noop} onNafas={noop} lectures={[]}
      exams={Number.isFinite(hours) ? [{ id: "e", subject: "فيزياء", exam_at: at.toISOString() } as never] : []}
      onSchedule={noop} onBank={noop} onLectures={noop} onUpload={noop} onAsk={noop}
      firstAsk={empty} onTool={noop}
      queued={queued ? [{ id: "q1", subject: "علاج طبيعي", status: "pending", next_at: new Date(Date.now() + 14 * 60_000).toISOString() }] : undefined} />
  );
}
