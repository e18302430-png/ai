import { describe, expect, it } from "vitest";
import { journey } from "./journey";
import type { RankedTopic, SavedAnalysis } from "./types";

const topic = (id: string, p: number): RankedTopic => ({
  id, name: id, chapter: "", probability: p, tier: "likely", score: p,
  signals: { frequency: 0, marks_share: 0.5, recency: 0, emphasis: 0, coverage: 0, gap_bonus: 0 },
  times_asked: 0, exams_seen: 0, last_asked: null, emphasis_evidence: [], key_points: [], why: "", likely_question_forms: [],
});
const item = (over: Partial<SavedAnalysis> = {}): SavedAnalysis => ({
  result: { id: "a", created_at: "", meta: { level: "thanaweya", track: "", subject: "فيزياء", teacher: "", examDate: "", lang: "ar", hints: "", file_count: 1 },
    course_title: "فيزياء", confidence: "medium", confidence_reason: "", examiner_style: { summary: "", type_mix: [], typical_question_count: null, typical_duration_minutes: null, repeats_questions: false },
    topics: [topic("t1", 0.9), topic("t2", 0.5)], mock_exam: { title: "", duration_minutes: 60, instructions: "", questions: [] }, last_night_summary: [], disclaimer: "" },
  mastery: {}, done: {}, examDate: "2026-12-20", ...over,
});

describe("where the student is", () => {
  it("starts with the upload and the analysis done, and points at the next station", () => {
    const j = journey(item(), "ar", new Date("2026-12-05"));
    expect(j.stations[0]).toEqual({ label: "رفعت موادك", done: true });
    expect(j.stations[1].done).toBe(true);
    expect(j.current).toBe(2);
    expect(j.stations[j.current].label).toBe("الخريطة");
    expect(j.stations.at(-1)!.label).toBe("جاهز للامتحان");
    expect(j.percent).toBeGreaterThan(0);
    expect(j.readiness).toBe(30);
  });

  it("moves forward once the student rates topics, and readiness rises with the ratings", () => {
    const j = journey(item({ mastery: { t1: 2, t2: 1 } }), "ar", new Date("2026-12-05"));
    expect(j.stations[2].done).toBe(true);
    expect(j.current).toBeGreaterThan(2);
    expect(j.readiness).toBeGreaterThan(30);
    expect(j.readiness).toBeLessThanOrEqual(90);
  });
});
