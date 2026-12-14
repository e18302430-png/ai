import { afterEach, describe, expect, it, vi } from "vitest";

const provider = vi.hoisted(() => ({ gemini: vi.fn() }));
vi.mock("./ai-gemini.js", async (importOriginal) => ({
  ...await importOriginal<typeof import("./ai-gemini.js")>(),
  geminiChat: provider.gemini,
}));

import { _resetBreakers, chainChat } from "./ai-chain.js";
import { generalLearn } from "./engine.js";

const q = { action: "ask", stage: "s", subject: "Physics", lesson: "Ohm", question: "why?", history: [], lang: "en" } as const;
const ok = (content: string) => new Response(JSON.stringify({ model: "m", choices: [{ message: { content } }] }), { status: 200 });

describe("the AI never leaves a student hanging", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetAllMocks(); });

  it("a slow Gemini is overtaken by the free chain after the hedge delay", async () => {
    _resetBreakers();
    vi.stubEnv("MOCK_AI", "0");
    vi.stubEnv("GEMINI_API_KEY", "x");
    vi.stubEnv("GROQ_API_KEY", "x");
    vi.stubEnv("AI_HEDGE_MS", "50");
    provider.gemini.mockImplementation(() => new Promise((r) => setTimeout(() => r({ text: "late", usage: {}, model: "g" }), 2000)));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ok("fast answer")));
    const t0 = Date.now();
    await expect(generalLearn({ ...q })).resolves.toBe("fast answer");
    expect(Date.now() - t0).toBeLessThan(1500);
  });

  it("a fast Gemini answers alone — the chain is never called", async () => {
    _resetBreakers();
    vi.stubEnv("MOCK_AI", "0");
    vi.stubEnv("GEMINI_API_KEY", "x");
    vi.stubEnv("GROQ_API_KEY", "x");
    vi.stubEnv("AI_HEDGE_MS", "200");
    vi.stubEnv("GEMINI_RESERVE", "off");
    provider.gemini.mockResolvedValue({ text: "gemini answer", usage: {}, model: "g" });
    const fetchMock = vi.fn().mockResolvedValue(ok("chain"));
    vi.stubGlobal("fetch", fetchMock);
    await expect(generalLearn({ ...q })).resolves.toBe("gemini answer");
    await new Promise((r) => setTimeout(r, 300));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reserve mode: the free chain answers and Gemini is never spent", async () => {
    _resetBreakers();
    vi.stubEnv("MOCK_AI", "0");
    vi.stubEnv("GEMINI_API_KEY", "x");
    vi.stubEnv("GROQ_API_KEY", "x");
    provider.gemini.mockResolvedValue({ text: "gemini answer", usage: {}, model: "g" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ok("chain answer")));
    await expect(generalLearn({ ...q })).resolves.toBe("chain answer");
    await new Promise((r) => setTimeout(r, 100));
    expect(provider.gemini).not.toHaveBeenCalled();
  });

  it("reserve mode: when the free chain fails, Gemini still answers", async () => {
    _resetBreakers();
    vi.stubEnv("MOCK_AI", "0");
    vi.stubEnv("GEMINI_API_KEY", "x");
    vi.stubEnv("GROQ_API_KEY", "x");
    provider.gemini.mockResolvedValue({ text: "gemini answer", usage: {}, model: "g" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("down", { status: 500 })));
    await expect(generalLearn({ ...q })).resolves.toBe("gemini answer");
  });

  it("fast chat races providers: a hanging one doesn't block a healthy one", async () => {
    _resetBreakers();
    vi.stubEnv("GROQ_API_KEY", "a");
    vi.stubEnv("CEREBRAS_API_KEY", "b");
    vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit) =>
      String(url).includes("groq")
        ? new Promise((_, rej) => init.signal?.addEventListener("abort", () => rej(new Error("aborted"))))
        : Promise.resolve(ok("cerebras wins"))));
    const t0 = Date.now();
    const r = await chainChat({ system: "s", history: [], question: "q", fast: true });
    expect(r).toMatchObject({ text: "cerebras wins", provider: "cerebras" });
    expect(Date.now() - t0).toBeLessThan(1000);
  });
});
