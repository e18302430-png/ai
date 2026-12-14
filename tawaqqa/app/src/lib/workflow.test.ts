import { describe, expect, it } from "vitest";
import { nextStep } from "./nextStep";
import { AZHAR_TRACKS, FACULTY_SUBJECTS, materialLang } from "./subjects";
import { FACULTIES } from "./catalog";
import type { AnalysisResult, SavedAnalysis } from "./types";

const topic = (id: string, p: number) => ({ id, name: `T ${id}`, chapter: "", probability: p, tier: "likely" as const, score: p, signals: { frequency: 0, marks_share: 0, recency: 0, emphasis: 0, coverage: 0, gap_bonus: 0 }, times_asked: 1, exams_seen: 1, last_asked: null, emphasis_evidence: [], key_points: ["k"], why: "", likely_question_forms: [] });
const result = {
  id: "a1", created_at: "", meta: { level: "university", track: "Medicine", subject: "Anatomy", teacher: "", examDate: "", lang: "ar", hints: "", file_count: 1 },
  course_title: "", confidence: "medium", confidence_reason: "", examiner_style: { summary: "", type_mix: [], typical_question_count: null, typical_duration_minutes: null, repeats_questions: false },
  topics: [topic("t1", 80), topic("t2", 50)], mock_exam: { title: "", duration_minutes: 60, instructions: "", questions: [{ n: 1, topic_id: "t1", type: "essay", prompt: "Explain", options: [], correct_option: null, model_answer: "x", marks: 5 }] },
  last_night_summary: [], disclaimer: "",
} as unknown as AnalysisResult;
const day = (n: number) => { const d = new Date(2026, 10, 30); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const today = new Date(2026, 10, 30, 10);
const item = (p: Partial<SavedAnalysis>): SavedAnalysis => ({ result, mastery: {}, done: {}, examDate: day(20), ...p });

describe("«خطوتك الجاية»", () => {
  it("asks for the exam date first, then the map", () => {
    expect(nextStep(item({ examDate: "" }), "ar", today).id).toBe("date");
    expect(nextStep(item({}), "ar", today).id).toBe("map");
  });
  it("follows today's plan once the student rated topics", () => {
    expect(nextStep(item({ mastery: { t1: 1, t2: 1 } }), "ar", today).id).toBe("plan");
  });
  it("switches to a timed mock 4 days before, and the one-page sheet on exam eve", () => {
    expect(nextStep(item({ examDate: day(3), mastery: { t1: 1 } }), "ar", today).id).toBe("mock");
    expect(nextStep(item({ examDate: day(1), mastery: { t1: 1 } }), "ar", today).tab).toBe("summary");
  });
  it("every step says how long, when it's done and what comes next (Ch.21)", () => {
    const mock = nextStep(item({ examDate: day(3), mastery: { t1: 1 } }), "ar", today);
    expect(mock.minutes).toBe(60); // the mock's own duration
    const plan = nextStep(item({ mastery: { t1: 1, t2: 1 } }), "ar", today);
    expect(plan.minutes).toBeGreaterThan(0);
    for (const s of [mock, plan, nextStep(item({}), "ar", today), nextStep(item({ examDate: "" }), "en", today)]) {
      expect(s.doneWhen).toBeTruthy();
      expect(s.then).toBeTruthy();
    }
  });
});

describe("subjects per faculty", () => {
  it("every catalog faculty has an entry", () => {
    for (const f of FACULTIES) expect(FACULTY_SUBJECTS[f.id], f.id).toBeDefined();
  });
  it("guesses material language by faculty and university type", () => {
    expect(materialLang("med")).toBe("en");
    expect(materialLang("law")).toBe("ar");
    expect(materialLang("com", "private")).toBe("mixed");
  });
  it("has Azhar secondary tracks with sharia and Arabic subjects", () => {
    const sci = AZHAR_TRACKS.find((t) => t.id === "az3:sci")!;
    expect(sci.subjects.map((s) => s.ar)).toEqual(expect.arrayContaining(["الفقه", "النحو", "الفيزياء"]));
    expect(sci.ar).toMatch(/أزهرية/);
  });
});
