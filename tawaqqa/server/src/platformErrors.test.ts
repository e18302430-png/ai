/** Production errors from the logs (Dec 2026): teacher voice 400, mail daily quota, Gemini names Google doesn't serve. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { needsInteractions, toPcm } from "./tts.js";
import { modelUsable } from "./ai-gemini.js";
import { isMailDailyQuota, mailResting, sendBatch, sendEmail, _resetMailRest } from "./reminders.js";

describe("teacher voice: newer Gemini TTS models", () => {
  it("knows the «speak through the Interactions API» error", () => {
    expect(needsInteractions({ status: 400, message: `Invalid JSON payload received. Unknown name "speechConfig" at 'generation_config': Cannot find field.` })).toBe(true);
    expect(needsInteractions({ status: 429, message: "Resource exhausted" })).toBe(false);
    expect(needsInteractions({ status: 400, message: "Request contains an invalid argument." })).toBe(false);
  });
  it("reads raw PCM and WAV the same way", () => {
    expect(toPcm({ raw: Buffer.alloc(8), mime: "audio/L16;codec=pcm;rate=24000", sampleRate: 16000 }).sampleRate).toBe(24000);
    expect(toPcm({ raw: Buffer.alloc(8), mime: "audio/l16", sampleRate: 24000 }).sampleRate).toBe(24000);
    const wav = Buffer.alloc(60);
    wav.write("RIFF", 0, "ascii");
    wav.writeUInt32LE(22050, 24);
    const r = toPcm({ raw: wav, mime: "audio/wav", sampleRate: 24000 });
    expect(r.sampleRate).toBe(22050);
    expect(r.pcm.length).toBe(16);
  });
});

describe("Gemini models Google doesn't serve to this key", () => {
  it("are skipped once the list is known, never before", () => {
    const known = new Set(["gemini-3.8-flash", "gemini-flash-lite-latest"]);
    expect(modelUsable("gemini-flash-latest", known, new Set())).toBe(false);
    expect(modelUsable("gemini-3.8-flash", known, new Set())).toBe(true);
    expect(modelUsable("gemini-4-argon", new Set(), new Set())).toBe(true);
    expect(modelUsable("gemini-3.8-flash", known, new Set(["gemini-3.8-flash"]))).toBe(false);
  });
});

describe("mail: Resend's daily quota", () => {
  const saved = process.env.RESEND_API_KEY;
  afterEach(() => {
    _resetMailRest();
    vi.unstubAllGlobals();
    saved === undefined ? delete process.env.RESEND_API_KEY : (process.env.RESEND_API_KEY = saved);
  });
  it("tells the daily quota from a per-second limit", () => {
    expect(isMailDailyQuota(429, '{"name":"daily_quota_exceeded","message":"You have reached your daily email sending quota."}')).toBe(true);
    expect(isMailDailyQuota(429, '{"name":"rate_limit_exceeded"}')).toBe(false);
  });
  it("after a daily-quota 429 mail rests: no more calls, and a batch never retries one by one", async () => {
    process.env.RESEND_API_KEY = "test";
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      calls.push(url);
      return new Response('{"name":"daily_quota_exceeded"}', { status: 429 });
    }));
    const msgs = [1, 2, 3].map((i) => ({ to: `s${i}@example.com`, subject: "x", html: "<p>x</p>" }));
    expect(await sendBatch(msgs)).toBe(0);
    expect(calls).toHaveLength(1);
    expect(mailResting()).toBe(true);
    expect(await sendEmail("s4@example.com", "x", "<p>x</p>")).toBe(false);
    expect(calls).toHaveLength(1);
  });
});
