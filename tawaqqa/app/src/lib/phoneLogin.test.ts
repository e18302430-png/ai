import { describe, expect, it } from "vitest";
import { accountLabel, isPhoneAlias, phoneAlias } from "./phoneLogin";

describe("📱 phone sign-in address (same as the server)", () => {
  it("every way of writing the number → one address", () => {
    for (const x of ["01012345678", "+201012345678", "00201012345678", "٠١٠١٢٣٤٥٦٧٨", "010 1234 5678"]) expect(phoneAlias(x)).toBe("p201012345678@phone.gaddedhaeg.com");
    expect(phoneAlias("0551234567")).toBeNull();
    expect(isPhoneAlias("p201012345678@phone.gaddedhaeg.com")).toBe(true);
    expect(accountLabel("p201012345678@phone.gaddedhaeg.com")).toBe("01012345678");
    expect(accountLabel("a@b.com")).toBe("a@b.com");
  });
});
