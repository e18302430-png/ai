import { describe, expect, it } from "vitest";
import { buildTwin } from "./twin.js";

describe("Ch.8 student twin", () => {
  const now = new Date("2026-12-14T10:00:00Z");
  const row = (o: Partial<Parameters<typeof buildTwin>[0][number]>) => ({ id: "a1", subject: "فيزياء", exam_date: null, created_at: "2026-12-01", topics: [], mastery: {}, mistakes: [], ...o });
  it("newest analysis per subject, readiness weighted by likelihood, weakest likeliest topics, soonest exam first", () => {
    const t = [{ id: "t1", name: "أوم", probability: 0.9 }, { id: "t2", name: "كيرشوف", probability: 0.5 }, { id: "t3", name: "مكثف", probability: 0.1 }];
    const tw = buildTwin([
      row({ id: "old", created_at: "2026-11-01", topics: t, mastery: {} }),
      row({ id: "new", topics: t, mastery: { t1: 2, t2: 1 }, exam_date: "2026-12-20", mistakes: [{ topicId: "t2", box: 0 }, { topicId: "t1", box: 4 }] }),
      row({ id: "c1", subject: "كيمياء", topics: [{ id: "x", name: "الأكسدة", probability: 0.6 }], exam_date: "2026-12-16" }),
    ], now);
    expect(tw.subjects.map((s) => s.analysisId)).toEqual(["c1", "new"]);
    const p = tw.subjects[1];
    expect(p.counts).toEqual({ new: 1, learning: 1, mastered: 1 });
    expect(p.weakest).toEqual(["كيرشوف", "مكثف"]);
    expect(p.readiness).toBe(Math.round(((0.9 + 0.25) / 1.5) * 100));
    expect(p.openMistakes).toBe(1);
    expect(tw.nextExam).toEqual({ subject: "كيمياء", days: 2 });
    expect(tw.total).toEqual({ topics: 4, mastered: 1, openMistakes: 1 });
  });
  it("empty and odd data never throw", () => {
    expect(buildTwin([], now)).toEqual({ subjects: [], total: { topics: 0, mastered: 0, openMistakes: 0 }, nextExam: null });
    expect(buildTwin([row({ topics: null, mastery: null, mistakes: null, exam_date: "2020-01-01" })], now).subjects[0]).toMatchObject({ readiness: 0, examInDays: null });
  });
});
