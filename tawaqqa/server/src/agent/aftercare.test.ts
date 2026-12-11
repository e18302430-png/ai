import { describe, expect, it } from "vitest";
import { needsAftercare } from "./ops.js";

describe("🔄 موظف ما بعد المشكلة", () => {
  const now = new Date("2026-12-11T12:00:00Z");
  const h = (n: number) => new Date(now.getTime() - n * 3_600_000).toISOString();
  it("follows up only on a real failure 2–30 h ago with no finished analysis since", () => {
    expect(needsAftercare([
      { user_id: "a", status: "refunded", error: "timeout", created_at: h(5) },
      { user_id: "b", status: "failed", error: "upstream", created_at: h(6) }, { user_id: "b", status: "done", error: null, created_at: h(4) },
      { user_id: "c", status: "failed", error: "cancelled", created_at: h(5) },
      { user_id: "d", status: "failed", error: "upstream", created_at: h(1) },
      { user_id: "e", status: "failed", error: "upstream", created_at: h(40) },
    ], now)).toEqual(["a"]);
  });
});
