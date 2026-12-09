import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { officeKind, officeText, xmlParagraphs } from "./office";

const slide = (lines: string[]) => `<p:sld><p:cSld><p:spTree>${lines.map((l) => `<a:p><a:r><a:t>${l}</a:t></a:r></a:p>`).join("")}</p:spTree></p:cSld></p:sld>`;

describe("Word / PowerPoint → text", () => {
  it("knows the kinds, including old formats it can't read", () => {
    expect(officeKind({ name: "Lec 3.PPTX", type: "" })).toBe("pptx");
    expect(officeKind({ name: "ملزمة.docx", type: "" })).toBe("docx");
    expect(officeKind({ name: "old.ppt", type: "" })).toBe("legacy");
    expect(officeKind({ name: "a.pdf", type: "application/pdf" })).toBeNull();
  });

  it("reads slides in number order (10 after 2) with the lecturer's notes", () => {
    const zip = zipSync({
      "ppt/slides/slide10.xml": strToU8(slide(["الخلاصة: قانون العرض والطلب"])),
      "ppt/slides/slide2.xml": strToU8(slide(["المرونة السعرية للطلب", "Elasticity = %ΔQ / %ΔP"])),
      "ppt/notesSlides/notesSlide2.xml": strToU8(`<a:p><a:r><a:t>ده هييجي في الامتحان أكيد</a:t></a:r></a:p><a:p><a:r><a:t>2</a:t></a:r></a:p>`),
      "ppt/media/image1.png": new Uint8Array([1, 2, 3]),
    });
    const t = officeText(zip, "pptx");
    expect(t.indexOf("شريحة 2")).toBeLessThan(t.indexOf("شريحة 10"));
    expect(t).toContain("Elasticity = %ΔQ / %ΔP");
    expect(t).toContain("(ملاحظات المحاضر)\nده هييجي في الامتحان أكيد");
  });

  it("reads Word paragraphs, entities and split runs", () => {
    const xml = `<w:document><w:body><w:p><w:r><w:t>الفصل </w:t></w:r><w:r><w:t xml:space="preserve">الأول &amp; التاني</w:t></w:r></w:p><w:p><w:r><w:t>R &lt; 5Ω</w:t></w:r></w:p></w:body></w:document>`;
    expect(xmlParagraphs(xml, "w")).toEqual(["الفصل الأول & التاني", "R < 5Ω"]);
    const zip = zipSync({ "word/document.xml": strToU8(xml.replace("R &lt; 5Ω", "R &lt; 5Ω — قانون أوم والمقاومة النوعية وتوصيل المقاومات على التوالي والتوازي")) });
    expect(officeText(zip, "docx")).toContain("قانون أوم");
  });

  it("slides that are only pictures → office_empty (we say: save it as PDF)", () => {
    const zip = zipSync({ "ppt/slides/slide1.xml": strToU8(slide([])), "ppt/media/a.png": new Uint8Array([1]) });
    expect(() => officeText(zip, "pptx")).toThrow("office_empty");
    expect(() => officeText(new Uint8Array([1, 2, 3]), "docx")).toThrow("office_broken");
  });
});
