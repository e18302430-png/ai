import { beforeEach, describe, expect, it } from "vitest";
import { _resetShots, modelHealth, recordShot } from "./ai-chain.js";

describe("model health (Ch.16)", () => {
  beforeEach(() => _resetShots());
  it("counts success, timeouts and rate limits, and p50/p95 of good answers", () => {
    for (let i = 1; i <= 8; i++) recordShot("groq", i * 100, "ok");
    recordShot("groq", 50_000, "timeout");
    recordShot("groq", 20, "rate");
    const h = modelHealth("groq");
    expect(h).toMatchObject({ calls: 10, successRate: 80, timeouts: 1, rateLimited: 1, errors: 0 });
    expect(h.p50Ms).toBe(500);
    expect(h.p95Ms).toBe(800);
  });
  it("keeps only the last 100 calls, and knows nothing about an unused provider", () => {
    for (let i = 0; i < 150; i++) recordShot("nvidia", 10, i < 50 ? "error" : "ok");
    expect(modelHealth("nvidia")).toMatchObject({ calls: 100, successRate: 100 });
    expect(modelHealth("none")).toMatchObject({ calls: 0, successRate: null, p50Ms: null });
  });
});
