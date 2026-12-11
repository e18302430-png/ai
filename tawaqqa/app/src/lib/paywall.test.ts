import { describe, expect, it } from "vitest";
import { minutesToCairoMidnight, resetIn } from "./paywall";

describe("free questions reset at Cairo midnight", () => {
  it("counts the minutes left in Cairo's day", () => {
    expect(minutesToCairoMidnight(new Date("2026-12-10T21:30:00Z"))).toBe(30); // 23:30 Cairo (UTC+2)
    expect(resetIn("ar", new Date("2026-12-10T20:00:00Z"))).toBe("بعد ساعتين");
    expect(resetIn("ar", new Date("2026-12-10T21:30:00Z"))).toBe("بعد 30 دقيقة");
  });
});
