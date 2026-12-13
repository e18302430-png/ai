import { describe, expect, it } from "vitest";
import { _inflightSize, coalesce } from "./coalesce.js";

describe("coalesce", () => {
  it("two identical requests at once → one run, both get the answer", async () => {
    let runs = 0;
    const work = () => new Promise<string>((ok) => { runs++; setTimeout(() => ok("answer"), 20); });
    const [a, b] = await Promise.all([coalesce("u1|q", work), coalesce("u1|q", work)]);
    expect(runs).toBe(1);
    expect([a.value, b.value]).toEqual(["answer", "answer"]);
    expect([a.shared, b.shared].sort()).toEqual([false, true]);
    expect(_inflightSize()).toBe(0);
  });
  it("a failure is shared too, and the next try runs fresh", async () => {
    let runs = 0;
    const bad = () => { runs++; return Promise.reject(new Error("upstream")); };
    const r = await Promise.allSettled([coalesce("k", bad), coalesce("k", bad)]);
    expect(r.every((x) => x.status === "rejected")).toBe(true);
    await coalesce("k", bad).catch(() => {});
    expect(runs).toBe(2);
  });
});
