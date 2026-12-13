import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./track", () => ({ trackProblem: () => {}, trackVisit: () => {}, trackLimit: () => {} }));
vi.mock("./store", () => ({ getDeviceId: () => "dev" }));
vi.mock("./supabase", () => ({ cloud: true, supabase: null, accessToken: async () => "t", getSession: async () => null }));

describe("request ceiling", () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it("a POST that never answers ends as «timeout», not an endless spinner", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", (_u: string, init: RequestInit) => new Promise((_ok, fail) => {
      init.signal?.addEventListener("abort", () => fail(Object.assign(new Error("aborted"), { name: "AbortError" })));
    }));
    const { askAnything, CALL_CEILING_MS } = await import("./api");
    let calls = 0;
    vi.stubGlobal("fetch", (_u: string, init: RequestInit) => { calls++; return new Promise((_ok, fail) => {
      init.signal?.addEventListener("abort", () => fail(Object.assign(new Error("aborted"), { name: "AbortError" })));
    }); });
    const p = askAnything("سؤال", [], "ar").catch((e) => e);
    await vi.advanceTimersByTimeAsync(CALL_CEILING_MS.chat + 10);
    const e = await p;
    expect(e.code).toBe("timeout");
    // Not re-sent: the server may still be answering (no double charge, no second wait).
    await vi.advanceTimersByTimeAsync(10_000);
    expect(calls).toBe(1);
  });
});
