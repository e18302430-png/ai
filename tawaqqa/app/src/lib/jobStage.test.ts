import { describe, expect, it } from "vitest";
import { stageView } from "./jobStage";

describe("«⏳ مراحل التحليل الحقيقية»", () => {
  it("knows nothing → null (the calm default wording stays)", () => {
    expect(stageView(null, true)).toBeNull();
    expect(stageView({ stage: null }, true)).toBeNull();
  });
  it("first part ready: real topics, the part counter, no fake ranking", () => {
    const v = stageView({ stage: "first_part", part: 1, parts: 6, topics: ["الكهربية", "المغناطيسية"] }, true)!;
    expect(v.labels[v.index]).toBe("✅ أول جزء اتقرا — مواضيعه ظاهرة تحت");
    expect(v.detail).toBe("قرينا 1 من 6 أجزاء");
    expect(v.topics.every((t) => t.weight === 0.6)).toBe(true);
    expect(v.topicsNote).toBe("مواضيع لقيناها لحد دلوقتي");
  });
  it("exercises: topics are ranked, no part counter", () => {
    const v = stageView({ stage: "exercises", topics: ["أ", "ب", "ج"] }, true)!;
    expect(v.index).toBe(4);
    expect(v.detail).toBeNull();
    expect(v.topics[0].weight).toBeGreaterThan(v.topics[2].weight);
  });
  it("queued / failed are reported as such", () => {
    expect(stageView({ stage: "queued" }, true)!.ended).toBe("queued");
    expect(stageView({ stage: "failed" }, false)!.ended).toBe("failed");
  });
});

describe("🔁 retry wording", () => {
  it("a queued retry says it continues", () => {
    const v = stageView({ stage: "received", attempt: 2 }, true)!;
    expect(v.detail).toContain("المحاولة رقم 2");
    expect(stageView({ stage: "received", attempt: 1 }, true)!.detail).toBeNull();
  });
});
