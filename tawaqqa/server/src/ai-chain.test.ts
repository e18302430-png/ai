import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { _resetBreakers, adviceFor, chainChat, chainProviders, chainStructured, cleanKey, extractJson, pickModel, resting, sizeOf, sweepChain } from "./ai-chain.js";

const ok = (content: string) => new Response(JSON.stringify({ model: "m", choices: [{ message: { content } }], usage: { prompt_tokens: 5, completion_tokens: 3 } }), { status: 200 });

describe("AI chain", () => {
  beforeEach(() => _resetBreakers());
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it("puts paid providers after free ones even when AI_ORDER names them first", () => {
    const env = { XAI_API_KEY: "x", GROQ_API_KEY: "a", MISTRAL_API_KEY: "b", AI_ORDER: "xai,mistral" } as NodeJS.ProcessEnv;
    expect(chainProviders(env).map((p) => p.name)).toEqual(["mistral", "groq", "xai"]);
    expect(chainProviders({ ...env, AI_PAID_FIRST: "1" }).map((p) => p.name)).toEqual(["xai", "mistral", "groq"]);
  });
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

  it("a 200 that isn't an AI reply (a bare «OK») rests that provider an hour and moves on", async () => {
    vi.stubEnv("GROQ_API_KEY", "a");
    vi.stubEnv("CEREBRAS_API_KEY", "b");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response("OK\n", { status: 200 })).mockResolvedValueOnce(ok("تمام")));
    const r = await chainChat({ system: "s", history: [], question: "q" });
    expect(r).toMatchObject({ text: "تمام", provider: "cerebras" });
    expect(resting("groq")).toBe(true);
    expect(resting("groq", Date.now() + 50 * 60_000)).toBe(true);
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

describe("self-healing chain", () => {
  beforeEach(() => _resetBreakers());
  afterEach(() => { vi.unstubAllGlobals(); delete process.env.SAMBANOVA_API_KEY; delete process.env.OPENROUTER_API_KEY; });

  it("keys lose invisible characters, quotes and a pasted 'Bearer '", () => {
    expect(cleanKey(' "gsk_abc​123"\n')).toBe("gsk_abc123");
    expect(cleanKey("Bearer sk-1")).toBe("sk-1");
  });

  it("picks a current chat model when the configured one is retired", () => {
    expect(pickModel(["Meta-Llama-Guard-3-8B", "DeepSeek-V3.1", "Meta-Llama-3.3-70B-Instruct-v2", "whisper-large"], "sambanova")).toBe("Meta-Llama-3.3-70B-Instruct-v2");
    expect(pickModel(["openai/gpt-oss-120b", "qwen/qwen3-235b:free", "meta-llama/llama-3.3-70b-instruct:free"], "openrouter")).toBe("meta-llama/llama-3.3-70b-instruct:free");
    expect(pickModel(["text-embedding-3"], "nvidia")).toBeNull();
  });
  it("OVH and OpenTyphoon join the chain only when their keys exist", () => {
    for (const k of Object.keys(process.env)) if (/_API_KEY$|_TOKEN$|^AI_ORDER$/.test(k)) vi.stubEnv(k, "");
    expect(chainProviders().some((p) => p.name.startsWith("ovh") || p.name.startsWith("typhoon"))).toBe(false);
    vi.stubEnv("OVH_AI_ENDPOINTS_ACCESS_TOKEN", "o");
    vi.stubEnv("TYPHOON_API_KEY", "t");
    const names = chainProviders().map((p) => `${p.name}=${p.model}`);
    expect(names).toContain("ovh=Meta-Llama-3_3-70B-Instruct");
    expect(names.filter((n) => n.startsWith("ovh")).length).toBe(4);
    expect(names).toContain("typhoon=typhoon-v2.5-30b-a3b-instruct");
    vi.unstubAllEnvs();
    // OpenRouter's free list after the big names left: never a 1.7B model or a tool-call router.
    expect(sizeOf("liquid/lfm-3-1.7b:free")).toBe(1.7);
    expect(sizeOf("qwen/qwen3-30b-a3b:free")).toBe(30);
    expect(sizeOf("meta/muse-ember-1.1:free")).toBeNull();
    const free = ["scaledown/toolcall:free", "liquid/lfm-3-1.7b:free", "recursive/flint-latest:free", "meta/muse-ember-1.1:free"];
    expect(pickModel(free, "openrouter", new Set(), { "meta/muse-ember-1.1:free": 131072, "recursive/flint-latest:free": 8192 })).toBe("meta/muse-ember-1.1:free");
    expect(pickModel([...free, "acme/big-model-120b:free"], "openrouter")).toBe("acme/big-model-120b:free");
    expect(pickModel(["liquid/lfm-3-1.7b:free", "scaledown/toolcall:free"], "openrouter")).toBeNull();
    expect(pickModel(["acme/phi-5-mini-3b", "acme/foo-49b"], "nvidia")).toBe("acme/foo-49b");
  });

  it("410 Gone → asks /models, switches model, and answers in the same call", async () => {
    process.env.SAMBANOVA_API_KEY = "k";
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).endsWith("/models")) return new Response(JSON.stringify({ data: [{ id: "gpt-oss-120b" }, { id: "Whisper-Large-v3" }] }), { status: 200 });
      const model = JSON.parse(String(init?.body)).model;
      if (model === "Meta-Llama-3.3-70B-Instruct") return new Response("{}", { status: 410 });
      return new Response(JSON.stringify({ model, choices: [{ message: { content: "تمام" } }] }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const r = await chainChat({ system: "s", history: [], question: "q" });
    expect(r.text).toBe("تمام");
    expect(chainProviders().find((p) => p.name === "sambanova")?.model).toBe("gpt-oss-120b"); // remembered
  });

  it("an empty answer marks that model bad and switches to another one on the same key", async () => {
    process.env.SAMBANOVA_API_KEY = "k";
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).endsWith("/models")) return new Response(JSON.stringify({ data: [{ id: "Meta-Llama-3.3-70B-Instruct" }, { id: "Qwen3-235B-A22B" }] }), { status: 200 });
      const model = JSON.parse(String(init?.body)).model;
      if (model === "Meta-Llama-3.3-70B-Instruct") return new Response(JSON.stringify({ model, choices: [{ message: { content: "" } }] }), { status: 200 });
      return new Response(JSON.stringify({ model, choices: [{ message: { content: "تمام" } }] }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const r = await chainChat({ system: "s", history: [], question: "q" });
    expect(r.text).toBe("تمام");
    expect(chainProviders().find((p) => p.name === "sambanova")?.model).toBe("Qwen3-235B-A22B");
  });

  it("advice explains what the owner should do", () => {
    expect(adviceFor("cerebras", "401 bad key")).toContain("CEREBRAS_API_KEY");
    expect(adviceFor("mistral", "402 busy / quota")).toContain("Experiment");
    expect(adviceFor("groq", "network: Cannot convert argument to a ByteString")).toContain("حرف مخفي");
  });
});

describe("custom provider (paid Gemini through OpenRouter)", () => {
  it("reads CUSTOM_AI_MODEL and CUSTOM_AI_MAX_CHARS", () => {
    const p = chainProviders({ CUSTOM_AI_KEY: "k", CUSTOM_AI_BASE_URL: "https://openrouter.ai/api/v1", CUSTOM_AI_MODEL: "google/gemini-2.5-flash", CUSTOM_AI_MAX_CHARS: "300000", AI_ORDER: "custom" } as NodeJS.ProcessEnv);
    expect(p[0]).toMatchObject({ base_name: "custom", model: "google/gemini-2.5-flash", maxChars: 300000 });
  });
});

describe("AI chain: stays up when everything just blipped", () => {
  beforeEach(() => _resetBreakers());
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it("all providers resting from a short 5xx blip → tries them again instead of failing at once", async () => {
    vi.stubEnv("GROQ_API_KEY", "a");
    vi.stubEnv("CEREBRAS_API_KEY", "b");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 503 })));
    await expect(chainChat({ system: "s", history: [], question: "q" })).rejects.toThrow();
    expect(resting("groq") && resting("cerebras")).toBe(true);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ok("رجعت")));
    const r = await chainChat({ system: "s", history: [], question: "q" });
    expect(r.text).toBe("رجعت");
    expect(resting(r.provider)).toBe(false);
  });

  it("never retries a provider resting for a bad key or quota", async () => {
    vi.stubEnv("GROQ_API_KEY", "a");
    vi.stubEnv("CEREBRAS_API_KEY", "b");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response("{}", { status: 401 })).mockResolvedValueOnce(new Response("{}", { status: 429 })));
    await expect(chainChat({ system: "s", history: [], question: "q" })).rejects.toThrow();
    const f = vi.fn().mockResolvedValue(ok("x"));
    vi.stubGlobal("fetch", f);
    await expect(chainChat({ system: "s", history: [], question: "q" })).rejects.toThrow();
    expect(f).not.toHaveBeenCalled();
  });

  it("AI_LAST_RESORT=off keeps the old fail-fast behaviour", async () => {
    vi.stubEnv("GROQ_API_KEY", "a");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 503 })));
    await expect(chainChat({ system: "s", history: [], question: "q" })).rejects.toThrow();
    vi.stubEnv("AI_LAST_RESORT", "off");
    const f = vi.fn().mockResolvedValue(ok("x"));
    vi.stubGlobal("fetch", f);
    await expect(chainChat({ system: "s", history: [], question: "q" })).rejects.toThrow();
    expect(f).not.toHaveBeenCalled();
  });
});

