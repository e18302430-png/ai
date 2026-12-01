import { afterEach, describe, expect, it, vi } from "vitest";
import { generalQuiz, sanitizeExtraction, sanitizeGeneration } from "./engine.js";
import type { Extraction, Generation } from "./schemas.js";

afterEach(() => vi.unstubAllEnvs());

describe("sanitize model output", () => {
  it("makes duplicate topic ids unique", () => {
    const t = { name: "x", chapter: "", coverage: 0.5, emphasis: 0.5, emphasis_evidence: [], key_points: [] };
    const ex = { topics: [{ ...t, id: "t1" }, { ...t, id: "t1" }, { ...t, id: "" }] } as unknown as Extraction;
    const ids = sanitizeExtraction(ex).topics.map((x) => x.id);
    expect(new Set(ids).size).toBe(3);
  });

  it("renumbers questions and drops out-of-range answers", () => {
    const q = { n: 1, topic_id: "t1", type: "mcq", prompt: "p", options: ["a", "b"], model_answer: "", marks: 1 };
    const gen = { topic_notes: [], last_night_summary: [], mock_exam: { title: "", duration_minutes: 1, instructions: "", questions: [{ ...q, correct_option: 5 }, { ...q, correct_option: 1, topic_id: "zz" }] } } as unknown as Generation;
    const out = sanitizeGeneration(gen, new Set(["t1"])).mock_exam.questions;
    expect(out.map((x) => x.n)).toEqual([1, 2]);
    expect(out[0].correct_option).toBeNull();
    expect(out[1].correct_option).toBe(1);
    expect(out[1].topic_id).toBe("");
  });
});

describe("source-grounded quiz safety", () => {
  it("never claims to have read a selected source in demo mode", async () => {
    vi.stubEnv("MOCK_AI", "1");
    await expect(generalQuiz({
      stage: "Egyptian Thanaweya Amma",
      subject: "Physics",
      lesson: "Circuits",
      count: 6,
      lang: "ar",
      source: {
        file: { buffer: Buffer.from("%PDF-demo"), mimetype: "application/pdf", originalname: "past-exam.pdf" },
        label: "Physics past exam",
        year: "2025",
        kind: "exam",
        official: false,
      },
    })).rejects.toMatchObject({ code: "upstream" });
  });
});
