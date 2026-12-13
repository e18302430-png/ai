import { describe, expect, it } from "vitest";
import { FIRST_CHOICES, FIRST_ASK_QUESTION, firstChoice } from "./firstAsk";

describe("first ask", () => {
  it("has the 8 choices of the directive, in order", () => {
    expect(FIRST_ASK_QUESTION).toBe("إيه أكتر حاجة مضايقاك في المذاكرة دلوقتي؟");
    expect(FIRST_CHOICES.map((c) => c.label)).toEqual([
      "مش عارف أبدأ", "امتحاني قرب", "متراكم عليا المنهج", "بذاكر ومش بفهم",
      "بنسى اللي بذاكره", "عايز أعرف مستوايا", "عايز أراجع مادة", "معايا ملف عايز أذاكره",
    ]);
  });
  it("every choice has a unique id and one known no-AI action", () => {
    expect(new Set(FIRST_CHOICES.map((c) => c.id)).size).toBe(8);
    for (const c of FIRST_CHOICES) expect(["upload", "hours", "focus", "calc", "bank"]).toContain(c.action);
  });
  it("promises nothing about the exam", () => {
    for (const c of FIRST_CHOICES) expect(c.cta).not.toMatch(/مضمون|هييجي|مسرب|تسريب/);
    expect(firstChoice("forget")?.action).toBe("focus");
    expect(firstChoice("nope")).toBeUndefined();
  });
});
