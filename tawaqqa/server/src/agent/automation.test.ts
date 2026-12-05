import { describe, expect, it } from "vitest";
import { AUTOMATION_DEFAULTS, handleAdminCallback } from "./automation.js";

describe("automation", () => {
  it("everything is on by default", () => {
    expect(Object.values(AUTOMATION_DEFAULTS).every(Boolean)).toBe(true);
  });
  it("ignores callback data that isn't a payment action", async () => {
    expect(await handleAdminCallback("1", "pay:maybe:abc")).toBeNull();
    expect(await handleAdminCallback("1", "cmd:خطة")).toBeNull();
  });
});
