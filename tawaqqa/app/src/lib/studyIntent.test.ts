import { expect, it } from "vitest";
import { interpretStudyGoal } from "./studyIntent";

it("keeps the requested explanation when an exam is mentioned", () => {
  expect(interpretStudyGoal("عندي ميدترم بكرة ومش فاهم الباب التاني", [])).toMatchObject({
    goal: "understand", deadline: "بكرة", lesson: "الباب التاني",
  });
});
it("avoids guessing between similarly named saved courses", () => {
  const courses = [{ id: "1", title: "اقتصاد" }, { id: "2", title: "اقتصاد كلي" }];
  expect(interpretStudyGoal("بطاقات اقتصاد كلي", courses).course).toBeUndefined();
  expect(interpretStudyGoal("مرحبًا", courses).goal).toBeUndefined();
});
