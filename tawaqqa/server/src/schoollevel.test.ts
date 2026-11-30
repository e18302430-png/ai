import { describe, expect, it } from "vitest";
import { schoolLevel } from "./prompts.js";
describe("schoolLevel", () => {
  it("names the real system and grade", () => {
    expect(schoolLevel("thanaweya", "الصف الثاني — البكالوريا المصرية")).toMatch(/Baccalaureate.*2nd/);
    expect(schoolLevel("thanaweya", "الثانوية الأزهرية — الصف الأول")).toMatch(/Azhar.*1st/);
    expect(schoolLevel("thanaweya", "الصف الثالث — علمي علوم")).toMatch(/Thanaweya Amma.*3rd/);
    expect(schoolLevel("university", "طب")).toBe("University");
  });
});
