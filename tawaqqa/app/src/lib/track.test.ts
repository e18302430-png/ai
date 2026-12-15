import { describe, expect, it } from "vitest";
import { scrubSecrets } from "./track";

describe("analytics never carry a parent's private link", () => {
  it("hides the token in /p/ and /api/parent/ paths", () => {
    const t = "Abcdefghij_klmnopqrstuvwxyz-012345";
    const out = scrubSecrets(JSON.stringify({ path: `/p/${t}`, detail: { where: `/api/parent/${t}/pay` } }));
    expect(out).not.toContain(t);
    expect(out).toContain("/p/…");
  });
  it("leaves normal paths alone", () => {
    expect(scrubSecrets("/home")).toBe("/home");
  });
});
