import { describe, expect, it } from "vitest";
import { z } from "zod";
import { geminiAudioMime, toGeminiSchema } from "./ai-gemini.js";

describe("Gemini provider helpers", () => {
  it("converts zod JSON Schema: nullable → type array, drops $schema/additionalProperties", () => {
    const js = z.toJSONSchema(z.object({ n: z.number().nullable(), s: z.string() })) as Record<string, unknown>;
    const g = toGeminiSchema(js) as { properties: Record<string, { type: unknown }>; additionalProperties?: unknown; $schema?: unknown };
    expect(g.$schema).toBeUndefined();
    expect(g.additionalProperties).toBeUndefined();
    expect(g.properties.n.type).toEqual(["number", "null"]);
    expect(g.properties.s.type).toBe("string");
  });
  it("maps phone recordings to Gemini audio types", () => {
    expect(geminiAudioMime("audio/webm;codecs=opus")).toBe("audio/webm");
    expect(geminiAudioMime("audio/x-m4a")).toBe("audio/mp4");
    expect(geminiAudioMime("audio/amr")).toBeUndefined();
  });
});

describe("chat turns for Gemini", () => {
  it("alternates roles, starts with the user and folds a trailing user turn into the question", async () => {
    const { chatContents } = await import("./ai-gemini.js");
    const c = chatContents([{ role: "assistant", content: "hi" }, { role: "user", content: "a" }, { role: "user", content: "b" }, { role: "assistant", content: "c" }, { role: "user", content: "d" }], "q");
    expect(c.map((x) => x.role)).toEqual(["user", "model", "user"]);
    expect(c[0].parts![0].text).toBe("a\n\nb");
    expect(c[2].parts![0].text).toBe("d\n\nq");
  });
});

describe("«حصة اليوم» and the Gemini pool", async () => {
  const { isDailyQuota, nextReset, pickGeminiPool, markSpent, isSpent, _resetSpent } = await import("./ai-gemini.js");
  it("tells a daily-quota 429 from a per-minute one", () => {
    expect(isDailyQuota("Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 20")).toBe(true);
    expect(isDailyQuota("GenerateRequestsPerDayPerProjectPerModel-FreeTier")).toBe(true);
    expect(isDailyQuota("GenerateRequestsPerMinutePerProjectPerModel-FreeTier")).toBe(false);
  });
  it("a spent model is skipped until 08:00 UTC", () => {
    _resetSpent();
    const now = Date.UTC(2026, 11, 10, 17, 0);
    expect(nextReset(now)).toBe(Date.UTC(2026, 11, 11, 8, 0));
    expect(nextReset(Date.UTC(2026, 11, 10, 3, 0))).toBe(Date.UTC(2026, 11, 10, 8, 0));
    markSpent("m1", now);
    expect(isSpent("m1", now + 3_600_000)).toBe(true);
    expect(isSpent("m1", Date.UTC(2026, 11, 11, 8, 1))).toBe(false);
    _resetSpent();
  });
  it("the pool keeps general Gemini text models, newest first, stable before preview", () => {
    const g = (name: string) => ({ name: `models/${name}`, supportedActions: ["generateContent"] });
    const pool = pickGeminiPool([g("gemini-2.5-flash"), g("gemini-3.8-flash"), g("gemini-3.8-flash-lite"), g("gemini-3.8-flash-preview-tts"), g("gemma-3-27b-it"), g("gemini-embedding-001"), { name: "models/gemini-3.8-pro", supportedActions: ["countTokens"] }, g("gemini-3.8-flash-preview")]);
    expect(pool).toEqual(["gemini-3.8-flash", "gemini-3.8-flash-lite", "gemini-3.8-flash-preview", "gemini-2.5-flash"]);
  });
});

describe("Gemini key/billing 400s are ours, not the student's file", async () => {
  const { isGeminiAccountError } = await import("./ai-gemini.js");
  it("spots a bad key, billing or an unsupported location", () => {
    expect(isGeminiAccountError('{"error":{"code":400,"message":"API key not valid. Please pass a valid API key.","status":"INVALID_ARGUMENT","details":[{"reason":"API_KEY_INVALID"}]}}')).toBe(true);
    expect(isGeminiAccountError("FAILED_PRECONDITION: User location is not supported for the API use.")).toBe(true);
    expect(isGeminiAccountError("Billing account is not active")).toBe(true);
  });
  it("leaves a real bad-file 400 alone", () => {
    expect(isGeminiAccountError("Request contains an invalid argument.")).toBe(false);
    expect(isGeminiAccountError("Unable to process input image. Please retry or report in https://developers.generativeai.google/guide/troubleshooting")).toBe(false);
    expect(isGeminiAccountError(undefined)).toBe(false);
  });
});
