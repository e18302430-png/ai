import { describe, expect, it } from "vitest";
import { mergeParts, splitParts } from "./partRead.js";

const style = { summary: "", type_mix: [], typical_question_count: null, typical_duration_minutes: null, repeats_questions: false };
const topic = (id: string, name: string, coverage = 0.5, kp: string[] = []) => ({ id, name, chapter: "", coverage, emphasis: 0.5, emphasis_evidence: [], key_points: kp });
const ex = (topics: ReturnType<typeof topic>[], past_exams: { label: string; order: number; questions: { summary: string; topic_ids: string[]; type: "mcq"; bloom: "remember"; marks: null; text: string }[] }[] = [], lang: "ar" | "en" | "mixed" = "ar") =>
  ({ course_title: "فيزياء", detected_language: lang, topics, past_exams, files: [], examiner_style: style });

describe("splitParts", () => {
  it("keeps short text whole", () => {
    expect(splitParts("درس قصير", 100)).toEqual(["درس قصير"]);
  });

  it("cuts at lesson headings and never exceeds the size", () => {
    const lesson = (n: number) => `الدرس ${n}: موضوع\n${"جملة عن الموضوع. ".repeat(40)}`;
    const text = [1, 2, 3, 4, 5].map(lesson).join("\n");
    const parts = splitParts(text, 1500);
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(1500);
    // Nothing lost, every lesson heading starts a part's block.
    expect(parts.join("").replace(/\s/g, "").length).toBe(text.replace(/\s/g, "").length);
    expect(parts[0].startsWith("الدرس 1")).toBe(true);
  });

  it("splits one giant line without losing characters", () => {
    const line = "x".repeat(5000);
    const parts = splitParts(line, 1000);
    expect(parts.join("")).toBe(line);
    expect(Math.max(...parts.map((p) => p.length))).toBeLessThanOrEqual(1000);
  });
});

describe("mergeParts", () => {
  it("joins same-named topics across parts (spelling-normalised) and renumbers ids", () => {
    const a = ex([topic("t1", "قانون أوم", 0.6, ["V = IR"]), topic("t2", "المقاومة", 0.4)]);
    const b = ex([topic("t1", "قانون اوم", 0.3, ["I = V/R"]), topic("t2", "الكهربية الساكنة", 0.7)]);
    const m = mergeParts([a, b]);
    expect(m.topics.map((t) => t.name)).toEqual(["قانون أوم", "المقاومة", "الكهربية الساكنة"]);
    expect(m.topics.map((t) => t.id)).toEqual(["t1", "t2", "t3"]);
    expect(m.topics[0].key_points).toEqual(["V = IR", "I = V/R"]);
    const sum = m.topics.reduce((n, t) => n + t.coverage, 0);
    expect(sum).toBeCloseTo(1, 5);
    expect(m.topics[0].coverage).toBeCloseTo(0.9 / 2, 5);
  });

  it("keeps exam questions pointing at the right merged topic", () => {
    const a = ex([topic("t1", "قانون أوم", 1)]);
    const b = ex([topic("t1", "الكهربية الساكنة", 1)]);
    // The exam part was given the merged ids (t1 = أوم, t2 = الساكنة) and added one new topic «x1».
    const exam = ex([topic("t2", "الكهربية الساكنة", 0), topic("x1", "المغناطيسية", 0)], [{ label: "2024", order: 0, questions: [
      { summary: "احسب الجهد", topic_ids: ["t1"], type: "mcq", bloom: "remember", marks: null, text: "..." },
      { summary: "شحنة", topic_ids: ["t2", "x1"], type: "mcq", bloom: "remember", marks: null, text: "..." },
      { summary: "؟", topic_ids: ["zz"], type: "mcq", bloom: "remember", marks: null, text: "..." },
    ] }]);
    const m = mergeParts([a, b], [exam]);
    const id = (name: string) => m.topics.find((t) => t.name === name)!.id;
    expect(m.past_exams[0].questions[0].topic_ids).toEqual([id("قانون أوم")]);
    expect(m.past_exams[0].questions[1].topic_ids).toEqual([id("الكهربية الساكنة"), id("المغناطيسية")]);
    expect(m.past_exams[0].questions[2].topic_ids).toEqual([]);
    // Coverage comes from the material only (the exam-only topic adds none).
    expect(m.topics.find((t) => t.name === "المغناطيسية")!.coverage).toBe(0);
  });

  it("an exam-only reading still works (no material parts)", () => {
    const exam = ex([topic("t1", "حركة", 0)], [{ label: "2023", order: 0, questions: [{ summary: "س", topic_ids: ["t1"], type: "mcq", bloom: "remember", marks: null, text: "س" }] }], "en");
    const m = mergeParts([], [exam]);
    expect(m.topics).toHaveLength(1);
    expect(m.detected_language).toBe("en");
    expect(m.past_exams[0].questions[0].topic_ids).toEqual(["t1"]);
  });
});
