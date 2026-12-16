import { afterEach, describe, expect, it, vi } from "vitest";

const provider = vi.hoisted(() => ({ gemini: vi.fn(), claude: vi.fn() }));
vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    beta = { messages: { create: provider.claude } };
    static RateLimitError = class extends Error {};
    static APIError = class extends Error {};
  },
}));
vi.mock("./ai-gemini.js", async (importOriginal) => ({
  ...await importOriginal<typeof import("./ai-gemini.js")>(),
  geminiChat: provider.gemini,
}));

import { GeminiError } from "./ai-gemini.js";
import { _resetBreakers } from "./ai-chain.js";
import { generalLearn } from "./engine.js";
import { claudeResting, resetClaudeCredit } from "./claudeCredit.js";

const question = {
  action: "ask", stage: "Egyptian secondary", subject: "Physics", lesson: "Ohm's law",
  question: "Why did the current drop?", history: [], lang: "en",
} as const;

describe("teaching provider routing", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetAllMocks();
    resetClaudeCredit();
  });

  function configureClaude() {
    vi.stubEnv("MOCK_AI", "0");
    vi.stubEnv("ANTHROPIC_API_KEY", "test-only");
    provider.claude.mockResolvedValue({
      model: "claude-test", stop_reason: "end_turn", content: [{ type: "text", text: "Current is inversely proportional to resistance at fixed voltage." }],
      usage: { input_tokens: 14, output_tokens: 12 },
    });
  }

  it("calls the configured Claude adapter for general teaching without Gemini", async () => {
    configureClaude();
    vi.stubEnv("GEMINI_API_KEY", "");
    const observe = vi.fn();
    await expect(generalLearn({ ...question, history: [], observe })).resolves.toContain("fixed voltage");
    expect(provider.gemini).not.toHaveBeenCalled();
    expect(observe).toHaveBeenCalledWith(expect.objectContaining({ provider: "claude", servedModel: "claude-test", input: 14, output: 12 }));
  });

  it("only falls back on transient Gemini failures when explicitly enabled", async () => {
    configureClaude();
    vi.stubEnv("GEMINI_API_KEY", "test-only");
    vi.stubEnv("TUTOR_CLAUDE_FALLBACK", "0");
    provider.gemini.mockRejectedValue(new GeminiError("rate_limited", "busy"));
    await expect(generalLearn({ ...question, history: [] })).rejects.toMatchObject({ code: "rate_limited" });
    expect(provider.claude).not.toHaveBeenCalled();
    vi.stubEnv("TUTOR_CLAUDE_FALLBACK", "1");
    await expect(generalLearn({ ...question, history: [] })).resolves.toContain("fixed voltage");
    expect(provider.claude).toHaveBeenCalledTimes(1);
    provider.gemini.mockRejectedValue(new GeminiError("refused", "refused"));
    await expect(generalLearn({ ...question, history: [] })).rejects.toMatchObject({ code: "refused" });
    expect(provider.claude).toHaveBeenCalledTimes(1);
  });

  it("Claude out of credit: «busy» (not a broken answer), and Claude rests instead of being asked again", async () => {
    configureClaude();
    vi.stubEnv("GEMINI_API_KEY", "");
    const noCredit = Object.assign(new Error('400 {"type":"error","error":{"type":"invalid_request_error","message":"Your credit balance is too low to access the Anthropic API."}}'), { status: 400 });
    provider.claude.mockRejectedValue(noCredit);
    await expect(generalLearn({ ...question, history: [] })).rejects.toMatchObject({ code: "rate_limited" });
    expect(claudeResting()).toBe(true);
    await expect(generalLearn({ ...question, history: [] })).rejects.toMatchObject({ code: "rate_limited" });
    expect(provider.claude).toHaveBeenCalledTimes(1);
  });

  it("hands a busy Gemini to the free chain before any paid Claude", async () => {
    _resetBreakers();
    configureClaude();
    vi.stubEnv("GEMINI_API_KEY", "test-only");
    vi.stubEnv("GROQ_API_KEY", "test-only");
    vi.stubEnv("TUTOR_CLAUDE_FALLBACK", "1");
    provider.gemini.mockRejectedValue(new GeminiError("rate_limited", "busy"));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ model: "gpt-oss", choices: [{ message: { content: "Ohm: V = IR." } }] }), { status: 200 })));
    const observe = vi.fn();
    await expect(generalLearn({ ...question, history: [], observe })).resolves.toBe("Ohm: V = IR.");
    expect(provider.claude).not.toHaveBeenCalled();
    expect(observe).toHaveBeenCalledWith(expect.objectContaining({ provider: "chain" }));
    vi.unstubAllGlobals();
  });
});
