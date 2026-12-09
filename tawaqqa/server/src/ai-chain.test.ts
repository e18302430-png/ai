import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { _resetBreakers, chainChat, chainProviders, chainStructured, extractJson, resting } from "./ai-chain.js";

const ok = (content: string) => new Response(JSON.stringify({ model: "m", choices: [{ message: { content } }], usage: { prompt_tokens: 5, completion_tokens: 3 } }), { status: 200 });

describe("AI chain", () => {
  beforeEach(() => _resetBreakers());
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it("only lists providers with a key, honouring AI_ORDER", () => {
    const env = { GROQ_API_KEY: "a", MISTRAL_API_KEY: "b", AI_ORDER: "mistral" } as NodeJS.ProcessEnv;
    expect(chainProviders(env).map((p) => p.name)).toEqual(["mistral", "groq"]);
    expect(chainProviders({} as NodeJS.ProcessEnv)).toEqual([]);
    expect(chainProviders({ GROQ_API_KEY: "a", GROQ_MODEL: "x" } as NodeJS.ProcessEnv)[0].model).toBe("x");
  });

  it("moves to the next provider when one is out of quota, and rests the busy one", async () => {
    vi.stubEnv("GROQ_API_KEY", "a");
    vi.stubEnv("CEREBRAS_API_KEY", "b");
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response("{}", { status: 429, headers: { "retry-after": "120" } }))
      .mockResolvedValueOnce(ok("أهلًا"));
    vi.stubGlobal("fetch", fetchMock);
    const r = await chainChat({ system: "s", history: [], question: "q" });
    expect(r).toMatchObject({ text: "أهلًا", provider: "cerebras" });
    expect(resting("groq")).toBe(true);
    // Second call skips the resting provider without asking it.
    fetchMock.mockResolvedValueOnce(ok("تاني"));
    await chainChat({ system: "s", history: [], question: "q" });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(String(fetchMock.mock.calls[2][0])).toContain("cerebras");
  });

  it("skips a provider whose JSON doesn't fit the schema", async () => {
    vi.stubEnv("GROQ_API_KEY", "a");
    vi.stubEnv("MISTRAL_API_KEY", "b");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(ok("not json")).mockResolvedValueOnce(ok("```json\n{\"n\": 3}\n```")));
    const r = await chainStructured({ system: "s", text: "t", schema: z.object({ n: z.number() }), jsonSchema: {}, maxTokens: 100 });
    expect(r).toMatchObject({ data: { n: 3 }, provider: "mistral" });
  });

  it("reports busy when every provider is out of quota", async () => {
    vi.stubEnv("GROQ_API_KEY", "a");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 429 })));
    await expect(chainChat({ system: "s", history: [], question: "q" })).rejects.toMatchObject({ code: "rate_limited" });
  });

  it("extracts JSON wrapped in prose", () => {
    expect(extractJson('تمام: {"a": 1} خلصت')).toEqual({ a: 1 });
  });
});

describe("chain self-test", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  it("reports who answered, who failed, and near-miss variable names", async () => {
    const { testChain } = await import("./ai-chain.js");
    vi.stubEnv("GROQ_API_KEY", "a");
    vi.stubEnv("MISTRAL_API_KEY", "b");
    vi.stubEnv("NVIDIA_KEY", "c");
    vi.stubEnv("CLOUDFLARE_API_TOKEN", "d");
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (String(url).includes("groq") ? ok("تمام") : new Response("{}", { status: 401 }))));
    const r = await testChain();
    expect(r.results.find((x) => x.name === "groq")).toMatchObject({ ok: true, reply: "تمام" });
    expect(r.results.find((x) => x.name === "mistral")).toMatchObject({ ok: false, error: "401 bad key" });
    expect(r.hints.join("\n")).toContain("NVIDIA_API_KEY");
    expect(r.hints.join("\n")).toContain("CLOUDFLARE_ACCOUNT_ID");
    expect(r.missing).toContain("NVIDIA");
  });
});
