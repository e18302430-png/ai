import { expect, it } from "vitest";
import { searchChapters } from "./chapterSearch";
const chapter = { title: "احتمالات", pages: "4–8", summary: "تجربة بشرط محدد", key_points: [],
  terms: [{ term: "الاحتمال الشرطي", meaning: "احتمال حدث عند معرفة حدث آخر" }], likely_questions: [], linked_topics: [] };
it("finds a sourced passage for an Arabic question and leaves unmatched searches empty", () => {
  const result = searchChapters([chapter], "ما هو الاحتمال الشرطي؟");
  expect(result[0]).toMatchObject({ index: 0, score: 2, chapter: { pages: "4–8" } });
  expect(result[0].snippet).toContain("الاحتمال الشرطي");
  expect(searchChapters([chapter], "التكاثر")).toEqual([]);
});
