import { describe, expect, it } from "vitest";
import { isPhoneAlias, phoneAlias, phoneOfAlias } from "./phoneLogin.js";

describe("📱 phone sign-in address", () => {
  it("every common way of writing the same number gives the same address", () => {
    const want = "p201012345678@phone.gaddedhaeg.com";
    for (const x of ["01012345678", "+201012345678", "00201012345678", "٠١٠١٢٣٤٥٦٧٨", "010 1234 5678", "1012345678"]) expect(phoneAlias(x)).toBe(want);
    expect(phoneOfAlias(want)).toBe("01012345678");
    expect(isPhoneAlias(want)).toBe(true);
    expect(isPhoneAlias("a@gmail.com")).toBe(false);
  });
  it("not an Egyptian mobile → null", () => {
    for (const x of ["0123", "0551234567", "abc", "01312345678"]) expect(phoneAlias(x)).toBeNull();
  });
});
