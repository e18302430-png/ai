import { describe, expect, it } from "vitest";
import { chunks, speakable } from "./speak";

describe("podcast teacher voice", () => {
  it("strips markdown and emojis so the voice doesn't read symbols", () => {
    const t = speakable("## 📌 محاضرة 2\n- **قانون أوم**: `V = I R` 🔥\n[المصدر](https://x.y)");
    expect(t).not.toMatch(/[#*`📌🔥\[\]]|https/);
    expect(t).toContain("قانون أوم");
    expect(t).toContain("المصدر");
  });
  it("splits a long answer into short sentences, keeping all words", () => {
    const text = "إحنا دلوقتي في محاضرة 2. القانون بيقول إن الجهد بيساوي التيار في المقاومة! فاهم؟ يلا نكمّل.";
    const c = chunks(text, 60);
    expect(c.length).toBeGreaterThan(1);
    expect(c.every((x) => x.length <= 60)).toBe(true);
    expect(c.join(" ").replace(/\s+/g, " ")).toBe(text);
  });
});