describe("AI chain: hourly sweep benches dead providers before students hit them", () => {
  beforeEach(() => _resetBreakers());
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it("a bad key is rested, a healthy one stays up, a resting one isn't called", async () => {
    vi.stubEnv("GROQ_API_KEY", "a");
    vi.stubEnv("CEREBRAS_API_KEY", "b");
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (String(url).includes("groq") ? new Response("{}", { status: 401 }) : ok("تمام"))));
    const r = await sweepChain();
    expect(r.find((x) => x.name === "groq")).toMatchObject({ ok: false });
    expect(r.find((x) => x.name === "cerebras")).toMatchObject({ ok: true });
    expect(resting("groq")).toBe(true);
    expect(resting("cerebras")).toBe(false);
    const f = vi.fn(async () => ok("تمام"));
    vi.stubGlobal("fetch", f);
    const again = await sweepChain();
    expect(again.map((x) => x.name)).toEqual(["cerebras"]);
    expect(f).toHaveBeenCalledTimes(1);
  });
});

describe("AI chain sweep spares quotas", () => {
  beforeEach(() => _resetBreakers());
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  it("skips paid providers", async () => {
    vi.stubEnv("GROQ_API_KEY", "a");
    vi.stubEnv("XAI_API_KEY", "x");
    const f = vi.fn(async () => ok("تمام"));
    vi.stubGlobal("fetch", f);
    const r = await sweepChain();
    expect(r.map((x) => x.name)).toEqual(["groq"]);
    expect(f).toHaveBeenCalledTimes(1);
  });
});
