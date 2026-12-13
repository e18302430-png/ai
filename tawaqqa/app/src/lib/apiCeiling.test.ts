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
    const p = askAnything("سؤال", [], "ar").catch((e) => e);
    await vi.advanceTimersByTimeAsync(CALL_CEILING_MS.write + 10);
    // onceMore retries «timeout» once (2.5 s later): let the second try hit the ceiling too.
    await vi.advanceTimersByTimeAsync(2_600 + CALL_CEILING_MS.write + 10);
    const e = await p;
    expect(String(e?.code ?? e?.message ?? e)).toBe("timeout");
  });
});
