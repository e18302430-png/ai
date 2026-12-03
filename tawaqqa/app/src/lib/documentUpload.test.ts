import { describe, expect, it } from "vitest";
import { documentFileType, prepareDocument } from "./api";

describe("study document preparation", () => {
  it("recovers camera and PDF types when file pickers supply no useful MIME type", () => {
    expect(documentFileType("IMG_01.JPG", "")).toBe("image/jpeg");
    expect(documentFileType("Book.PDF", "application/octet-stream")).toBe("application/pdf");
    expect(documentFileType("IMG_02.HEIC", "")).toBe("image/heic");
    expect(documentFileType("photo.jpg", "image/jpg")).toBe("image/jpeg");
  });

  it("preserves known types and keeps small supported uploads unchanged", async () => {
    expect(documentFileType("note.jpg", "image/png")).toBe("image/png");
    const photo = new File(["sample"], "photo.png", { type: "image/png" });
    expect(await prepareDocument(photo)).toBe(photo);
  });

  it("reports unsupported files and an undecodable camera photo separately", async () => {
    await expect(prepareDocument(new File(["x"], "file.zip", { type: "application/zip" })))
      .rejects.toMatchObject({ code: "unsupported_type" });
    await expect(prepareDocument(new File(["x"], "file.heic", { type: "image/heic" })))
      .rejects.toMatchObject({ code: "image_convert" });
  });
});
