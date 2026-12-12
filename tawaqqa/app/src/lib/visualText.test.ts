import { describe, expect, it } from "vitest";
import { blocksText, isFormula, isPlain, parseVisual, stripMarks } from "./visualText";

const words = (s: string) => stripMarks(s).replace(/^\s*(?:#{1,4}|[-•*]|\d+[.)])\s+/gm, "").replace(/[:：]\s*$/gm, "").split(/\s+/).filter(Boolean).join(" ");

describe("parseVisual", () => {
  const ans = `## قانون أوم
التيار بيعدّي في الموصل لما يكون فيه فرق جهد.
V = I × R
خطوات الحل:
1. حدد المعطيات
2. عوّض في القانون
3. **اكتب الوحدة**
- الجهد بالفولت
- المقاومة بالأوم
مثال: لو المقاومة 10 والتيار 2…
مهم: الوحدة بتتحسب في التصحيح.
سؤال سريع: لو التيار اتضاعف، الجهد يحصله إيه؟`;
  const b = parseVisual(ans);

  it("finds headings, formula, steps, bullets, callouts and the check question", () => {
    expect(b.map((x) => x.kind)).toEqual(["heading", "para", "formula", "heading", "steps", "bullets", "callout", "callout", "question"]);
    expect(b[0]).toMatchObject({ text: "قانون أوم", icon: "📐" });
    expect(b[4]).toMatchObject({ items: ["حدد المعطيات", "عوّض في القانون", "اكتب الوحدة"] });
    expect(b[6]).toMatchObject({ tone: "example" });
    expect(b[7]).toMatchObject({ tone: "warn" });
  });

  it("loses no words (only the markers go)", () => {
    expect(blocksText(b).split(/\s+/).join(" ")).toBe(words(ans));
  });

  it("an answer with no structure stays plain", () => {
    expect(isPlain(parseVisual("ده شرح بسيط في سطر واحد."))).toBe(true);
    expect(isPlain(parseVisual("فقرة أولى.\n\nفقرة تانية."))).toBe(true);
  });

  it("English terms inside Arabic and a half-typed «**» are fine", () => {
    const x = parseVisual("- الـ **Resistance** هي المقاومة\n- الـ Current هو التيار\n**مه");
    expect(x[0]).toMatchObject({ kind: "bullets", items: ["الـ Resistance هي المقاومة", "الـ Current هو التيار"] });
    expect(x[1]).toMatchObject({ kind: "para", text: "مه" });
  });

  it("formulas need a symbol: a plain sum of numbers is not boxed", () => {
    expect(isFormula("F = m × a")).toBe(true);
    expect(isFormula("10 × 2 = 20")).toBe(false);
    expect(isFormula("النتيجة = حاجة كبيرة جدًا لما نحسبها كلها مع بعض في الآخر")).toBe(false);
  });
});
