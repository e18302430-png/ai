import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { _resetSpent, markSpent } from "./ai-gemini.js";
import { _resetBreakers } from "./ai-chain.js";
import { _callStructuredForTest as callStructured } from "./engine.js";

const ok = (content: string) => new Response(JSON.stringify({ model: "m", choices: [{ message: { content } }] }), { status: 200 });
const img = { type: "image" as const, source: { type: "base64" as const, media_type: "image/jpeg" as const, data: "AAAA" } };
const args = (text: string) => ({ model: "m", system: "s", content: [{ type: "text" as const, text }, img], schema: z.object({ n: z.number() }), jsonSchema: {}, effort: "low" as const, maxTokens: 100 });

function geminiAllSpent() {
  vi.stubEnv("MOCK_AI", "0");
  vi.stubEnv("GEMINI_API_KEY", "x");
  vi.stubEnv("GEMINI_POOL", "off");
  vi.stubEnv("GEMINI_OVERLOAD_CHAIN", "gemini-3.8-flash,gemini-3.5-flash-lite");
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  vi.stubEnv("ANTHROPIC_AUTH_TOKEN", "");
  vi.stubEnv("GROQ_API_KEY", "a");
  markSpent("gemini-3.8-flash");
  markSpent("gemini-3.5-flash-lite");
}

beforeEach(() => { _resetBreakers(); _resetSpent(); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); _resetSpent(); });

describe("«ماتوقفش الطالب» — Gemini out + a photo nobody can read now", () => {
  it("analyses what WAS read (no queue) and says how many files weren't", async () => {
    geminiAllSpent();
    const fetchMock = vi.fn().mockResolvedValue(ok('{"n": 1}'));
    vi.stubGlobal("fetch", fetchMock);
    const r = await callStructured(args("محاضرة الاتزان الكيميائي. ".repeat(40)));
    expect(r.data.n).toBe(1);
    expect(r.partial).toBe(1);
    expect(String(fetchMock.mock.calls[0][1]?.body)).toContain("could not be read");
  });
  it("almost nothing readable → still «busy, retry later» (the queue), never an empty analysis", async () => {
    geminiAllSpent();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ok('{"n": 1}')));
    await expect(callStructured(args("صورة محاضرة"))).rejects.toMatchObject({ code: "rate_limited" });
  });
});
