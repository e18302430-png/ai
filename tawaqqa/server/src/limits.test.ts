import { describe, expect, it } from "vitest";
import { inExamBlackout, termKey } from "./limits.js";

describe("terms & blackout", () => {
  it("term keys: Aug→Jan is T1, Feb→Jul is T2", () => {
    expect(termKey(new Date("2026-11-30T10:00:00Z"))).toBe("T1-2026");
    expect(termKey(new Date("2027-01-20T10:00:00Z"))).toBe("T1-2026");
    expect(termKey(new Date("2027-03-01T10:00:00Z"))).toBe("T2-2026");
    expect(termKey(new Date("2027-07-31T10:00:00Z"))).toBe("T2-2026");
    expect(termKey(new Date("2027-08-01T10:00:00Z"))).toBe("T1-2027");
  });
  it("exam blackout windows", () => {
    const spec = "2027-06-26T08:00+03:00/2027-06-26T12:30+03:00";
    expect(inExamBlackout(new Date("2027-06-26T07:00:00Z"), spec)).toBe(true);
    expect(inExamBlackout(new Date("2027-06-26T10:00:00Z"), spec)).toBe(false);
    expect(inExamBlackout(new Date(), "")).toBe(false);
  });
});
