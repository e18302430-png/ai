import { describe, expect, it } from "vitest";
import { shrinkToFit } from "./shrink.js";

const pdf = (name: string, mb: number) => ({ buffer: Buffer.alloc(mb * 1024 * 1024), mimetype: "application/pdf", originalname: name });
const words = "قانون أوم ".repeat(100);

describe("shrinkToFit", () => {
  it("leaves files that already fit untouched", async () => {
    const files = [pdf("a.pdf", 1)];
    expect((await shrinkToFit(files, 5 * 1024 * 1024)).converted).toBe(0);
  });
  it("turns the heaviest PDFs into text until they fit", async () => {
    const r = await shrinkToFit([pdf("small.pdf", 2), pdf("big.pdf", 20), pdf("mid.pdf", 8)], 22 * 1024 * 1024, async () => words);
    expect(r.converted).toBe(1);
    expect(r.files[1].mimetype).toBe("text/plain");
    expect(r.files[0].mimetype).toBe("application/pdf");
  });
  it("still refuses when scanned PDFs (no text) can't shrink", async () => {
    await expect(shrinkToFit([pdf("scan.pdf", 30)], 22 * 1024 * 1024, async () => "")).rejects.toThrow("too_large");
  });
});
