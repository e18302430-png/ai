import { describe, expect, it } from "vitest";
import { canStudyProfile } from "./waHandler.js";

describe("✈️ who may study on Telegram", () => {
  it("a signed-up student without the optional phone is NOT told «افتح حسابك»", () => {
    expect(canStudyProfile({ whatsapp: null, track: "school|thanaweya|t3_sci|cairo", status: "active" })).toBe(true);
    expect(canStudyProfile({ whatsapp: "+201012345678", track: null, status: "active" })).toBe(true);
  });
  it("no finished profile, or suspended → no", () => {
    expect(canStudyProfile(null)).toBe(false);
    expect(canStudyProfile({ whatsapp: null, track: null, status: "active" })).toBe(false);
    expect(canStudyProfile({ whatsapp: "+201012345678", track: "x", status: "suspended" })).toBe(false);
  });
});
