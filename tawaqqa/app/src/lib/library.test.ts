import { describe, expect, it } from "vitest";
import { buildLibrary, carryOver, currentVersions, existingSubject, priorHints, subjectKey } from "./library";
import type { RankedTopic, SavedAnalysis } from "./types";

const topic = (id: string, name = id, p = 0.7): RankedTopic => ({
  id, name, chapter: "", probability: p, tier: "likely", score: p,
  signals: { frequency: 0, marks_share: 0.5, recency: 0, emphasis: 0, coverage: 0, gap_bonus: 0 },
  times_asked: 0, exams_seen: 0, last_asked: null, emphasis_evidence: [], key_points: [], why: "", likely_question_forms: [],
});
const item = (id: string, subject: string, created: string, over: Partial<SavedAnalysis> = {}, extra: Record<string, unknown> = {}): SavedAnalysis => ({
  result: { id, created_at: created, meta: { level: "university", track: "", subject, teacher: "", examDate: "", lang: "ar", hints: "", file_count: 1 },
    course_title: subject, confidence: "medium", confidence_reason: "", examiner_style: { summary: "", type_mix: [], typical_question_count: null, typical_duration_minutes: null, repeats_questions: false },
    topics: [topic(`${id}-1`, "قانون نيوتن"), topic(`${id}-2`, "الشغل والطاقة")], mock_exam: { title: "", duration_minutes: 60, instructions: "", questions: [] }, last_night_summary: [], disclaimer: "", ...extra } as SavedAnalysis["result"],
  mastery: {}, done: {}, examDate: "", ...over,
});

describe("📚 one subject, one place", () => {
  it("spellings of the same subject share a key", () => {
    expect(subjectKey("الفيزياء")).toBe(subjectKey("فيزياء "));
    expect(subjectKey("فيزيا")).toBe(subjectKey("الفيزياء"));
    expect(subjectKey("Anatomy")).toBe(subjectKey(" anatomy!"));
    expect(subjectKey("كيمياء")).not.toBe(subjectKey("فيزياء"));
  });
  it("groups uploads, newest is the current version, older ones stay on the shelf", () => {
    const old = item("a", "فيزياء", "2026-11-01", {}, { examPapers: [{ label: "2023", questions: [{ summary: "", topic_ids: [], type: "mcq", marks: 1, answer: "x" }], withoutPaper: [] }] });
    const neu = item("b", "الفيزياء", "2026-11-20", {}, { examPapers: [{ label: "2024", questions: [], withoutPaper: [] }, { label: "2023", questions: [], withoutPaper: [] }], detectedFiles: [{ name: "lec3.pdf", kind: "lecture", title: "المحاضرة 3" }, { name: "book.pdf", kind: "book", title: "الكتاب" }] });
    const chem = item("c", "كيمياء", "2026-11-10");
    const lib = buildLibrary([neu, chem, old]);
    expect(lib).toHaveLength(2);
    const phy = lib.find((s) => s.main.result.id === "b")!;
    expect(phy.versions.map((v) => v.result.id)).toEqual(["b", "a"]);
    expect(phy.papers.map((p) => p.label)).toEqual(["2024", "2023"]);
    expect(phy.lectures.map((l) => [l.n, l.title])).toEqual([[1, "المحاضرة 3"]]);
    expect(phy.files.map((f) => f.title)).toEqual(["الكتاب"]);
    expect(currentVersions([neu, chem, old]).map((x) => x.result.id)).toEqual(["b", "c"]);
    expect(existingSubject([neu, chem, old], "فيزيا")?.main.result.id).toBe("b");
    expect(existingSubject([neu], "أحياء")).toBeNull();
  });
  it("orders subjects by today's priority: closest exam with the biggest gap first", () => {
    const soon = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
    const later = new Date(Date.now() + 40 * 86_400_000).toISOString().slice(0, 10);
    const lib = buildLibrary([item("x", "تاريخ", "2026-11-01", { examDate: later }), item("y", "جغرافيا", "2026-11-02", { examDate: soon })]);
    expect(lib[0].name).toBe("جغرافيا");
    expect(lib[0].days).toBe(3);
  });
  it("progress moves to the new version: mastery by lesson name, lectures, goal, doctor's points", () => {
    const prev = item("a", "فيزياء", "2026-11-01", { mastery: { "a-1": 2, "a-2": 1 }, examDate: "2026-12-30" });
    prev.extras = { goal: { target: 85, setAt: "" }, lectures: [{ id: "L1", created_at: "", notes: { title: "محاضرة 1", summary: "" } }], doctorSaid: [{ key: "k", topicId: "a-1", point: "مهم", quotes: [], count: 1, last: "" }] } as never;
    const next = item("b", "فيزياء", "2026-11-20");
    const out = carryOver(prev, next);
    expect(out.mastery).toEqual({ "b-1": 2, "b-2": 1 });
    expect(out.examDate).toBe("2026-12-30");
    expect(out.extras?.goal?.target).toBe(85);
    expect(out.extras?.lectures?.map((l) => l.id)).toEqual(["L1"]);
    expect(out.extras?.doctorSaid?.[0].topicId).toBe("b-1");
  });
  it("the new analysis is told what the subject already covers", () => {
    const h = priorHints(item("a", "فيزياء", ""), "هدف الطالب: 90%");
    expect(h).toContain("هدف الطالب: 90%");
    expect(h).toContain("قانون نيوتن; الشغل والطاقة");
    expect(h.length).toBeLessThan(4000);
  });
});
