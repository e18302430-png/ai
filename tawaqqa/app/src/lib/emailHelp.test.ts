import { describe, expect, it } from "vitest";
import { domainChips, typoFix, withDomain } from "./emailHelp";

describe("إيميل بأقل كتابة", () => {
  it("offers the domains while only the name is typed, then narrows, then hides", () => {
    expect(domainChips("ahmed")[0]).toBe("gmail.com");
    expect(domainChips("ahmed@g")).toEqual(["gmail.com"]);
    expect(domainChips("ahmed@gmail.com")).toEqual([]);
    expect(domainChips("")).toEqual([]);
  });
  it("fills the domain in one tap", () => {
    expect(withDomain(" ahmed ", "gmail.com")).toBe("ahmed@gmail.com");
    expect(withDomain("ahmed@gm", "gmail.com")).toBe("ahmed@gmail.com");
  });
  it("catches a mistyped domain", () => {
    expect(typoFix("Ahmed@gmial.com")).toBe("ahmed@gmail.com");
    expect(typoFix("ahmed@gmail.com")).toBeNull();
  });
});
