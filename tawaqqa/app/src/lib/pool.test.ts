import { describe, expect, it } from "vitest";
import { runPool } from "./pool";

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

describe("runPool", () => {
  it("never runs more than the limit at once, starts in order and finishes everything", async () => {
    let running = 0, peak = 0;
    const started: number[] = [];
    await runPool([0, 1, 2, 3, 4], 3, async (i) => {
      started.push(i);
      running++; peak = Math.max(peak, running);
      await wait(5 + (i % 2) * 5);
      running--;
    });
    expect(peak).toBe(3);
    expect(started).toEqual([0, 1, 2, 3, 4]);
  });

  it("is faster than one by one: five 20 ms parts in three lanes take about two rounds", async () => {
    const t0 = Date.now();
    await runPool([1, 2, 3, 4, 5], 3, () => wait(20));
    expect(Date.now() - t0).toBeLessThan(80);
  });

  it("stops starting new work after a failure, lets running work finish, then throws", async () => {
    const done: number[] = [];
    await expect(runPool([0, 1, 2, 3, 4], 2, async (i) => {
      if (i === 1) throw new Error("boom");
      await wait(10);
      done.push(i);
    })).rejects.toThrow("boom");
    expect(done).toContain(0);
    expect(done).not.toContain(4);
  });
});
