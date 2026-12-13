import { describe, expect, it } from "vitest";
import { bestTopic, fromMaterial, isTopicAsk, words } from "./agent/fromMaterial.js";

const topic = (id: string, name: string, key_points: string[], extra: Record<string, unknown> = {}) => ({ id, name, chapter: "", probability: 0.8, tier: "very_likely", score: 1, signals: {}, times_asked: 2, exams_seen: 2, last_asked: null, emphasis_evidence: [], key_points, why: "اتسأل في آخر امتحانين", likely_question_forms: ["علل: ..."], ...extra });
const a = { topics: [
  topic("t1", "قانون أوم", ["الجهد = التيار × المقاومة", "المقاومة بتزيد مع الطول"]),
  topic("t2", "الحث الكهرومغناطيسي", ["قاعدة لنز", "قانون فاراداي"]),
] } as never;

describe("fromMaterial", () => {
  it("normalises Arabic", () => expect(words("الإحتمالِيّة والمقاومة")).toEqual(["احتماليه", "والمقاومه"]));
  it("answers from the matching topic only", () => {
    const r = fromMaterial(a, "اشرحلي قانون أوم والمقاومة", "ar")!;
    expect(r).toContain("قانون أوم");
    expect(r).toContain("الجهد = التيار × المقاومة");
    expect(r).not.toContain("قاعدة لنز");
  });
  it("returns null when nothing in the files matches", () => expect(fromMaterial(a, "إيه عاصمة فرنسا؟", "ar")).toBeNull());
});

describe("bestTopic (مخ المادة)", () => {
  it("finds the topic a short question names, and treats it as a whole-topic ask", () => {
    const q = "اشرحلي " + a.topics[0].name;
    const hit = bestTopic(a as never, q);
    expect(hit?.topic.id).toBe(a.topics[0].id);
    expect(isTopicAsk(q, hit)).toBe(true);
  });
  it("a long detailed question is not a whole-topic ask; an unrelated one has no topic", () => {
    const long = `${a.topics[0].name} ليه بيحصل كده لما نزود الحاجة دي في المسألة رقم خمسة بالظبط يا مستر`;
    expect(isTopicAsk(long, bestTopic(a as never, long))).toBe(false);
    expect(bestTopic(a as never, "مين كسب ماتش امبارح")).toBeNull();
  });
});
