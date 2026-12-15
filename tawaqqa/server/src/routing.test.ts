import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const g = vi.hoisted(() => ({ chat: vi.fn(), structured: vi.fn() }));
vi.mock("./ai-gemini.js", async (importOriginal) => ({
  ...await importOriginal<typeof import("./ai-gemini.js")>(),
  geminiChat: g.chat,
  geminiStructured: g.structured,
}));

import { _resetSpent, geminiHasQuota, geminiStrongLeft, isLiteModel, markSpent } from "./ai-gemini.js";
import { _resetBreakers, chainProviders, chainStructured } from "./ai-chain.js";
import { _callStructuredForTest, generalLearn, generateLevel, generateQBank, mergeBook, trialLesson } from "./engine.js";
import { langDirective } from "./langmode.js";

const ok = (content: string) => new Response(JSON.stringify({ model: "m", choices: [{ message: { content } }] }), { status: 200 });
const busy = () => new Response("{}", { status: 429 });
const q = { action: "ask", stage: "Egyptian Thanaweya Amma", subject: "كيمياء", lesson: "الاتزان الكيميائي", question: "يعني إيه اتزان؟", history: [], lang: "ar" } as const;

/** Gemini models: two strong ones and one lite (the late fallback). */
function geminiWithLite() {
  vi.stubEnv("MOCK_AI", "0");
  vi.stubEnv("GEMINI_API_KEY", "x");
  vi.stubEnv("GEMINI_POOL", "off");
  vi.stubEnv("GEMINI_OVERLOAD_CHAIN", "gemini-3.8-flash,gemini-4-hydrogen,gemini-3.5-flash-lite");
}
const spendStrong = () => { markSpent("gemini-3.8-flash"); markSpent("gemini-4-hydrogen"); markSpent("gemini-4-neon"); };

beforeEach(() => { _resetBreakers(); _resetSpent(); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetAllMocks(); _resetSpent(); });

describe("«الأحسن الأول» — the free chain order per task", () => {
  const env = { GROQ_API_KEY: "a", GITHUB_MODELS_TOKEN: "b", CEREBRAS_API_KEY: "c", MISTRAL_API_KEY: "d", TYPHOON_API_KEY: "e", XAI_API_KEY: "x" } as NodeJS.ProcessEnv;
  const mains = (e: NodeJS.ProcessEnv, t?: "chat" | "json" | "check") => chainProviders(e, t).filter((p) => !p.name.includes("~")).map((p) => p.name);
  it("chat: the strong Arabic teachers race first, the weak and the paid last", () => {
    expect(mains(env, "chat")).toEqual(["groq", "github", "cerebras", "mistral", "typhoon", "xai"]);
  });
  it("check: the answer-key checker starts on another model family than the writer", () => {
    expect(mains(env, "check")[0]).toBe("github");
    expect(mains(env, "json")[0]).toBe("groq");
  });
  it("AI_ORDER_<TASK> / AI_ORDER still win, paid stays last", () => {
    expect(mains({ ...env, AI_ORDER_CHAT: "typhoon,xai" }, "chat")).toEqual(["typhoon", "groq", "github", "cerebras", "mistral", "xai"]);
    expect(mains({ ...env, AI_ORDER: "mistral" }, "json")[0]).toBe("mistral");
  });
  it("a long input goes first to a provider that can read all of it", async () => {
    vi.stubEnv("GROQ_API_KEY", "a"); // 24k characters
    vi.stubEnv("MISTRAL_API_KEY", "b"); // 90k characters
    const fetchMock = vi.fn().mockResolvedValue(ok('{"n": 1}'));
    vi.stubGlobal("fetch", fetchMock);
    await chainStructured({ system: "s", text: "x".repeat(50_000), schema: z.object({ n: z.number() }), jsonSchema: {}, maxTokens: 100 });
    expect(String(fetchMock.mock.calls[0][0])).toContain("mistral");
  });
});

