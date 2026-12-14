import { describe, expect, it } from "vitest";
import { jobMetrics, percentile, reasonOf } from "./jobMetrics.js";

const t0 = Date.parse("2026-12-14T08:00:00Z");
const at = (s: number) => new Date(t0 + s * 1000).toISOString();

describe("«📈 صحة التحليلات»", () => {
  it("percentiles are nearest-rank on real values", () => {
    const xs = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(percentile(xs, 50)).toBe(50);
    expect(percentile(xs, 95)).toBe(95);
    expect(percentile(xs, 99)).toBe(99);
    expect(percentile([], 50)).toBe(0);
  });
  it("reasons are grouped into families the admin can act on", () => {
    expect(reasonOf("upstream: timeout: parts left for the retry")).toBe("timeout");
    expect(reasonOf("rate_limited: all busy")).toBe("rate_limited");
    expect(reasonOf("upload_fetch: missing")).toBe("upload_fetch");
    expect(reasonOf(null)).toBe("unknown");
  });
  it("counts, success rate, durations, stuck jobs, retries — from rows only", () => {
    const jobs = [
      { status: "done", error: null, created_at: at(0), updated_at: at(60) },
      { status: "done", error: null, created_at: at(0), updated_at: at(120) },
      { status: "failed", error: "upstream: timeout", created_at: at(0), updated_at: at(280) },
      { status: "refunded", error: "refunding", created_at: at(0), updated_at: at(400) },
      { status: "running", error: null, created_at: at(0), updated_at: at(0) },
    ];
    const m = jobMetrics(jobs, [{ status: "pending", attempts: 3, last_error: "x" }, { status: "done", attempts: 1, last_error: null }], [{ startedAt: t0, firstAt: t0 + 20_000, stage: "done" }, { startedAt: t0, stage: "extracting" }], 7, t0 + 10 * 60_000);
    expect(m.done).toBe(2);
    expect(m.successRate).toBeCloseTo(0.5); // 2 done / (2 done + 2 failed on our side)
    expect(m.platformFailed).toBe(2);
    expect(m.duration).toEqual({ p50: 60, p95: 120, p99: 120, n: 2 });
    expect(m.firstResult).toEqual({ p50: 20, p95: 20, n: 1 });
    expect(m.stuck).toBe(1);
    expect(m.reasons).toEqual(expect.arrayContaining([{ reason: "timeout", n: 1 }, { reason: "killed", n: 1 }]));
    expect(m.queue).toMatchObject({ waiting: 1, done: 1, retries: 2, maxAttempts: 3 });
  });
  it("no data → nulls, never made-up numbers", () => {
    const m = jobMetrics([], [], [], 7);
    expect(m.successRate).toBeNull();
    expect(m.duration).toBeNull();
    expect(m.firstResult).toBeNull();
  });

  it("the student's own reasons and queued analyses are not platform failures", () => {
    const jobs = [
      { id: "a", status: "done", error: null, created_at: at(0), updated_at: at(60) },
      { id: "b", status: "failed", error: "quota_exceeded", created_at: at(0), updated_at: at(1) },
      { id: "c", status: "failed", error: "cancelled", created_at: at(0), updated_at: at(1) },
      { id: "d", status: "failed", error: "rate_limited: busy", created_at: at(0), updated_at: at(9) },
      { id: "e", status: "failed", error: "upstream: timeout", created_at: at(0), updated_at: at(9) },
      { id: "f", status: "failed", error: "internal: boom", created_at: at(0), updated_at: at(9) },
    ];
    const m = jobMetrics(jobs, [{ job_id: "d", status: "pending", attempts: 1, last_error: null }, { job_id: "e", status: "done", attempts: 2, last_error: null }], [], 1);
    expect(m.studentSide).toBe(2);
    expect(m.inQueue).toBe(1);
    expect(m.doneLater).toBe(1);
    expect(m.platformFailed).toBe(1);
    expect(m.successRate).toBeCloseTo(2 / 3);
  });
});
