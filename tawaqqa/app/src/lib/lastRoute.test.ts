import { describe, expect, it } from "vitest";
import { LAST_ROUTE_MAX_MS, parseSaved, restorable } from "./lastRoute";

describe("reload reopens the same safe screen", () => {
  it("keeps a subject with its tab, and simple pages", () => {
    expect(restorable({ name: "result", id: "a1", tab: "tutor" })).toEqual({ name: "result", id: "a1", tab: "tutor" });
    expect(restorable({ name: "result", id: "a1" })).toEqual({ name: "result", id: "a1" });
    expect(restorable({ name: "schedule" })).toEqual({ name: "schedule" });
    expect(restorable({ name: "checkout" })).toEqual({ name: "checkout" });
  });
  it("never restores home, processing, the upload form, a draft or a broken subject", () => {
    for (const name of ["home", "processing", "new", "ready", "learn", "ask", "room", "tools", "admin"]) expect(restorable({ name })).toBeNull();
    expect(restorable({ name: "result", id: "" })).toBeNull();
    expect(restorable({ name: "result", id: 5 })).toBeNull();
  });
  it("ignores stale, future-dated or malformed storage", () => {
    const now = 1_800_000_000_000;
    const ok = JSON.stringify({ r: { name: "result", id: "a1", tab: "exam" }, at: now - 1000 });
    expect(parseSaved(ok, now)).toEqual({ name: "result", id: "a1", tab: "exam" });
    expect(parseSaved(JSON.stringify({ r: { name: "plan" }, at: now - LAST_ROUTE_MAX_MS - 1 }), now)).toBeNull();
    expect(parseSaved(JSON.stringify({ r: { name: "plan" }, at: now + 3_600_000 }), now)).toBeNull();
    expect(parseSaved(JSON.stringify({ r: { name: "processing" }, at: now }), now)).toBeNull();
    expect(parseSaved("{oops", now)).toBeNull();
    expect(parseSaved(null, now)).toBeNull();
  });
});