describe("«الـ lite آخر حاجة» — Gemini flash-lite is a late fallback", () => {
  it("knows strong quota from lite quota", () => {
    geminiWithLite();
    expect(isLiteModel("gemini-3.5-flash-lite")).toBe(true);
    expect(geminiStrongLeft()).toBe(true);
    spendStrong();
    expect(geminiStrongLeft()).toBe(false);
    expect(geminiHasQuota()).toBe(true); // the lite one still has quota
  });

  it("teaching: strong Gemini spent → the free chain answers first; Gemini is never asked", async () => {
    geminiWithLite();
    spendStrong();
    vi.stubEnv("GROQ_API_KEY", "a");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ok("الاتزان الكيميائي: معدل التفاعل الطردي = معدل التفاعل العكسي.")));
    await expect(generalLearn({ ...q })).resolves.toContain("الاتزان الكيميائي");
    expect(g.chat).not.toHaveBeenCalled();
  });

  it("teaching: the lite model answers only after the chain failed", async () => {
    geminiWithLite();
    spendStrong();
    vi.stubEnv("GROQ_API_KEY", "a");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(busy()));
    g.chat.mockResolvedValue({ text: "رد من lite", usage: { input: 1, output: 1, thinking: 0 }, model: "gemini-3.5-flash-lite" });
    await expect(generalLearn({ ...q })).resolves.toBe("رد من lite");
    expect(g.chat).toHaveBeenCalledTimes(1);
    expect(g.chat.mock.calls[0][0]).toMatchObject({ tier: "lite" });
  });

  it("teaching: with strong quota left, Gemini answers on a strong model only", async () => {
    geminiWithLite();
    vi.stubEnv("AI_HEDGE_MS", "5000");
    g.chat.mockResolvedValue({ text: "رد قوي", usage: { input: 1, output: 1, thinking: 0 }, model: "gemini-3.8-flash" });
    await expect(generalLearn({ ...q })).resolves.toBe("رد قوي");
    expect(g.chat.mock.calls[0][0]).toMatchObject({ tier: "strong" });
  });

  it("teaching: a chain answer that slid into another script is skipped, and the text is cleaned", async () => {
    geminiWithLite();
    spendStrong();
    vi.stubEnv("GROQ_API_KEY", "a");
    vi.stubEnv("CEREBRAS_API_KEY", "b");
    vi.stubGlobal("fetch", vi.fn((url: string) => Promise.resolve(String(url).includes("groq") ? ok("الاتزان 平衡状态 هو حالة") : ok("ده اللي بيححصل في الاتزان"))));
    await expect(generalLearn({ ...q })).resolves.toBe("ده اللي بيحصل في الاتزان");
  });

  it("structured: strong spent and the chain busy → flash-lite before any paid AI", async () => {
    geminiWithLite();
    spendStrong();
    vi.stubEnv("GROQ_API_KEY", "a");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(busy()));
    g.structured.mockResolvedValue({ data: { title: "الكتاب", overview: "…", study_order: [], highest_yield: [] }, usage: { input: 1, output: 1, thinking: 0 } });
    await expect(mergeBook([], "ar", [], "الكتاب")).resolves.toMatchObject({ title: "الكتاب" });
    expect(g.structured).toHaveBeenCalledTimes(1);
    expect(g.structured.mock.calls[0][0]).toMatchObject({ tier: "lite" });
  });

  it("structured: with strong quota and a busy chain, the strong Gemini answers (never lite first)", async () => {
    geminiWithLite();
    vi.stubEnv("GROQ_API_KEY", "a");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(busy()));
    g.structured.mockResolvedValue({ data: { title: "t", overview: "o", study_order: [], highest_yield: [] }, usage: { input: 1, output: 1, thinking: 0 } });
    await mergeBook([], "ar", [], "t");
    expect(g.structured.mock.calls[0][0]).toMatchObject({ tier: "strong" });
  });
});

