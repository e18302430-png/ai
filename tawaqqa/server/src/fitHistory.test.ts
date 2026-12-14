import { describe, expect, it } from "vitest";
import { fitHistory } from "./agent/fitHistory.js";

describe("Ch.14 fitHistory", () => {
  it("keeps the newest turns within the budget, starting with the student", () => {
    const t = (role: "user" | "assistant", n: number) => ({ role, content: "x".repeat(n) });
    const h = [t("user", 4000), t("assistant", 4000), t("user", 4000), t("assistant", 4000), t("user", 4000), t("assistant", 4000)];
    const f = fitHistory(h, 10_000);
    expect(f.reduce((n, x) => n + x.content.length, 0)).toBeLessThanOrEqual(10_000);
    expect(f[0].role).toBe("user");
    expect(f.at(-1)).toEqual(h.at(-1));
  });
  it("a 12,000-character turn keeps its start and end, under the per-turn cap", () => {
    const long = `START ${"ب".repeat(12_000)} END`;
    const [one] = fitHistory([{ role: "user", content: long }]);
    expect(one.content.length).toBeLessThanOrEqual(5_000 + 3);
    expect(one.content.startsWith("START")).toBe(true);
    expect(one.content.endsWith("END")).toBe(true);
  });
  it("the worst allowed /api/ask body (10 × 12,000) shrinks to the 16k budget", () => {
    const h = Array.from({ length: 10 }, (_, i) => ({ role: (i % 2 ? "assistant" : "user") as "user" | "assistant", content: "ا".repeat(12_000) }));
    expect(fitHistory(h).reduce((n, x) => n + x.content.length, 0)).toBeLessThanOrEqual(16_000);
    expect(fitHistory([])).toEqual([]);
  });
});
