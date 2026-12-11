import { describe, expect, it } from "vitest";
import { pickWeekly, weekOf } from "./weeklyExam.js";

const q = (n: number, tag: string) => ({ n, topic_id: "t", type: "mcq" as const, prompt: `سؤال ${tag} رقم ${n}`, options: ["أ", "ب", "ج"], correct_option: 1, model_answer: "ب", marks: 1 });
const qs = (tag: string, k = 8) => Array.from({ length: k }, (_, i) => q(i + 1, tag));

describe("weekly exam", () => {
  it("starts each cycle on Thursday (Cairo)", () => {
    expect(weekOf(new Date("2026-12-10T10:00:00Z"))).toBe("2026-12-10"); // Thursday
    expect(weekOf(new Date("2026-12-16T10:00:00Z"))).toBe("2026-12-10"); // next Wednesday
    expect(weekOf(new Date("2026-12-17T10:00:00Z"))).toBe("2026-12-17");
  });
  it("needs 2 students per subject and mixes their questions into 10", () => {
    const rows = [
      { user_id: "u1", subject: "الأحياء", level: "thanaweya", questions: qs("a") },
      { user_id: "u2", subject: "أحياء", level: "thanaweya", questions: qs("b") },
      { user_id: "u3", subject: "كيمياء", level: "thanaweya", questions: qs("c") },
    ];
    const w = pickWeekly(rows, "2026-12-10");
    expect(w).toHaveLength(1);
    expect(w[0].questions).toHaveLength(10);
    const tags = new Set(w[0].questions.map((x) => x.prompt.split(" ")[1]));
    expect(tags).toEqual(new Set(["a", "b"]));
    expect(pickWeekly(rows, "2026-12-10")[0].questions.map((x) => x.prompt)).toEqual(w[0].questions.map((x) => x.prompt));
  });
});
