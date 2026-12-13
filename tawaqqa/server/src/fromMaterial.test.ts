import { describe, expect, it } from "vitest";
import { fromMaterial, words } from "./agent/fromMaterial.js";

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
