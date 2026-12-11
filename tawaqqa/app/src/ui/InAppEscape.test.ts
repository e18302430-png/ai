import { describe, expect, it } from "vitest";
import { escapeHref } from "./InAppEscape";

describe("«افتح في المتصفح»", () => {
  it("keeps the page and its referral, and marks where the student came from", () => {
    const u = new URL(escapeHref("instagram", "https://tawaqqa.gaddedhaeg.com/?ref=abc#try"));
    expect(u.searchParams.get("ref")).toBe("abc");
    expect(u.searchParams.get("from")).toBe("inapp_instagram");
    expect(u.hash).toBe("#try");
  });
});
