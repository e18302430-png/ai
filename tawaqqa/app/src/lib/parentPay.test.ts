import { expect, it } from "vitest";
import { parentPayText, setParentFacts } from "./paywall";

it("the parent message quotes real study facts and exact payment steps", () => {
  setParentFacts({ subjects: ["محاسبة", "اقتصاد"], topSubject: "محاسبة", topTopics: ["القيود", "الميزانية", "التسويات"], exam: { subject: "محاسبة", days: 8 }, vodafone: "01000000000" });
  const t = parentPayText("ar", "محاسبة", "https://x.test");
  expect(t).toContain("حللت لحد دلوقتي: محاسبة، اقتصاد (2 مواد)");
  expect(t).toContain("القيود · الميزانية · التسويات");
  expect(t).toContain("بعد 8 أيام");
  expect(t).toContain("فودافون كاش على 01000000000 بمبلغ 125 جنيه");
  expect(t).not.toMatch(/مضمون|مسرب|تسريب/);
  const night = parentPayText("ar", "محاسبة", "https://x.test", { egp: 39, name: "باقة ليلة الامتحان" });
  expect(night).toContain("باقة ليلة الامتحان بـ39 جنيه");
  expect(night).toContain("بمبلغ 39 جنيه");
});

it("without facts it stays a short, honest message", () => {
  setParentFacts({ subjects: [], topTopics: [], topSubject: "", exam: null, vodafone: "" });
  const t = parentPayText("ar", "المذاكرة", "https://x.test");
  expect(t).not.toContain("حللت");
  expect(t).not.toContain("فودافون");
  expect(t).toContain("https://x.test");
});
