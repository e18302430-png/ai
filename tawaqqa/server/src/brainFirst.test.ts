import { beforeEach, describe, expect, it, vi } from "vitest";

// «🧠 مخ المادة» in the real tutor turn: memory first (no charge, no AI), the AI only for what's new.
const m = vi.hoisted(() => ({
  store: new Map<string, string>(),
  consume: vi.fn(async () => true),
  tutor: vi.fn(async () => "شرح كامل لقانون أوم: الجهد = التيار × المقاومة، ومثال محلول من ملزمتك."),
}));
const topic = (id: string, name: string) => ({ id, name, chapter: "", probability: 0.8, tier: "very_likely", score: 1, signals: {}, times_asked: 1, exams_seen: 1, last_asked: null, emphasis_evidence: [], key_points: ["نقطة"], why: "", likely_question_forms: [] });
vi.mock("./cloud.js", () => ({
  cloudMode: true,
  admin: { from: () => ({ select: () => ({ eq: () => ({ order: () => ({ limit: async () => ({ data: [{ id: "A1", subject: "فيزياء" }] }) }) }) }) }) },
  loadAnalysis: async () => ({ id: "A1", topics: [topic("t1", "قانون أوم"), topic("t2", "قانون فاراداي")] }),
  doctorSaidFor: async () => [],
  profileOf: async () => null,
  consume: m.consume,
  refund: async () => {},
}));
vi.mock("./agent/aiCache.js", async (orig) => ({
  ...(await orig<typeof import("./agent/aiCache.js")>()),
  cacheGet: async (k: string) => m.store.get(k) ?? null,
  cachePut: async (k: string, v: string) => { m.store.set(k, v); },
}));
vi.mock("./agent/store.js", () => ({ conversationFor: async () => null, history: async () => [], append: async () => {} }));
vi.mock("./agent/materialBrain.js", () => ({ search: async () => [], asContext: () => "", asAnswer: () => "" }));
vi.mock("./learning.js", () => ({ getLearningProfile: async () => null, normalizeLearningKey: (s: string) => s }));
vi.mock("./tutor.js", () => ({ tutorContext: () => "material" }));
vi.mock("./engine.js", async (orig) => ({ ...(await orig<typeof import("./engine.js")>()), tutorAnswer: m.tutor }));

import { academicTurn } from "./agent/orchestrator.js";
import { putPack } from "./agent/brainStudy.js";

const ask = (text: string, style: "explain" | "feynman" = "explain", uid = "u1") => academicTurn({ uid, channel: "website", text, analysisId: "A1", style });

describe("brain-first tutor", () => {
  beforeEach(() => { m.store.clear(); m.consume.mockClear(); m.tutor.mockClear(); });

  it("a topic explained once is answered from memory: no AI call, no charge", async () => {
    const first = await ask("اشرحلي قانون أوم");
    expect(first.ok).toBe(true);
    expect(m.tutor).toHaveBeenCalledTimes(1);
    expect(m.consume).toHaveBeenCalledTimes(1);
    const again = await ask("فهّمني قانون أوم", "explain", "u1");
    expect(again).toMatchObject({ ok: true, cached: true, brain: "memory" });
    expect(m.tutor).toHaveBeenCalledTimes(1);
    expect(m.consume).toHaveBeenCalledTimes(1);
  });

  it("a different topic sharing a word is NOT served the saved lesson", async () => {
    await ask("اشرحلي قانون أوم");
    await ask("اشرحلي قانون فاراداي");
    expect(m.tutor).toHaveBeenCalledTimes(2);
  });

  it("a repeated question is free; a practice request about the topic is not the lesson", async () => {
    await ask("ليه المقاومة بتزيد لما السلك يطول؟");
    await ask("ليه المقاومة بتزيد لما السلك يطول؟");
    expect(m.tutor).toHaveBeenCalledTimes(1);
    await ask("اشرحلي قانون أوم");
    await ask("هات سؤال على قانون أوم");
    expect(m.tutor).toHaveBeenCalledTimes(3);
  });

  it("Feynman / other modes are never answered from memory", async () => {
    await ask("قانون أوم يعني الجهد على المقاومة", "feynman");
    await ask("قانون أوم يعني الجهد على المقاومة", "feynman");
    expect(m.tutor).toHaveBeenCalledTimes(2);
  });

  it("a topic the brain studied after the analysis is taught from the brain: smart board + quiz, no AI, no charge", async () => {
    const a = { id: "A1", topics: [topic("t1", "قانون أوم"), topic("t2", "قانون فاراداي")] } as never;
    await putPack(a, topic("t1", "قانون أوم") as never, "ar", { explain: "الجهد بيساوي التيار في المقاومة.", example: "10 أوم و2 أمبير = 20 فولت", visual: { kind: "steps", title: "", left: "", right: "", rows: [], steps: [], everyday: "", pairs: [], cards: [] }, questions: [{ stem: "س؟", options: ["1", "2", "3", "4"], answer: "1", correct_option: 0, why: "لأن" }] });
    const r = await ask("اشرحلي قانون أوم");
    expect(r).toMatchObject({ ok: true, brain: "memory" });
    expect((r as { reply: string }).reply.startsWith("📋")).toBe(true);
    expect((r as { quiz?: unknown[] }).quiz).toHaveLength(1);
    expect(m.tutor).not.toHaveBeenCalled();
    expect(m.consume).not.toHaveBeenCalled();
  });

  it("the studied pack is served even mid-conversation (history sent by the client)", async () => {
    const a = { id: "A1", topics: [topic("t1", "قانون أوم")] } as never;
    await putPack(a, topic("t1", "قانون أوم") as never, "ar", { explain: "الجهد بيساوي التيار في المقاومة.", example: "", visual: { kind: "steps", title: "", left: "", right: "", rows: [], steps: [], everyday: "", pairs: [], cards: [] }, questions: [] });
    const r = await academicTurn({ uid: "u1", channel: "website", text: "اشرحلي قانون أوم", analysisId: "A1", style: "explain", history: [{ role: "user", content: "سؤال قبل كده" }, { role: "assistant", content: "رد قبل كده" }] } as never);
    expect(r).toMatchObject({ ok: true, brain: "memory" });
    expect(m.tutor).not.toHaveBeenCalled();
    expect(m.consume).not.toHaveBeenCalled();
  });
});
