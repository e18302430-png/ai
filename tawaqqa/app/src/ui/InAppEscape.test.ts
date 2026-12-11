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

import { iosBrowserLinks } from "./InAppEscape";
describe("iPhone: straight out to Chrome or Safari", () => {
  it("builds Chrome's and Safari's own links for the same page", () => {
    const l = iosBrowserLinks("https://tawaqqa.gaddedhaeg.com/?ref=abc&from=inapp_instagram");
    expect(l.chrome).toBe("googlechromes://tawaqqa.gaddedhaeg.com/?ref=abc&from=inapp_instagram");
    expect(l.safari).toBe("x-safari-https://tawaqqa.gaddedhaeg.com/?ref=abc&from=inapp_instagram");
  });
});
