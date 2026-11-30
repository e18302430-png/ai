import { describe, expect, it } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { extractPages, pdfPageCount, planParts } from "./books.js";

async function book(pages: number) {
  const d = await PDFDocument.create();
  const f = await d.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) d.addPage([300, 400]).drawText(`Page ${i}`, { x: 40, y: 200, font: f, size: 18 });
  return Buffer.from(await d.save());
}

describe("whole-book split", () => {
  it("plans few large parts covering every page exactly once", async () => {
    const buf = await book(300);
    expect(await pdfPageCount(buf)).toBe(300);
    const parts = planParts(300, buf.length);
    expect(parts[0].from).toBe(1);
    expect(parts[parts.length - 1].to).toBe(300);
    for (let i = 1; i < parts.length; i++) expect(parts[i].from).toBe(parts[i - 1].to + 1);
    expect(parts.length).toBeLessThanOrEqual(3); // small text pages → ≤120 pages per part
  });
  it("heavy scanned pages get smaller parts (bytes-bound)", () => {
    const parts = planParts(400, 48 * 1024 * 1024); // ~120 KB/page
    expect(parts.length).toBeGreaterThan(2);
    expect(parts.every((p) => p.to - p.from + 1 <= 120)).toBe(true);
  });
  it("extracts the exact page range", async () => {
    const buf = await book(50);
    const slice = await extractPages(buf, 11, 20);
    expect(await pdfPageCount(slice)).toBe(10);
  });
});
