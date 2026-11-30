import { describe, expect, it } from "vitest";
import { decodeFingerprints, encodeFingerprint, weave } from "./fingerprint";

describe("leak fingerprint", () => {
  it("round-trips the account tag and is invisible", () => {
    const fp = encodeFingerprint("3fa9c1e0");
    expect(fp.replace(/[​‌‍⁠⁣]/g, "")).toBe("");
    expect(decodeFingerprints(`hello ${fp} world`)).toEqual(["3fa9c1e0"]);
  });
  it("survives a partial copy of a long woven text", () => {
    const text = "سؤال ".repeat(200);
    const woven = weave(text, "a1b2c3d4");
    const part = woven.slice(Math.floor(woven.length / 2), Math.floor(woven.length / 2) + 400);
    expect(decodeFingerprints(part)).toEqual(["a1b2c3d4"]);
  });
});
