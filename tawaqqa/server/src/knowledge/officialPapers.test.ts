import { describe, expect, it } from "vitest";
import { OFFICIAL_PAPERS, officialPapersText } from "./officialPapers.js";

describe("official papers (link-only)", () => {
  it("only official Ministry links, Thanaweya/Bac, no Azhar in this phase", () => {
    for (const p of OFFICIAL_PAPERS) expect(p.url).toMatch(/^https:\/\/moe\.gov\.eg\//);
    expect(OFFICIAL_PAPERS.some((p) => /أزهر/.test(p.who))).toBe(false);
  });
  it("never hints at leaks or guaranteed questions", () => {
    expect(officialPapersText()).not.toMatch(/مسرب|تسريب|مضمون|هييجي/);
    expect(officialPapersText()).toContain("moe.gov.eg");
  });
});
