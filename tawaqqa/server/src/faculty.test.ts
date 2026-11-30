import { describe, expect, it } from "vitest";
import { facultyStyle } from "./faculty.js";
import { subjectKey } from "./bank.js";

describe("faculty-aware question style", () => {
  it.each([
    ["university", "تمريض — جامعة القاهرة", "nursing"],
    ["university", "Nursing — Ain Shams University", "nursing"],
    ["university", "طب بشري — جامعة المنصورة", "medicine"],
    ["university", "طب أسنان — جامعة طنطا", "dentistry"],
    ["university", "طب بيطري — جامعة الزقازيق", "veterinary"],
    ["university", "صيدلة — جامعة أسيوط", "pharmacy"],
    ["university", "هندسة — جامعة الإسكندرية", "engineering"],
    ["university", "حاسبات ومعلومات / ذكاء اصطناعي — جامعة بنها", "computing"],
    ["university", "تجارة — جامعة عين شمس", "commerce"],
    ["university", "حقوق — جامعة القاهرة", "law"],
    ["university", "آداب — جامعة حلوان", "humanities"],
    ["thanaweya", "الصف الثالث الثانوي — علمي علوم", "thanaweya"],
    ["thanaweya", "البكالوريا المصرية — الطب وعلوم الحياة", "baccalaureate"],
    ["thanaweya", "الثانوية الأزهرية — الصف الثالث — علمي", "azhar"],
    ["university", "الشريعة والقانون (أزهر) — جامعة الأزهر", "azhar"],
    ["university", "أصول الدين (أزهر) — جامعة الأزهر", "azhar"],
    ["university", "طب بشري — جامعة الأزهر", "medicine"],
    ["university", "هندسة — جامعة الأزهر", "engineering"],
  ])("%s / %s → %s", (level, track, family) => expect(facultyStyle(level, track).family).toBe(family));
});

describe("exam bank subject matching", () => {
  it("normalises Arabic variants", () => {
    expect(subjectKey("الفيزياء")).toBe(subjectKey("فيزياء"));
    expect(subjectKey("الكيمياء العضوية")).toBe(subjectKey("كيميأء عضوية".replace("أ", "ا")));
    expect(subjectKey("Anatomy  I")).toBe("anatomy i");
  });
});
