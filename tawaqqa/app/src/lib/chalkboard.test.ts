import { describe, expect, it } from "vitest";
import { isBoard, parseBoard } from "../ui/Chalkboard";

const board = `📋 السبورة
# قانون أوم
1. المعطيات:
$$ R = 10\\,\\Omega,\\quad I = 2\\,\\text{A} $$
2. القانون: $V = IR$
$$
V = \\frac{W}{Q}
$$
3. $$ V = 2 \\times 10 = 20\\,\\text{V} $$
✅ فرق الجهد = 20 فولت
💡 ارسم الدايرة الأول
⚠️ متنساش الوحدة
لو التيار اتضاعف، فرق الجهد هيبقى كام؟`;

describe("parseBoard («📋 السبورة»)", () => {
  it("knows a board answer by its first line, and only that", () => {
    expect(isBoard(board)).toBe(true);
    expect(isBoard("سؤال حلو! V = I × R")).toBe(false);
  });
  it("draws every line: title, steps, one- and multi-line equations, answer, notes, check question", () => {
    const l = parseBoard(board);
    expect(l.map((x) => x.kind)).toEqual(["title", "step", "eq", "step", "eq", "eq", "answer", "note", "note", "ask"]);
    expect(l[5]).toEqual({ kind: "eq", tex: "V = 2 \\times 10 = 20\\,\\text{V}" });
    expect(l[4]).toEqual({ kind: "eq", tex: "V = \\frac{W}{Q}" });
    expect(l[3]).toMatchObject({ kind: "step", n: 2, text: "القانون: $V = IR$" });
  });
  it("an unclosed $$ (cut answer) keeps its text instead of losing it", () => {
    const l = parseBoard("📋 السبورة\n# x\n$$ a = \\frac{1}{2");
    expect(l[1]).toEqual({ kind: "eq", tex: "a = \\frac{1}{2" });
  });
});
