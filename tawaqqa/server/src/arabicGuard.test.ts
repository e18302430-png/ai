import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fixDoubledLetters, polishArabic, polishDeep, strayScript } from "./arabicGuard.js";

describe("«🧹 تنضيف الكلام» — doubled letters", () => {
  it("fixes a root letter typed twice / three times (seen in production)", () => {
    expect(fixDoubledLetters("ده بيححصل لما يححصل تغيير")).toBe("ده بيحصل لما يحصل تغيير");
    expect(fixDoubledLetters("يحححصل")).toBe("يحصل");
    expect(fixDoubledLetters("مقررر")).toBe("مقرر");
    expect(fixDoubledLetters("التففاعل")).toBe("التففاعل"); // ف can be a prefix: never touched
  });

  it("never alters correct Arabic, including legit doubled letters at a morpheme seam", () => {
    const legit = [
      "صحح", "أصححلك", "ماصححتش", "يصححون", "يتحلل", "يقلل", "مخفف", "تفكك", "حصص", "خطط", "مخططات", "يحدد", "يحددوا",
      "تحقق", "تحققت", "يسبب", "أسس", "يعزز", "ممكن", "ممتاز", "ببساطة", "ففي", "ككل", "للغة", "للطالب", "اللغة", "تتتبع",
      "تتعلم", "ييأس", "ننتظر", "وجهه", "وجوههم", "ههههه", "إنني", "ثبتت", "ماتت", "تشعع", "مشعع", "تعددية", "مجددًا",
      "محمد", "مستمر", "الحجج", "قصصهم", "استقررنا", "اصفررت", "مددت", "شددناها", "تكررش", "بيقرروا", "عددها",
      "الاتزان الكيميائي", "قاعدة لوشاتيليه", "التفاعل الانعكاسي", "يَشَّقَّقُ", "مُحَدَّدَة", "ٱللَّهِ",
    ];
    for (const w of legit) expect(fixDoubledLetters(w)).toBe(w);
  });

  it("the whole repo's Arabic (prompts, demo data, docs) passes through unchanged", () => {
    const words: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        if (e.name === "node_modules" || e.name.startsWith(".")) continue;
        const p = join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(ts|md)$/.test(e.name) && !e.name.endsWith(".test.ts") ) words.push(...(readFileSync(p, "utf8").match(/[\u0621-\u064A\u064B-\u0652\u0670\u0640]+/g) ?? []));
      }
    };
    walk(join(__dirname, ".."));
    walk(join(__dirname, "../../docs"));
    expect(words.length).toBeGreaterThan(1000);
    const typosQuotedInComments = new Set(["يححصل", "يحححصل"]);
    expect(words.filter((w) => !typosQuotedInComments.has(w) && fixDoubledLetters(w) !== w)).toEqual([]);
  });
});

describe("«🧹 تنضيف الكلام» — the rest of the polish", () => {
  it("separates an Arabic word glued to an English one, but keeps «الـDNA»", () => {
    expect(polishArabic("التفاعلReversible")).toBe("التفاعل Reversible");
    expect(polishArabic("Reversibleالتفاعل")).toBe("Reversible التفاعل");
    expect(polishArabic("الـDNA و الDNA و بالـpH")).toBe("الـDNA و الDNA و بالـpH");
  });
  it("removes markdown that shows as symbols, keeps bold pairs and code answers", () => {
    expect(polishArabic("### الفكرة\nالاتزان **ديناميكي** مش ساكن")).toBe("الفكرة\nالاتزان **ديناميكي** مش ساكن");
    expect(polishArabic("**الخلاصة: كذا")).toBe("الخلاصة: كذا");
    expect(polishArabic("ثابت الاتزان \\(K_c\\) بيتحسب")).toBe("ثابت الاتزان K_c بيتحسب");
    expect(polishArabic("```\nfor i in x:\n```")).toBe("```\nfor i in x:\n```");
    expect(polishArabic("# comment in code")).toBe("# comment in code");
    expect(polishArabic("# عنوان")).toBe("عنوان");
  });
  it("leaves clean text exactly as it is", () => {
    const s = "📚 شرح عام\n\nالاتزان الكيميائي: حالة بيتساوى فيها معدل التفاعل الطردي مع معدل التفاعل العكسي.\nمثال: N2 + 3H2 ⇌ 2NH3";
    expect(polishArabic(s)).toBe(s);
  });
  it("cleans every string in a generated JSON result, not the keys", () => {
    expect(polishDeep({ q: [{ stem: "إيه اللي بيححصل؟", correct_option: 1, ok: true }] })).toEqual({ q: [{ stem: "إيه اللي بيحصل؟", correct_option: 1, ok: true }] });
  });
  it("spots an answer that slid into another script, unless the course is that language", () => {
    expect(strayScript("الاتزان 平衡状态 هو")).toBe(true);
    expect(strayScript("الاتزان هو حالة")).toBe(false);
    expect(strayScript("你好 means hello", "Subject: Chinese language")).toBe(false);
  });
});

describe("polishBoard («📋 السبورة»)", () => {
  it("keeps every equation and the title, fixes the Arabic around them", async () => {
    const { polishBoard } = await import("./arabicGuard.js");
    const raw = "📋 السبورة\n# قانون أوم\n1. **القانون**:\n$$ V = I \\times R $$\n2. نعوّض: $I=2$ و$R=10$\n$$\n\\frac{V}{R} = I\n$$\n✅ V = 20 V";
    const out = polishBoard(raw);
    expect(out).toContain("$$ V = I \\times R $$");
    expect(out).toContain("$$\n\\frac{V}{R} = I\n$$");
    expect(out).toContain("$I=2$");
    expect(out).toContain("# قانون أوم");
    expect(out).not.toContain("**");
  });
});
