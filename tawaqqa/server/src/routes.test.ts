import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Express serves the FIRST route that matches: a second app.get("/same") is silently dead code.
// (It happened: the admin «📲 المربوطين بتيليجرام» card got the bot-status route and loaded forever.)
describe("API routes", () => {
  it("no method + path is registered twice", () => {
    const src = readFileSync(new URL("./index.ts", import.meta.url), "utf8");
    const seen = new Map<string, number>();
    for (const m of src.matchAll(/app\.(get|post|put|patch|delete)\(\s*"([^"]+)"/g)) {
      const k = `${m[1].toUpperCase()} ${m[2]}`;
      seen.set(k, (seen.get(k) ?? 0) + 1);
    }
    expect([...seen].filter(([, n]) => n > 1).map(([k]) => k)).toEqual([]);
  });
});
