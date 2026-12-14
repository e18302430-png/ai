/** DEV-only: #preview=session — the Ch.24 lesson session on a sample topic. */
import { StudySession } from "../ui/StudySession";
import { topicQuestions } from "../lib/studySession";
import type { RankedTopic, SavedAnalysis } from "../lib/types";

const tp = { id: "t1", name: "قانون أوم", chapter: "", probability: 0.8, tier: "very_likely", score: 0.8, signals: {}, times_asked: 3, exams_seen: 4, last_asked: null, emphasis_evidence: [], why: "", likely_question_forms: ["احسب الجهد بين طرفي سلك"],
  key_points: ["V = I × R", "المقاومة بتزيد بطول السلك", "التيار بالأمبير والجهد بالفولت"] } as unknown as RankedTopic;
const item = { result: { id: "prev", topics: [tp], mock_exam: { questions: [
  { n: 1, topic_id: "t1", type: "mcq", prompt: "سلك مقاومته 10 أوم ويمر فيه 2 أمبير. الجهد = ؟", options: ["5 فولت", "20 فولت", "12 فولت"], correct_option: 1, model_answer: "V = I × R = 2 × 10 = 20 فولت", marks: 1 },
  { n: 2, topic_id: "t1", type: "mcq", prompt: "لو الجهد 12 فولت والمقاومة 4 أوم، التيار = ؟", options: ["3 أمبير", "48 أمبير"], correct_option: 0, model_answer: "I = V / R = 3", marks: 1 },
] } }, mastery: {}, done: {}, examDate: "" } as unknown as SavedAnalysis;

export function SessionPreview() {
  try { localStorage.removeItem("tawaqqa.session.prev.t1"); } catch { /* */ }
  return <main className="screen"><StudySession item={item} tp={tp} questions={topicQuestions(item, "t1")} mastery={0} onMastery={() => {}} onClose={() => {}} /></main>;
}
