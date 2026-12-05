import { describe, expect, it } from "vitest";
import { attachLecture, boostOf, buildDoctorSaid, matchTopic } from "./doctorSaid";
import type { LectureResult, SavedAnalysis } from "./types";

const topics = [
  { id: "t1", name: "قانون أوم" },
  { id: "t2", name: "الحث الكهرومغناطيسي" },
  { id: "t3", name: "Cardiac cycle" },
];
const lec = (id: string, at: string, emphasis: LectureResult["notes"]["emphasis"]) =>
  ({ id, created_at: at, notes: { title: `محاضرة ${id}`, summary: "", key_points: [], emphasis, terms: [], examples: [], assignments: [], likely_questions: [], unclear: [] } }) as LectureResult & { id: string; created_at: string };

describe("doctorSaid", () => {
  it("matches a moment to a topic by its words", () => {
    expect(matchTopic("الدكتور قال قانون أوم مهم جدا", topics)).toBe("t1");
    expect(matchTopic("the cardiac cycle phases", topics)).toBe("t3");
    expect(matchTopic("حاجة ملهاش علاقة خالص", topics)).toBeNull();
  });
  it("merges the same topic across lectures and counts it", () => {
    const ds = buildDoctorSaid([
      lec("1", "2026-11-01", [{ time: "10:00", quote: "ده هييجي", point: "قانون أوم", topic_id: "t1" }]),
      lec("2", "2026-11-08", [{ time: "05:00", quote: "تاني: أوم مهم", point: "تطبيقات قانون أوم" }, { time: "07:00", quote: "اكتبوا دي", point: "حاجة عامة" }]),
    ], topics);
    expect(ds[0]).toMatchObject({ topicId: "t1", count: 2, last: "2026-11-08" });
    expect(ds[0].quotes[0].quote).toBe("تاني: أوم مهم");
    expect(ds.find((d) => d.topicId === null)?.point).toBe("حاجة عامة");
  });
  it("ignores a topic_id the subject doesn't have", () => {
    const ds = buildDoctorSaid([lec("1", "2026-11-01", [{ time: "", quote: "x", point: "غريب", topic_id: "nope" }])], topics);
    expect(ds[0].topicId).toBeNull();
  });
  it("caps the boost", () => {
    expect(boostOf(null)).toBe(0);
    expect(boostOf({ count: 9 } as never)).toBeCloseTo(0.45);
  });
  it("attaches a lecture, trims the transcript and rebuilds the index", () => {
    const item = { result: { topics: topics.map((t) => ({ ...t })) }, mastery: {}, done: {} } as unknown as SavedAnalysis;
    const r: LectureResult = { ...lec("x", "", [{ time: "1:00", quote: "مهم", point: "الحث الكهرومغناطيسي" }]), transcript: { text: "", language: "ar", duration: 1, segments: Array.from({ length: 900 }, (_, i) => ({ start: i, end: i + 1, text: "." })) } };
    const out = attachLecture(item, r);
    expect(out.found).toBe(1);
    expect(out.item.extras!.lectures![0].transcript!.segments).toHaveLength(600);
    expect(out.item.extras!.doctorSaid![0].topicId).toBe("t2");
  });
});
