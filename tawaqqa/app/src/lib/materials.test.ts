import { describe, expect, it } from "vitest";
import { bookPlan, classify, pagesLabel, fileKindOf, guessSubject, selectionProblem, type Material } from "./materials";

const MB = 1024 * 1024;
const f = (name: string, size = 2 * MB, type = name.endsWith(".pdf") ? "application/pdf" : "image/jpeg") => ({ name, size, type });

describe("recognising uploaded materials", () => {
  it("treats a long or heavy PDF as a whole book", () => {
    expect(classify(f("physics.pdf", 30 * MB), 480)).toBe("book");
    expect(classify(f("physics.pdf", 4 * MB), 420)).toBe("book");
    expect(classify(f("كتاب الكيمياء.pdf", 6 * MB), 90)).toBe("book");
  });

  it("recognises past exams, lectures, notes and photos from the name and type", () => {
    expect(classify(f("امتحان 2024.pdf"), 6)).toBe("exam");
    expect(classify(f("Final_exam_2023.pdf"), 4)).toBe("exam");
    expect(classify(f("Lecture 5 - circuits.pdf"), 30)).toBe("lecture");
    expect(classify(f("ملزمة الباب الأول.pdf"), 40)).toBe("notes");
    expect(classify(f("IMG_2041.jpg"), null)).toBe("photo");
    expect(fileKindOf("exam")).toBe("past_exam");
    expect(fileKindOf("photo")).toBe("notes");
  });

  it("guesses a readable subject from the file name, or nothing", () => {
    expect(guessSubject("Physics_ch3-final.pdf")).toBe("Physics ch3");
    expect(guessSubject("ملزمة_الأحياء.pdf")).toBe("الأحياء");
    expect(guessSubject("Physics_notes.pdf")).toBe("Physics");
    // Phone, WhatsApp and scanner names are not subjects (they used to become «WA», «Screenshot», «12 03 at 10 22 11»).
    for (const n of ["IMG-20261212-WA0003.jpg", "Screenshot_20261203-101010_WhatsApp.jpg", "Screenshot 2026-12-03 at 10.22.11.png", "CamScanner 12-03-2026 10.22.pdf", "Document 3.pdf", "Untitled.pdf", "download (1).pdf", "WhatsApp Image 2026-12-03 at 10.22.11.jpeg", "صورة واتساب بتاريخ 2026-12-03.jpg", "New Doc 2026-12-03 10.22.pdf"]) {
      expect(guessSubject(n), n).toBe("");
    }
    expect(guessSubject("lec 3 anatomy.pdf")).toBe("anatomy");
    expect(guessSubject("CamScanner فيزياء.pdf")).toBe("فيزياء");
    // Course numbers stay: «Calculus 2» is not «Calculus».
    expect(guessSubject("Calculus 2.pdf")).toBe("Calculus 2");
    expect(guessSubject("محاسبة 2.pdf")).toBe("محاسبة 2");
    expect(guessSubject("IMG_20241102.jpg")).toBe("");
  });

  it("writes page counts the way Arabic does", () => {
    expect(pagesLabel(1, true)).toBe("صفحة واحدة");
    expect(pagesLabel(4, true)).toBe("4 صفحات");
    expect(pagesLabel(22, true)).toBe("22 صفحة");
  });

  it("plans a 500-page book as a few ranges read three at a time", () => {
    const p = bookPlan(500, 40 * MB); // ~80 KB a page → 120-page ranges
    expect(p.size).toBe(120);
    expect(p.ranges).toBe(5);
    expect(p.rounds).toBe(2);
    const heavy = bookPlan(200, 50 * MB); // ~256 KB a page (scans) → ranges sized to ~17 MB
    expect(heavy.size).toBeLessThan(120);
    expect(heavy.rounds).toBeLessThanOrEqual(Math.ceil(heavy.ranges / 3));
  });

  it("explains why a selection can't start yet", () => {
    const m = (kind: Material["kind"], size = 2 * MB): Material => ({ key: kind + size, file: new File([""], "x.pdf"), kind, pages: null });
    expect(selectionProblem([], true, true)).toContain("ارفع");
    expect(selectionProblem([m("book"), m("exam")], true, true)).toContain("لوحده");
    expect(selectionProblem([m("book")], false, true)).toContain("تسجيل دخول");
    expect(selectionProblem([m("book")], true, true)).toBeNull();
    expect(selectionProblem([m("exam"), m("photo")], false, true)).toBeNull();
  });

  it("stops more than 20 files for one subject before uploading, but allows 20 per subject across subjects", () => {
    const f = (i: number, g: string): Material => ({ key: g + i, file: new File([""], `${g}${i}.jpg`), kind: "photo", pages: null });
    const one = Array.from({ length: 21 }, (_, i) => f(i, "a"));
    expect(selectionProblem(one, true, true)).toContain("الحد 20");
    const two = [...Array.from({ length: 20 }, (_, i) => f(i, "a")), ...Array.from({ length: 20 }, (_, i) => f(i, "b"))];
    expect(selectionProblem(two, true, true, (m) => m.key[0])).toBeNull();
  });
});
