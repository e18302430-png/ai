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

describe("book edition lineage", () => {
  it("keeps page identities when a new PDF replaces a single middle page", async () => {
    const { fingerprintPages, editionParts } = await import("./books.js");
    const original = await book(3);
    const before = await fingerprintPages(original);
    const doc = await PDFDocument.load(original);
    doc.insertPage(1, [401, 402]);
    doc.removePage(2);
    const after = await fingerprintPages(Buffer.from(await doc.save()));
    expect(after?.[0]).toBe(before?.[0]);
    expect(after?.[2]).toBe(before?.[2]);
    expect(after?.[1]).not.toBe(before?.[1]);
    const parts = [1,2,3].map(n => ({ from: n, to: n, status: "todo" as const }));
    const previous = editionParts(structuredClone(parts), before).map(part => ({ ...part, status: "done" as const, result: { chapters: [] } }));
    const updated = editionParts(parts, after, { id: "parent", parts: previous });
    expect(updated.map(p => p.status)).toEqual(["done","todo","done"]);
    expect(updated[0].changes).toEqual({ changed: [2], moved: [], removed: [2] });
    expect(updated[0].parentId).toBe("parent");
  });

  it("reports moves and falls back safely for legacy editions", async () => {
    const { compareEditions, editionParts, relocatedChapters } = await import("./books.js");
    expect(compareEditions(["a","b","c"], ["b","a","d"])).toEqual({
      changed: [3], moved: [{ from: 2, to: 1 }, { from: 1, to: 2 }], removed: [3],
    });
    const old = { id: "legacy", parts: [{ from: 1, to: 1, status: "done" as const, result: {} }] };
    const [part] = editionParts([{ from: 1, to: 1, status: "todo" }], ["a"], old);
    expect(part.status).toBe("todo");
    expect(part.changes).toBeUndefined();
    expect(relocatedChapters([{title:"Forces",pages:"1–5"}],[{title:"Forces",pages:"3–7"}])).toEqual([{title:"Forces",from:"1–5",to:"3–7"}]);
  });
});

it("asks only unambiguous chapter terms and keeps the answer beside its page reference", async () => {
  const { chapterRecall } = await import("./books.js");
  const chapters = [
    { title: "Motion", pages: "2–4", terms: [{ term: "speed", meaning: "distance per unit time" }, { term: "light", meaning: "radiation" }] },
    { title: "Forces", pages: "7", terms: [{ term: "light", meaning: "low mass" }, { term: "force", meaning: "a push or pull" }] },
  ];
  const quiz = chapterRecall(chapters, 0, true);
  expect(quiz).toHaveLength(1);
  expect(quiz[0].options[quiz[0].correct_option]).toBe("speed");
  expect(quiz[0].explanation).toContain("2–4");
  expect(chapterRecall([{ title: "x", pages: "1", terms: chapters[0].terms.slice(0,1) }], 0, false)).toEqual([]);
});
