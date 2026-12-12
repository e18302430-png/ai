import { describe, expect, it, vi } from "vitest";
import { budgetLeft, safely, uploadErrorCode, withBudget } from "./budget.js";
import { AnalysisError } from "./engine.js";

describe("time budget for charged AI work (refund before Vercel's 300 s kill)", () => {
  it("a slow call ends as AnalysisError timeout (so runCharged refunds it)", async () => {
    vi.useFakeTimers();
    const p = withBudget(new Promise(() => {}), 1000);
    vi.advanceTimersByTime(1001);
    await expect(p).rejects.toBeInstanceOf(AnalysisError);
    vi.useRealTimers();
  });
  it("a fast call passes through", async () => {
    expect(await withBudget(Promise.resolve(7), 1000)).toBe(7);
  });
  it("counts from when the request arrived, never below the floor", () => {
    expect(budgetLeft(1_000, 61_000, 280_000)).toBe(220_000);
    expect(budgetLeft(0, 279_000, 280_000)).toBe(20_000);
    expect(budgetLeft(undefined, 5, 280_000)).toBe(280_000);
  });
});

describe("safely: errors in body-parser / multer callbacks reach next()", () => {
  it("async rejection", async () => {
    const next = vi.fn();
    safely(next, async () => { throw new Error("boom"); })();
    await new Promise((r) => setTimeout(r, 0));
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ message: "boom" }));
  });
  it("sync throw", () => {
    const next = vi.fn();
    safely(next, () => { throw new Error("sync"); })();
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ message: "sync" }));
  });
  it("success calls nothing", async () => {
    const next = vi.fn();
    safely(next, async () => 1)();
    await new Promise((r) => setTimeout(r, 0));
    expect(next).not.toHaveBeenCalled();
  });
});

describe("upload errors shown to students are known codes only", () => {
  it("keeps known codes, hides internals", () => {
    expect(uploadErrorCode(new Error("too_large"))).toBe("too_large");
    expect(uploadErrorCode(new Error("fetch failed: getaddrinfo ENOTFOUND x.supabase.co"))).toBe("upload_failed");
    expect(uploadErrorCode(undefined)).toBe("upload_failed");
  });
});
