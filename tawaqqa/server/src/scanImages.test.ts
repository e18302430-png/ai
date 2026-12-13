import { describe, expect, it } from "vitest";
import jpeg from "jpeg-js";
import { PDFDocument } from "pdf-lib";
import { pdfPageImages, rgbaToJpeg, shrinkPhoto, shrinkRgba } from "./scanImages.js";

const solid = (w: number, h: number, v = 200) => new Uint8Array(w * h * 4).fill(v);

describe("👁️ صفحات متصوّرة ببلاش", () => {
  it("shrinks a big page to the longest side, keeping the shape", () => {
    const s = shrinkRgba(solid(3200, 2400), 3200, 2400, 1600);
    expect([s.width, s.height]).toEqual([1600, 1200]);
    expect(s.data[0]).toBe(200);
    expect(shrinkRgba(solid(800, 600), 800, 600).width).toBe(800);
  });
  it("turns pixels into a JPEG a vision model can take", () => {
    const img = rgbaToJpeg(solid(400, 300), 400, 300);
    expect(img.mime).toBe("image/jpeg");
    expect(Buffer.from(img.b64, "base64").subarray(0, 2).toString("hex")).toBe("ffd8");
  });
  it("makes a big phone photo small enough for tight upload limits", () => {
    const big = jpeg.encode({ data: solid(2400, 3200, 128), width: 2400, height: 3200 }, 90).data;
    const small = shrinkPhoto(Buffer.from(big), "image/jpeg", 900)!;
    const back = jpeg.decode(Buffer.from(small.b64, "base64"), { useTArray: true });
    expect(Math.max(back.width, back.height)).toBe(900);
    expect(shrinkPhoto(Buffer.from("x"), "image/png")).toBeNull();
  });
  it("pulls the photo out of each page of a scanned PDF, no AI", async () => {
    const doc = await PDFDocument.create();
    const pic = await doc.embedJpg(jpeg.encode({ data: solid(700, 900, 90), width: 700, height: 900 }, 85).data);
    for (let i = 0; i < 2; i++) doc.addPage([700, 900]).drawImage(pic, { x: 0, y: 0, width: 700, height: 900 });
    doc.addPage([600, 800]); // a page with no picture: skipped
    const pages = await pdfPageImages(Buffer.from(await doc.save()));
    expect(pages.map((p) => p.page)).toEqual([1, 2]);
    expect(pages[0].image.mime).toBe("image/jpeg");
  });
});
