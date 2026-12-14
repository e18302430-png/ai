/**
 * «📸 صورة والـ Gemini خلص»: a student uploads only phone photos while Gemini's free quota is spent and the free
 * vision models can't read them (busy / junk). That's OUR capacity, not a bad photo: the analysis must go to the
 * retry queue (rate_limited, refunded), never «ملف مش مقروء — صوّر أوضح».
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

process.env.NODE_ENV = "test";
delete process.env.MOCK_AI;
for (const k of Object.keys(process.env)) if (/^(ANTHROPIC_|CLAUDE_CODE_|CEREBRAS_|MISTRAL_|OPENROUTER_|NVIDIA_|SAMBANOVA_|CLOUDFLARE_|HF_|ZAI_|GITHUB_MODELS|XAI_|TOGETHER_|COHERE_|LLM7_|OLLAMA_|TYPHOON_|DEEPSEEK_|OPENAI_|GROQ_)/.test(k)) delete process.env[k];
process.env.GEMINI_API_KEY = "test-gemini";
process.env.GEMINI_POOL = "off";
process.env.GEMINI_OVERLOAD_CHAIN = "gemini-a,gemini-b-lite";
process.env.GROQ_API_KEY = "test-groq";
process.env.OPENROUTER_API_KEY = "test-or";

let mode: "busy" | "junk" | "empty_topics" = "busy";
vi.stubGlobal("fetch", async (_input: RequestInfo | URL, init?: RequestInit) => {
  const raw = String(init?.body ?? "{}");
  const isVision = raw.includes("image_url");
  if (mode === "busy") return new Response(JSON.stringify({ error: { message: "busy" } }), { status: 429 });
  if (isVision) return new Response(JSON.stringify({ choices: [{ message: { content: mode === "junk" ? "..." : "الصورة دي مش واضحة كفاية عشان أقرا النص اللي فيها، فيه ظل وانعكاس على الورقة. ".repeat(6) } }] }), { status: 200 });
  const out = { course_title: "", detected_language: "ar", topics: [], past_exams: [], files: [], examiner_style: { summary: "", type_mix: [], typical_question_count: null, typical_duration_minutes: null, repeats_questions: false } };
  return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(out) } }], usage: { prompt_tokens: 1, completion_tokens: 1 } }), { status: 200, headers: { "content-type": "application/json" } });
});

const engine = await import("./engine.js");
const gem = await import("./ai-gemini.js");
const chain = await import("./ai-chain.js");
engine.memory.store = null as never;

// A tiny valid PNG (1×1).
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const files = [{ buffer: png, mimetype: "image/png", originalname: "page1.png" }, { buffer: png, mimetype: "image/png", originalname: "page2.png" }];
const meta = { level: "thanaweya", track: "علمي رياضة", subject: "الفيزياء", teacher: "", hints: "", lang: "ar", out: "auto", examDate: "", files: [{ kind: "lecture", label: "١" }, { kind: "lecture", label: "٢" }], share_exams: false } as never;

beforeEach(() => {
  gem._resetSpent();
  for (const m of ["gemini-a", "gemini-b-lite"]) gem.markSpent(m);
  (chain as { _resetBreakers?: () => void })._resetBreakers?.();
});

describe("photos while Gemini is out", () => {
  for (const m of ["busy", "junk", "empty_topics"] as const) {
    it(`free vision ${m} → queued (rate_limited), not «unreadable»`, async () => {
      mode = m;
      expect(gem.geminiHasQuota()).toBe(false);
      const err = await engine.analyze(files, meta).then(() => null, (e) => e as { code?: string; message?: string });
      expect(err?.code, err?.message).toBe("rate_limited");
    }, 120_000);
  }
});

describe("photos while Gemini is working", () => {
  it("no topics with Gemini available → still «unreadable» (a real unclear photo)", async () => {
    gem._resetSpent();
    mode = "empty_topics";
    const err = await engine.analyze(files, meta).then(() => null, (e) => e as { code?: string });
    expect(err?.code).not.toBe("rate_limited");
  }, 120_000);
});
