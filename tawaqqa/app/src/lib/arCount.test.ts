import { describe, expect, it } from "vitest";
import { arCount } from "./arCount";

describe("arCount: Arabic counted nouns", () => {
  it("1, 2, 3–10, 11+", () => {
    expect(arCount(1, "question")).toBe("سؤال واحد");
    expect(arCount(2, "day")).toBe("يومين");
    expect(arCount(8, "question")).toBe("8 أسئلة");
    expect(arCount(7, "day")).toBe("7 أيام");
    expect(arCount(10, "topic")).toBe("10 مواضيع");
    expect(arCount(11, "question")).toBe("11 سؤال");
    expect(arCount(22, "exam")).toBe("22 امتحان");
    expect(arCount(3, "task")).toBe("3 مهام");
  });
  it("zero uses the plain form", () => {
    expect(arCount(0, "question")).toBe("0 سؤال");
  });
});
