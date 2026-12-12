import { describe, expect, it } from "vitest";
import { keyConflict, namedOption, normOption } from "./mcqCheck.js";

const opts = ["يزداد", "يقل", "لا يتغير", "ينعدم"];

describe("«الشرح لازم يوافق الإجابة»", () => {
  it("reads the option an explanation names as correct", () => {
    expect(namedOption("الإجابة الصحيحة هي (ب) لأن زيادة الضغط…")).toBe(1);
    expect(namedOption("الاختيار ج: لأن …")).toBe(2);
    expect(namedOption("The correct answer is (C) because …")).toBe(2);
    expect(namedOption("The answer is B.")).toBe(1);
    // Not an option letter: words that start with a letter, or a lowercase English article.
    expect(namedOption("الإجابة هي أن الاتزان ديناميكي")).toBeNull();
    expect(namedOption("الاختيار بين البدائل صعب")).toBeNull();
    expect(namedOption("the answer is a mixture of gases")).toBeNull();
  });
  it("normalises labels and diacritics", () => {
    expect(normOption("(ب) يَقِلُّ.")).toBe(normOption("يقل"));
    expect(normOption("2.5 mol")).not.toBe(normOption("3.5 mol"));
  });
  it("flags an explanation or answer that points at another option", () => {
    expect(keyConflict({ options: opts, correct: 0, explanation: "الإجابة الصحيحة هي ب لأن الاتزان ينزاح…" })).toBe(true);
    expect(keyConflict({ options: opts, correct: 0, answer: "يقل" })).toBe(true);
    expect(keyConflict({ options: opts, correct: 1, answer: "ب) يقل", explanation: "الإجابة الصحيحة هي ب" })).toBe(false);
  });
  it("never flags when the evidence is unclear", () => {
    expect(keyConflict({ options: opts, correct: 2, explanation: "لأن العامل الحفاز يسرّع التفاعلين بنفس القدر." })).toBe(false);
    expect(keyConflict({ options: opts, correct: 2, answer: "العامل الحفاز لا يغير موضع الاتزان" })).toBe(false);
    expect(keyConflict({ options: opts, correct: null, explanation: "الإجابة ب" })).toBe(false);
  });
});
