import { describe, expect, it } from "vitest";
import { examPath, marksBank } from "./marks";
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

describe("💰 بنك الدرجات", () => {
  it("prices every lesson in marks and sorts by marks per minute", () => {
    const b = marksBank(item());
    expect(b.now).toBe(30);
    expect(b.ceiling).toBe(90);
    expect(b.available).toBe(60);
    expect(b.lessons.map((l) => l.topic.id)).toEqual(["t1", "t2"]);
    expect(b.lessons[0].marks).toBeGreaterThan(b.lessons[1].marks);
    expect(b.lessons.reduce((s, l) => s + l.marks, 0)).toBeGreaterThanOrEqual(59);
  });
  it("the doctor's «مهم» moves a lesson up", () => {
    const b = marksBank(item({ extras: { doctorSaid: [{ key: "k", topicId: "t2", point: "مهم جدا", quotes: [], count: 2, last: "" }] } as never }));
    expect(b.lessons[0].topic.id).toBe("t2");
    expect(b.lessons[0].doctor).toBe(true);
  });
  it("counts the lessons needed to reach the goal", () => {
    const b = marksBank(item({ extras: { goal: { target: 60, setAt: "" } } as never }));
    expect(b.goal).toBe(60);
    expect(b.toGoal.reachable).toBe(true);
    expect(b.toGoal.count).toBe(1);
  });
  it("strong lessons leave the bank", () => {
    expect(marksBank(item({ mastery: { t1: 2, t2: 2 } })).lessons).toHaveLength(0);
  });
});

describe("🗺️ مسار الامتحان", () => {
  it("starts at «اعرف هييجي إيه» after the upload", () => {
    const p = examPath(item(), "ar");
    expect(p.stations[0].state).toBe("done");
    expect(p.stations[p.current].id).toBe("map");
  });
  it("moves to studying once the student rates lessons, then to testing once the key lessons are strong", () => {
    expect(examPath(item({ mastery: { t1: 0, t2: 0 } }), "ar").stations[2].state).toBe("now");
    const p = examPath(item({ mastery: { t1: 2, t2: 2 } }), "ar");
    expect(p.stations[p.current].id).toBe("test");
  });
});

import { cardsFor, lectureCards } from "./srs";
describe("🃏 lecture cards in spaced review", () => {
  const lec = { id: "L1", created_at: "", notes: { title: "محاضرة 3", summary: "", key_points: [], emphasis: [{ time: "12:00", quote: "ده هييجي في الامتحان أكيد", point: "t2 قانون مهم", topic_id: "t2" }], terms: [{ term: "المقاومة", meaning: "معارضة مرور التيار" }], examples: [], assignments: [], likely_questions: [], unclear: [], flashcards: [{ front: "س", back: "ج" }] } } as never;
  it("turns flashcards, terms and every «مهم» into cards, doctor's first", () => {
    const cards = lectureCards(item().result, [lec]);
    expect(cards).toHaveLength(3);
    expect(cards[0].front).toContain("الدكتور قال مهم");
    expect(cards[0].topicId).toBe("t2");
  });
  it("adds them to the subject's deck", () => {
    expect(cardsFor(item().result, [lec]).some((c) => c.id === "L-L1-d0")).toBe(true);
  });
});

import { backtest } from "./marks";
describe("🎯 دقة التوقع (backtest)", () => {
  it("measures how much of each hidden paper the top lessons covered", () => {
    const a = item();
    a.result.topics = [topic("t1", 0.9), topic("t2", 0.5), topic("t3", 0.2), topic("t4", 0.1), topic("t5", 0.1)];
    a.result.examPapers = [
      { label: "2023", questions: [{ summary: "", topic_ids: ["t1"], type: "mcq", marks: 3 }, { summary: "", topic_ids: ["t5"], type: "mcq", marks: 1 }], withoutPaper: [{ id: "t1", rank: 1 }, { id: "t2", rank: 2 }, { id: "t5", rank: 5 }] },
      { label: "2024", questions: [{ summary: "", topic_ids: ["t2"], type: "mcq", marks: 2 }], withoutPaper: [{ id: "t2", rank: 1 }] },
    ];
    const b = backtest(a.result)!;
    expect(b.k).toBe(3);
    expect(b.papers).toEqual([{ label: "2023", pct: 75 }, { label: "2024", pct: 100 }]);
    expect(b.pct).toBe(88);
  });
  it("needs a paper to test against", () => {
    expect(backtest(item().result)).toBeNull();
  });
});

import { whyMarks } from "./marks";
describe("ليه +N درجة؟", () => {
  it("names the past papers that asked it and the marks per paper", () => {
    const topic = { id: "t1", name: "x", chapter: "محاضرة 3", probability: 0.8, tier: "very_likely", score: 1, signals: { frequency: 1, marks_share: 0.2, recency: 1, emphasis: 0.7, coverage: 0.2, gap_bonus: 0 }, times_asked: 2, exams_seen: 3, last_asked: "2024", emphasis_evidence: ["قال مهم"], key_points: [], why: "", likely_question_forms: [] };
    const r = { topics: [topic], examPapers: [
      { label: "2022", questions: [{ summary: "", topic_ids: ["t1"], type: "essay", marks: 6 }], withoutPaper: [] },
      { label: "2023", questions: [{ summary: "", topic_ids: ["t2"], type: "essay", marks: 5 }], withoutPaper: [] },
      { label: "2024", questions: [{ summary: "", topic_ids: ["t1"], type: "essay", marks: 10 }], withoutPaper: [] },
    ] } as never;
    const lines = whyMarks(r, { topic, from: 0, marks: 8, minutes: 30, doctor: false } as never, true);
    expect(lines[0]).toContain("2 من 3");
    expect(lines[0]).toContain("2022، 2024");
    expect(lines[1]).toContain("8 درجة");
    expect(lines.some((l) => l.includes("قال مهم"))).toBe(true);
    expect(lines.at(-1)).toContain("+8");
  });
});
