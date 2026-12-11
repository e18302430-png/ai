import { describe, expect, it } from "vitest";
import { fairClip } from "./ai-chain.js";

describe("long uploads keep every file", () => {
  it("a past exam at the end survives the cut", () => {
    const big = `<document title="book.pdf">\n${"ك".repeat(150_000)}\n</document>`;
    const exam = `<document title="exam-2024.pdf">\nسؤال 1: اشرح الحث الكهرومغناطيسي\n</document>`;
    const out = fairClip(`${big}\n\n${exam}`, 90_000)!;
    expect(out.length).toBeLessThanOrEqual(90_000);
    expect(out).toContain("exam-2024.pdf");
    expect(out).toContain("الحث الكهرومغناطيسي");
  });
  it("one file: not its job", () => {
    expect(fairClip("x".repeat(100), 50)).toBeNull();
  });
});
