import { describe, expect, it } from "vitest";
import { platformVerdict, whyDown } from "./platformHealth";

const now = new Date("2026-12-11T15:00:00Z");
const spentGemini = { at: "2026-12-11T14:50:00Z", ok: false, status: 429 };
const row = (name: string, paid: boolean, resting = false, lastError: string | null = null) => ({ name, paid, resting, restSeconds: resting ? 120 : 0, lastError });

describe("platformVerdict", () => {
  it("green: Gemini spent but the paid AI is up", () => {
    const v = platformVerdict({ last_ai: spentGemini, services: { ai: "gemini", ai_chain: [row("xAI (Grok)", true), row("Groq", false, true)] } }, now);
    expect(v.level).toBe("green");
    expect(v.gemini.state).toBe("spent");
    expect(v.servingNow).toContain("xAI");
  });
  it("yellow: only free backups left", () => {
    const v = platformVerdict({ last_ai: spentGemini, services: { ai: "gemini", ai_chain: [row("xAI (Grok)", true, true, "402 credit"), row("Groq", false)] } }, now);
    expect(v.level).toBe("yellow");
    expect(v.paid[0].text).toContain("Billing");
  });
  it("red: nothing answers", () => {
    expect(platformVerdict({ last_ai: spentGemini, services: { ai: "gemini", ai_chain: [row("Groq", false, true)] } }, now).level).toBe("red");
  });
  it("a 429 from yesterday doesn't count as spent today", () => {
    expect(platformVerdict({ last_ai: { at: "2026-12-10T20:00:00Z", ok: false, status: 429 }, services: { ai: "gemini", ai_chain: [] } }, now).gemini.state).toBe("ok");
  });
  it("explains errors in plain words", () => {
    expect(whyDown("401 bad key", 0)).toContain("المفتاح");
  });
  it("busy: a recent 503 means Google is overloaded, not out of quota", () => {
    expect(platformVerdict({ last_ai: { at: "2026-12-11T14:55:00Z", ok: false, status: 503 }, services: { ai: "gemini", ai_chain: [] } }, now).gemini.state).toBe("busy");
  });
});