describe("«Gemini للصور بس» — readable text goes to the free chain first", () => {
  const TS = z.object({ title: z.string() });
  const call = () => _callStructuredForTest({ model: "m", system: "s", content: [{ type: "text", text: "مادة الكيمياء: الاتزان الكيميائي وقاعدة لوشاتلييه وثابت الاتزان، شرح كامل للفصل." }], schema: TS, jsonSchema: {}, maxTokens: 500 } as never);
  it("strong Gemini quota left, but the text is readable → the chain answers, Gemini is never asked", async () => {
    geminiWithLite();
    vi.stubEnv("GROQ_API_KEY", "a");
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => ok(JSON.stringify({ title: "من السلسلة" }))));
    await expect(call()).resolves.toMatchObject({ data: { title: "من السلسلة" } });
    expect(g.structured).not.toHaveBeenCalled();
  });
  it("a long text only a PAID provider can read whole → still free Gemini first (no extra cost)", async () => {
    geminiWithLite();
    vi.stubEnv("XAI_API_KEY", "a");
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => ok(JSON.stringify({ title: "مدفوع" }))));
    g.structured.mockResolvedValue({ data: { title: "جيميناي" }, usage: { input: 1, output: 1, thinking: 0 } });
    const long = "الاتزان الكيميائي ".repeat(9000);
    await expect(_callStructuredForTest({ model: "m", system: "s", content: [{ type: "text", text: long }], schema: TS, jsonSchema: {}, maxTokens: 500 } as never)).resolves.toMatchObject({ data: { title: "جيميناي" } });
    expect(g.structured.mock.calls[0][0]).toMatchObject({ tier: "strong" });
  });
  it("a photo is never sent down the text chain while Gemini has quota", async () => {
    geminiWithLite();
    vi.stubEnv("GROQ_API_KEY", "a");
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => ok(JSON.stringify({ title: "من السلسلة" }))));
    g.structured.mockResolvedValue({ data: { title: "جيميناي" }, usage: { input: 1, output: 1, thinking: 0 } });
    const content = [{ type: "text", text: "حلّل الصفحات دي كلها وطلّع منها أهم الأسئلة المتوقعة للامتحان من فضلك." }, { type: "image", source: { type: "base64", media_type: "image/png", data: "iVBORw0KGgo=" } }];
    await expect(_callStructuredForTest({ model: "m", system: "s", content, schema: TS, jsonSchema: {}, maxTokens: 500 } as never)).resolves.toMatchObject({ data: { title: "جيميناي" } });
  });
  it("AI_READ_TEXT_FIRST=off → the old order (strong Gemini first)", async () => {
    geminiWithLite();
    vi.stubEnv("AI_READ_TEXT_FIRST", "off");
    vi.stubEnv("GROQ_API_KEY", "a");
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => ok(JSON.stringify({ title: "من السلسلة" }))));
    g.structured.mockResolvedValue({ data: { title: "جيميناي" }, usage: { input: 1, output: 1, thinking: 0 } });
    await expect(call()).resolves.toMatchObject({ data: { title: "جيميناي" } });
    expect(g.structured.mock.calls[0][0]).toMatchObject({ tier: "strong" });
  });
});

