import { afterEach, describe, expect, it, vi } from "vitest";
import { chainVisionText, visionConfigured } from "./ai-chain.js";

const reply = (text: string) => new Response(JSON.stringify({ choices: [{ message: { content: text } }] }), { status: 200 });
const PAGE = "الدرس الأول: قانون أوم. الجهد يساوي التيار في المقاومة، وده بيتطبق على أي موصل فلزي عند ثبوت درجة الحرارة.";

describe("👁️ free vision with no paid key", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  it("an OpenRouter key alone can read a page; a used-up model rests and the next one answers", async () => {
    vi.stubEnv("GROQ_API_KEY", ""); vi.stubEnv("GITHUB_MODELS_TOKEN", ""); vi.stubEnv("NVIDIA_API_KEY", "");
    vi.stubEnv("OPENROUTER_API_KEY", "k");
    expect(visionConfigured()).toBe(true);
    const models: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_u: string, init: RequestInit) => {
      const m = JSON.parse(String(init.body)).model as string;
      models.push(m);
      return m.includes("gemma") ? new Response("quota", { status: 429 }) : reply(PAGE);
    }));
    const img = { mime: "image/png", b64: "aGVsbG8=" };
    const a = await chainVisionText({ system: "s", prompt: "p", image: img, maxTokens: 100 });
    expect(a.text).toBe(PAGE);
    expect(a.provider).toContain("openrouter");
    models.length = 0;
    await chainVisionText({ system: "s", prompt: "p", image: img, maxTokens: 100 });
    expect(models.some((m) => m.includes("gemma"))).toBe(false); // resting: not asked again for every page
  });
});

describe("👁️ one deadline per page", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  it("stops walking the list once the page's time is spent", async () => {
    vi.stubEnv("GROQ_API_KEY", ""); vi.stubEnv("GITHUB_MODELS_TOKEN", ""); vi.stubEnv("NVIDIA_API_KEY", "");
    vi.stubEnv("OPENROUTER_API_KEY", "k"); vi.stubEnv("OPENROUTER_VISION_MODELS", "a/slow1,a/slow2,a/slow3");
    let calls = 0;
    vi.stubGlobal("fetch", vi.fn(async () => { calls++; await new Promise((r) => setTimeout(r, 30)); return new Response("busy", { status: 500 }); }));
    await expect(chainVisionText({ system: "s", prompt: "p", image: { mime: "image/png", b64: "aGk=" }, maxTokens: 10, budgetMs: 5_020 })).rejects.toBeTruthy();
    expect(calls).toBeLessThan(3);
  });
});
