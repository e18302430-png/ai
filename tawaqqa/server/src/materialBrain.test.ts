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
