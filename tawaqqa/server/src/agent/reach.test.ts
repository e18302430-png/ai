import { describe, expect, it } from "vitest";
import { reachText } from "./notify.js";

describe("reachText", () => {
  it("never calls a phone notification «تيليجرام»", () => {
    expect(reachText({ tg: false, push: true, email: true })).toBe("🔔 إشعار الموبايل + الإيميل");
    expect(reachText({ tg: false, push: true, email: true })).not.toContain("تيليجرام");
  });
  it("says Telegram only when it really went there", () => {
    expect(reachText({ tg: true, push: false, email: false })).toBe("تيليجرام");
    expect(reachText({ tg: false, push: false, email: false })).toBe("");
  });
});
