import { beforeEach, expect, it } from "vitest";
import { trackMark } from "./markHistory";

// Node test runner: a tiny in-memory localStorage.
const mem = new Map<string, string>();
globalThis.localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 } as Storage;
beforeEach(() => mem.clear());

it("first day: nothing to compare; later: the change since about a week ago", () => {
  expect(trackMark("محاسبة", 52, new Date("2026-12-01T10:00"))).toBeNull();
  expect(trackMark("محاسبة", 58, new Date("2026-12-04T10:00"))).toEqual({ delta: 6, since: 3 });
  expect(trackMark("محاسبة", 61, new Date("2026-12-09T10:00"))).toEqual({ delta: 9, since: 8 });
  // another subject is tracked on its own
  expect(trackMark("اقتصاد", 40, new Date("2026-12-09T10:00"))).toBeNull();
});