describe("«الإجابة الصح بس» — MCQ keys fail closed", () => {
  const stage = (keys: number[]) => JSON.stringify({
    explain: "شرح", example: "مثال",
    visual: { kind: "steps", title: "t", left: "", right: "", rows: [], steps: ["1", "2", "3"], everyday: "", pairs: [], cards: [] },
    questions: keys.map((k, i) => ({ stem: `سؤال ${i}`, options: ["أ", "ب", "ج", "د"], answer: ["أ", "ب", "ج", "د"][k], correct_option: k, why: "لأن" })),
  });
  const level = { context: "مادة", topic: "الاتزان", keyPoints: [], level: "thanaweya", track: "علمي", lang: "ar" as const };

  it("a stage is refused (not shown unverified) when the checker is down", async () => {
    vi.stubEnv("MOCK_AI", "0");
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("GROQ_API_KEY", "a");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(ok(stage([0, 1, 2, 3, 0]))).mockResolvedValue(busy()));
    await expect(generateLevel(level)).rejects.toMatchObject({ code: "bad_output" });
  });

  it("a stage keeps only the questions whose key the checker reached itself", async () => {
    vi.stubEnv("MOCK_AI", "0");
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("GROQ_API_KEY", "a");
    const blind = JSON.stringify({ answers: [{ n: 0, choice: 0 }, { n: 1, choice: 1 }, { n: 2, choice: 2 }, { n: 3, choice: 0 }, { n: 4, choice: 0 }] });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(ok(stage([0, 1, 2, 3, 0]))).mockResolvedValue(ok(blind)));
    const out = await generateLevel(level);
    expect(out.questions.map((x) => x.correct_option)).toEqual([0, 1, 2, 0]);
  });

  it("qbank: checker down → MCQs become written practice marked «غير متحقق منها»", async () => {
    vi.stubEnv("MOCK_AI", "0");
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("GROQ_API_KEY", "a");
    const bank = JSON.stringify({ questions: [{ topic_id: "t1", type: "mcq", difficulty: "easy", stem: "س", options: ["أ", "ب", "ج", "د"], answer: "ب", explanation: "لأن", correct_option: 1 }] });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(ok(bank)).mockResolvedValue(busy()));
    const out = await generateQBank({ context: "مادة", level: "thanaweya", track: "", count: 5, lang: "ar" });
    expect(out.questions[0].correct_option).toBeNull();
    expect(out.questions[0].answer).toMatch(/غير متحقق/);
  });

  it("qbank: a question whose own answer names another option is dropped before the checker", async () => {
    vi.stubEnv("MOCK_AI", "0");
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("GROQ_API_KEY", "a");
    const bank = JSON.stringify({ questions: [
      { topic_id: "t1", type: "mcq", difficulty: "easy", stem: "س1", options: ["يزداد", "يقل", "ثابت", "صفر"], answer: "يقل", explanation: "", correct_option: 0 },
      { topic_id: "t1", type: "mcq", difficulty: "easy", stem: "س2", options: ["يزداد", "يقل", "ثابت", "صفر"], answer: "ثابت", explanation: "", correct_option: 2 },
    ] });
    const blind = JSON.stringify({ answers: [{ n: 0, choice: 2 }] });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(ok(bank)).mockResolvedValue(ok(blind)));
    const out = await generateQBank({ context: "مادة", level: "thanaweya", track: "", count: 5, lang: "ar" });
    expect(out.questions.map((x) => x.stem)).toEqual(["س2"]);
  });
});

describe("«المصطلحات صح» — language mode", () => {
  it("Arabic track: Arabic curriculum terms, English only once in brackets, careful spelling", () => {
    const d = langDirective("ar", "chat", { subject: "كيمياء" });
    expect(d).toMatch(/الاتزان الكيميائي/);
    expect(d).toMatch(/ONCE in brackets/);
    expect(d).toMatch(/يححصل/);
    expect(d).not.toMatch(/keep any technical term the course writes in English in English/);
  });
  it("a language subject keeps its own language; an English-named subject keeps English terms", () => {
    expect(langDirective("ar", "chat", { subject: "اللغة الإنجليزية" })).toMatch(/English language subject/);
    expect(langDirective("ar", "notes", { subject: "French" })).toMatch(/French language subject/);
    expect(langDirective("ar", "chat", { subject: "Chemistry" })).toMatch(/keep scientific terms, symbols and definitions in English/);
    expect(langDirective("en", "chat", { subject: "كيمياء" })).toMatch(/^Output language: English/);
  });
  it("/api/try teaches an Arabic-track lesson with the Arabic-terms rule", async () => {
    vi.stubEnv("MOCK_AI", "0");
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("GROQ_API_KEY", "a");
    const fetchMock = vi.fn().mockResolvedValue(ok("شرح"));
    vi.stubGlobal("fetch", fetchMock);
    await trialLesson({ stage: "Egyptian Thanaweya Amma", subject: "كيمياء", lesson: "الاتزان الكيميائي وقاعدة لوشاتيليه" });
    const sys = JSON.parse(String(fetchMock.mock.calls[0][1].body)).messages[0].content as string;
    expect(sys).toMatch(/Arabic terms of the Egyptian curriculum/);
    expect(sys).toMatch(/ministry textbook/);
  });
});
