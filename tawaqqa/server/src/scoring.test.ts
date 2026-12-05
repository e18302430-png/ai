import { describe, expect, it } from "vitest";
import { examOverlap, rankTopics, scoreToProbability, weightsFor } from "./scoring.js";
import { mockExtraction } from "./mock.js";
import type { AnalyzeMeta, Extraction } from "./schemas.js";

const meta: AnalyzeMeta = { level: "thanaweya", track: "علمي رياضة", subject: "Physics", teacher: "", examDate: "", lang: "en", files: [], hints: "" };

const topic = (id: string, coverage = 0.25, emphasis = 0.3) => ({ id, name: id, chapter: "", coverage, emphasis, emphasis_evidence: [], key_points: [] });
const q = (ids: string[], marks: number | null = 2) => ({ summary: "q", topic_ids: ids, type: "mcq" as const, bloom: "apply" as const, marks });
const style = { summary: "", type_mix: [], typical_question_count: null, typical_duration_minutes: null, repeats_questions: false };

describe("scoring", () => {
  it("never outputs certainty", () => {
    expect(scoreToProbability(5, true)).toBe(0.95);
    expect(scoreToProbability(-5, true)).toBe(0.05);
  });

  it("ranks a topic asked every year above one never asked", () => {
    const ex: Extraction = {
      course_title: "x", detected_language: "en",
      topics: [topic("a"), topic("b")],
      past_exams: [0, 1, 2, 3].map((order) => ({ label: String(2020 + order), order, questions: [q(["a"])] })),
      examiner_style: style,
    };
    const r = rankTopics({ extraction: ex });
    expect(r[0].id).toBe("a");
    expect(r[0].probability).toBeGreaterThan(0.7);
    expect(r[1].probability).toBeLessThan(0.4);
    expect(r[0].times_asked).toBe(4);
  });

  it("gives a rotation bonus to a recurring topic skipped last time", () => {
    const ex: Extraction = {
      course_title: "x", detected_language: "en",
      topics: [topic("a"), topic("b"), topic("c"), topic("d")],
      past_exams: [
        { label: "1", order: 0, questions: [q(["a"]), q(["b"])] },
        { label: "2", order: 1, questions: [q(["c"]), q(["d"])] },
        { label: "3", order: 2, questions: [q(["a"]), q(["b"])] },
        { label: "4", order: 3, questions: [q(["c"]), q(["d"])] },
      ],
      examiner_style: style,
    };
    const r = rankTopics({ extraction: ex });
    const a = r.find((t) => t.id === "a")!;
    expect(a.signals.gap_bonus).toBeGreaterThan(0);
    expect(r.find((t) => t.id === "c")!.signals.gap_bonus).toBe(0);
  });

  it("without exams relies on emphasis and coverage", () => {
    const ex: Extraction = { course_title: "x", detected_language: "en", topics: [topic("a", 0.6, 0.9), topic("b", 0.1, 0.1)], past_exams: [], examiner_style: style };
    const r = rankTopics({ extraction: ex });
    expect(r[0].id).toBe("a");
    expect(r[0].exams_seen).toBe(0);
  });

  it("weights always sum to 1", () => {
    for (const n of [0, 1, 2, 5]) for (const lvl of ["thanaweya", "university"] as const) {
      const s = Object.values(weightsFor(n, lvl)).reduce((a, b) => a + b, 0);
      expect(s).toBeCloseTo(1, 6);
    }
  });

  it("ignores topic ids the model invented", () => {
    const ex: Extraction = { course_title: "x", detected_language: "en", topics: [topic("a")], past_exams: [{ label: "1", order: 0, questions: [q(["zzz"])] }], examiner_style: style };
    expect(rankTopics({ extraction: ex })[0].exams_seen).toBe(0);
  });

  it("overlap is 1 for identical exams", () => {
    expect(examOverlap([{ topics: new Set(["a"]) }, { topics: new Set(["a"]) }])).toBe(1);
  });

  it("demo data ranks induction & Ohm's law on top", () => {
    const r = rankTopics({ extraction: mockExtraction(meta), level: "thanaweya" });
    expect(r.slice(0, 2).map((t) => t.id).sort()).toEqual(["t1", "t6"]);
  });
});

describe("honest probability ceiling", () => {
  it("caps by how many past exams we actually have", () => {
    expect(scoreToProbability(5, false, 0)).toBe(0.65);
    expect(scoreToProbability(5, true, 1)).toBe(0.8);
    expect(scoreToProbability(5, true, 4)).toBe(0.95);
  });
});
