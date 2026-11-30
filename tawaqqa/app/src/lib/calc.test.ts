import { describe, expect, it } from "vitest";
import { cumulative, gpaOf, neededTermGpa } from "../screens/Calculators";

describe("GPA calculator", () => {
  it("term GPA is hours-weighted", () => {
    expect(gpaOf([{ hours: 3, points: 4 }, { hours: 2, points: 3 }])).toBe(3.6);
  });
  it("cumulative and what-if", () => {
    expect(cumulative(3.0, 60, 3.6, 15)).toBe(3.12);
    expect(neededTermGpa(3.0, 60, 3.12, 15)).toBe(3.6);
    expect(neededTermGpa(2.0, 90, 3.5, 15)).toBeGreaterThan(4);
  });
});
