import { describe, expect, it } from "vitest";
import { asAnswer, asContext, chunk, fileText } from "./agent/materialBrain.js";

describe("🧠 مخ المادة", () => {
  it("splits text into passages of bounded size, keeping paragraphs", () => {
    const text = Array.from({ length: 30 }, (_, i) => `الفقرة ${i}: قانون أوم بيقول إن الجهد يساوي التيار في المقاومة، ودي جملة طويلة شوية علشان الاختبار.`).join("\n\n");
    const cs = chunk(text);
    expect(cs.length).toBeGreaterThan(2);
    expect(cs.every((c) => c.length <= 900)).toBe(true);
    expect(cs.join("\n")).toContain("الفقرة 29");
  });
  it("reads plain text without any AI", async () => {
    expect(await fileText({ buffer: Buffer.from("نص الملزمة"), mimetype: "text/plain", originalname: "a.txt" })).toBe("نص الملزمة");
  });
  it("quotes passages as an answer and marks them as data for the AI", () => {
    const ps = [{ file: "ملزمة.pdf", body: "الجهد = التيار × المقاومة" }];
    expect(asAnswer(ps, "ar")).toContain("> الجهد = التيار × المقاومة");
    expect(asContext(ps)).toContain("<student_file_passages>");
    expect(asAnswer([], "ar")).toBe("");
  });
});

describe("Ch.13 rerank", () => {
  it("the passage with most of the question's words, in order, wins over one that repeats one word", async () => {
    const { rerank } = await import("./agent/materialBrain.js");
    const p = (body: string, file = "f.pdf") => ({ file, body });
    const ps = [
      p("التيار التيار التيار الكهربي يمر في السلك والتيار مهم"),
      p("قانون أوم: الجهد = التيار × المقاومة، والمقاومة ثابتة عند ثبوت الحرارة"),
      p("أوم عالم ألماني، والقانون اتسمّى باسمه"),
    ];
    const r = rerank("اشرحلي قانون أوم والعلاقة بين الجهد والتيار", ps);
    expect(r[0].body).toContain("قانون أوم:");
    expect(r).toHaveLength(3);
    // Arabic-insensitive: «القانون» / «قانون», hamza forms.
    expect(rerank("إيه هو القانون", [p("x y z"), p("القانون ده مهم")])[0].body).toBe("القانون ده مهم");
    // Nothing to rank on → database order.
    expect(rerank("؟", ps)).toEqual(ps);
  });
});

describe("Ch.9 file structure", () => {
  it("headings open sections, passages carry their section, sentences are never headings", async () => {
    const { isHeading, structuredChunks } = await import("./agent/materialBrain.js");
    expect(isHeading("الفصل الثاني: الكهربية التيارية")).toBe(true);
    expect(isHeading("Chapter 4 - Waves")).toBe(true);
    expect(isHeading("٣- قانون أوم")).toBe(true);
    expect(isHeading("الدرس ده مهم جدًا وهييجي في الامتحان أكيد.")).toBe(false);
    expect(isHeading("قانون أوم بيقول إن الجهد يساوي التيار في المقاومة وده أساسي")).toBe(false);
    const body = "قانون أوم: الجهد يساوي التيار في المقاومة، وده بيتطبق على الموصلات الأومية بس عند ثبوت درجة الحرارة.";
    const cs = structuredChunks(`مقدمة عامة عن المادة كلها وأهميتها في الحياة اليومية للطلاب.\n\nالدرس الأول: قانون أوم\n${body}\n\nالدرس الثاني: قانونا كيرشوف\nمجموع التيارات الداخلة لنقطة يساوي مجموع التيارات الخارجة منها دايمًا.`);
    expect(cs).toHaveLength(3);
    expect(cs[0].startsWith("【")).toBe(false);
    expect(cs[1]).toBe(`【الدرس الأول: قانون أوم】\n${body}`);
    expect(cs[2].startsWith("【الدرس الثاني: قانونا كيرشوف】")).toBe(true);
  });
});
