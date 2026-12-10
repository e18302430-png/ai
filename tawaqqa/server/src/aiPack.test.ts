import { describe, expect, it } from "vitest";
import { cacheable, cacheKey, normQ } from "./agent/aiCache.js";
import { rushQuestion } from "./agent/examRush.js";
import { pickChatModel } from "./ai-gemini.js";
import { _resetBreakers, importRests, resting } from "./ai-chain.js";

describe("⚡ ready answers", () => {
  it("treats Arabic spelling variants, diacritics and punctuation as the same question", () => {
    expect(normQ("إيه هو قانونُ أوم؟؟")).toBe(normQ("ايه هو قانون اوم"));
    expect(cacheKey("a", "ثانوي", "ar", "ما هي الخلية؟")).toBe(cacheKey("a", "ثانوي", "ar", "ما هى الخليه"));
  });
  it("only caches real, generic questions", () => {
    expect(cacheable("ايه هو قانون اوم")).toBe(true);
    expect(cacheable("ok")).toBe(false);
    expect(cacheable("كلمني على 01012345678 ضروري")).toBe(false);
  });
});

describe("🏎️ fastest chat model", () => {
  const p = (task: string, configured: string, ms: number, error: string | null = null) => ({ task, configured, ms, error });
  it("keeps the chat model when it is quick", () => {
    expect(pickChatModel([p("chat", "c", 4000), p("fast", "f", 2000)])).toBeNull();
  });
  it("switches when chat is slow and another tier is much faster", () => {
    expect(pickChatModel([p("chat", "c", 54000), p("fast", "f", 3200), p("smart", "s", 4200)])).toBe("f");
  });
  it("switches when chat fails", () => {
    expect(pickChatModel([p("chat", "c", 900, "500"), p("fast", "f", 3000)])).toBe("f");
  });
});

describe("🧠 shared rests", () => {
  it("imports a later rest from another instance and ignores expired ones", () => {
    _resetBreakers();
    const now = Date.now();
    importRests({ groq: { until: now + 60_000, why: "401 bad key" }, mistral: { until: now - 1, why: "old" } }, now);
    expect(resting("groq", now)).toBe(true);
    expect(resting("mistral", now)).toBe(false);
  });
});

describe("🚨 exam rush", () => {
  const q = (prompt: string, options: string[], correct_option: number | null) => ({ prompt, options, correct_option, model_answer: "x", type: "mcq" });
  it("rotates through questions with a valid key only", () => {
    const qs = [q("a", ["1", "2"], 0), q("essay", [], null), q("b", ["1", "2", "3"], 2), q("bad", ["1"], 5)];
    expect(rushQuestion(qs, 0)?.prompt).toBe("a");
    expect(rushQuestion(qs, 1)?.prompt).toBe("b");
    expect(rushQuestion([q("essay", [], null)], 0)).toBeNull();
  });
});

import { pickGeminiFallback } from "./ai-gemini.js";
describe("🛟 Gemini fallback discovery", () => {
  const m = (name: string, acts = ["generateContent"]) => ({ name: `models/${name}`, supportedActions: acts });
  it("picks the newest stable full flash that can generate", () => {
    const list = [m("gemini-2.5-flash"), m("gemini-3.8-flash"), m("gemini-3.8-flash-lite"), m("gemini-4-flash-preview"), m("gemini-3.8-flash-tts"), m("text-embedding-004", ["embedContent"]), m("gemini-4-pro")];
    expect(pickGeminiFallback(list)).toBe("gemini-3.8-flash");
  });
  it("skips models known to be missing, and falls back to lite / preview", () => {
    expect(pickGeminiFallback([m("gemini-3.8-flash"), m("gemini-3.8-flash-lite")], new Set(["gemini-3.8-flash"]))).toBe("gemini-3.8-flash-lite");
    expect(pickGeminiFallback([m("gemini-4-flash-preview")])).toBe("gemini-4-flash-preview");
    expect(pickGeminiFallback([m("gemini-4-pro")])).toBeNull();
  });
});

import { chainChat, chainProviders } from "./ai-chain.js";
import { vi } from "vitest";
describe("🔀 several models on one key", () => {
  it("expands GitHub Models / OpenRouter into one entry per model, main models of every provider first", () => {
    const list = chainProviders({ GITHUB_MODELS_TOKEN: "g", GROQ_API_KEY: "q" } as NodeJS.ProcessEnv).map((p) => p.name);
    expect(list.slice(0, 2).sort()).toEqual(["github", "groq"]);
    expect(list).toContain("github~2");
    expect(list.indexOf("github~2")).toBeGreaterThan(list.indexOf("groq"));
  });
  it("<NAME>_MODELS replaces the list", () => {
    const list = chainProviders({ GITHUB_MODELS_TOKEN: "g", GITHUB_MODELS: "a/x, b/y" } as NodeJS.ProcessEnv);
    expect(list.map((p) => p.model)).toEqual(["a/x", "b/y"]);
  });
  it("a used-up model moves to the next model on the same key; a bad key rests them all", async () => {
    _resetBreakers();
    vi.stubEnv("GITHUB_MODELS_TOKEN", "g");
    vi.stubEnv("GITHUB_MODELS", "m/one,m/two");
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response("{}", { status: 429 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ model: "m/two", choices: [{ message: { content: "من الموديل التاني" } }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(chainChat({ system: "s", history: [], question: "q" })).resolves.toMatchObject({ text: "من الموديل التاني", provider: "github~2" });
    _resetBreakers();
    fetchMock.mockReset().mockResolvedValue(new Response("{}", { status: 401 }));
    await expect(chainChat({ system: "s", history: [], question: "q" })).rejects.toBeTruthy();
    expect(resting("github")).toBe(true);
    expect(resting("github~2")).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1); // the 2nd model wasn't even tried with the bad key
    vi.unstubAllEnvs(); vi.unstubAllGlobals();
  });
});
