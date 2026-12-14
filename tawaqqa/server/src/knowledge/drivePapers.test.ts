import { describe, expect, it } from "vitest";
import { DRIVE_PAPERS_2026, driveFileId, fetchDrivePdf } from "./drivePapers.js";

const res = (body: Buffer | string, status = 200) => new Response(body, { status, headers: { "content-length": String(Buffer.byteLength(body)) } });

describe("Drive sample papers (prompt 1 · 1b)", () => {
  it("reads a file id from share links and bare ids, refuses folders", () => {
    expect(driveFileId("https://drive.google.com/file/d/1wEX-SN-8Kak0cHHpU_CeEzyC8Gsg2raj/view")).toBe("1wEX-SN-8Kak0cHHpU_CeEzyC8Gsg2raj");
    expect(driveFileId("1wEX-SN-8Kak0cHHpU_CeEzyC8Gsg2raj")).toBe("1wEX-SN-8Kak0cHHpU_CeEzyC8Gsg2raj");
    expect(driveFileId("https://drive.google.com/drive/folders/1gEjoHUTZEzrrq3plHTkitsulG7MmFFZ9")).toBeNull();
    expect(driveFileId("https://evil.example/file/d/abc")).toBeNull();
  });
  it("only accepts a PDF", async () => {
    await expect(fetchDrivePdf("x", (async () => res("%PDF-1.7 ...")) as typeof fetch)).resolves.toBeInstanceOf(Buffer);
    await expect(fetchDrivePdf("x", (async () => res("<html>sign in</html>")) as typeof fetch)).rejects.toThrow("drive_not_pdf");
    await expect(fetchDrivePdf("x", (async () => res("no", 404)) as typeof fetch)).rejects.toThrow("drive_404");
  });
  it("the preset has 10 distinct files, one per subject", () => {
    expect(new Set(DRIVE_PAPERS_2026.map((p) => p.id)).size).toBe(10);
    expect(new Set(DRIVE_PAPERS_2026.map((p) => p.subject)).size).toBe(10);
  });
});
