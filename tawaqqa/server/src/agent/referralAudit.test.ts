import { describe, expect, it } from "vitest";
import { sharedDevice } from "./referralAudit.js";

describe("referral audit", () => {
  it("flags two accounts on one browser, not one account on two", () => {
    expect(sharedDevice([{ user_id: "a", device: "d1" }, { user_id: "b", device: "d1" }])).toBe(true);
    expect(sharedDevice([{ user_id: "a", device: "d1" }, { user_id: "a", device: "d2" }, { user_id: "b", device: "d3" }])).toBe(false);
  });
});
