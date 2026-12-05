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

describe("file detection and solved past papers", () => {
  it("returns what each file is and a model answer for every past question", async () => {
    const { analyze } = await import("./engine.js");
    const meta = { level: "thanaweya", track: "علمي", subject: "فيزياء", teacher: "", examDate: "", lang: "ar", university_id: "", faculty_id: "", hints: "", files: [{ kind: "past_exam", label: "2023" }, { kind: "lecture", label: "" }] } as never;
    const files = [{ originalname: "exam-2023.pdf" }, { originalname: "lec1.pdf" }] as never;
    const r = await analyze(files, meta, undefined, { demo: true });
    expect(r.detectedFiles).toEqual([{ name: "exam-2023.pdf", kind: "past_exam", title: "2023" }, { name: "lec1.pdf", kind: "lecture", title: "lecture" }]);
    expect(r.examPapers?.length).toBeGreaterThan(0);
    expect(r.examPapers!.every((p) => p.questions.every((q) => q.answer && q.text))).toBe(true);
  });
});

describe("fast analysis helpers", () => {
  it("soft() falls back when a step is late or fails, and passes results through", async () => {
    const { soft } = await import("./engine.js");
    expect(await soft(Promise.resolve(1), 1000, 0)).toBe(1);
    expect(await soft(new Promise<number>((r) => setTimeout(() => r(1), 200)), 20, 0)).toBe(0);
    expect(await soft(Promise.reject(new Error("x")), 1000, 7)).toBe(7);
  });
});
