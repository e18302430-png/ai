import { afterEach, describe, expect, it, vi } from "vitest";
import { claudeCreditStatus, claudeResting, isClaudeOutOfCredit, resetClaudeCredit, restClaude } from "./claudeCredit.js";

const err = (status: number, message: string) => Object.assign(new Error(message), { status });

describe("«💳 رصيد Claude خلص»", () => {
  afterEach(() => {
    resetClaudeCredit();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("knows a «no credit» or «spend limit» answer from a bad file or a normal busy 429", () => {
    expect(isClaudeOutOfCredit(err(400, "400 Your credit balance is too low to access the Anthropic API."))).toBe(true);
    expect(isClaudeOutOfCredit(err(400, "400 You have reached your specified API usage limits. You will regain access on 2027-01-01."))).toBe(true);
    expect(isClaudeOutOfCredit(err(402, "402 Payment Required"))).toBe(true);
    expect(isClaudeOutOfCredit(err(400, "400 messages.0.content.1: PDF could not be read"))).toBe(false);
    expect(isClaudeOutOfCredit(err(429, "429 This request would exceed the rate limit for your organization"))).toBe(false);
    expect(isClaudeOutOfCredit(new Error("network down"))).toBe(false);
    expect(isClaudeOutOfCredit(undefined)).toBe(false);
  });

  it("rests Claude for CLAUDE_CREDIT_REST_MIN minutes (30 by default), then lets it try again", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const t = 1_000_000;
    restClaude(t);
    expect(claudeResting(t + 29 * 60_000)).toBe(true);
    expect(claudeResting(t + 31 * 60_000)).toBe(false);
    expect(claudeCreditStatus(t + 60_000)).toEqual({ out: true, restSeconds: 29 * 60 });
    vi.stubEnv("CLAUDE_CREDIT_REST_MIN", "5");
    restClaude(t);
    expect(claudeResting(t + 6 * 60_000)).toBe(false);
    expect(claudeCreditStatus(t + 6 * 60_000)).toEqual({ out: false, restSeconds: 0 });
  });
});
