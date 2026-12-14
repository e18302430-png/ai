import { afterEach, describe, expect, it } from "vitest";
import { memory } from "./engine.js";
import { _resetProgress, getStage, setStage } from "./jobProgress.js";

afterEach(() => { memory.store = null; _resetProgress(); });

describe("«⏳ مراحل التحليل الحقيقية»", () => {
  it("goes forward, keeps the first topics, and never moves the student backwards", async () => {
    setStage("j1", "u1", { stage: "received" }, 1000);
    setStage("j1", "u1", { stage: "first_part", part: 1, parts: 4, topics: ["الكهربية", "المغناطيسية"] }, 5000);
    setStage("j1", "u1", { stage: "extracting", part: 0, parts: 4 }, 6000); // late write
    const p = await getStage("j1", "u1");
    expect(p?.stage).toBe("first_part");
    expect(p?.topics).toEqual(["الكهربية", "المغناطيسية"]);
    expect(p?.startedAt).toBe(1000);
    setStage("j1", "u1", { stage: "remaining", part: 3, parts: 4 }, 7000);
    expect((await getStage("j1", "u1"))?.topics).toEqual(["الكهربية", "المغناطيسية"]);
    setStage("j1", "u1", { stage: "queued" }, 8000);
    expect((await getStage("j1", "u1"))?.stage).toBe("queued");
  });

  it("is private: another student's id reads as nothing", async () => {
    setStage("j2", "u1", { stage: "exercises" });
    expect(await getStage("j2", "u2")).toBeNull();
    expect(await getStage("nope", "u1")).toBeNull();
  });

  it("a poll on another instance reads the shared store (newest write wins)", async () => {
    const rows = new Map<string, unknown>();
    memory.store = { async getMany(keys) { return new Map(keys.filter((k) => rows.has(k)).map((k) => [k, rows.get(k)])); }, async put(k, v) { rows.set(k, JSON.parse(JSON.stringify(v))); } };
    setStage("j3", "u1", { stage: "received" });
    setStage("j3", "u1", { stage: "exercises", topics: ["أ"] });
    await new Promise((r) => setTimeout(r, 0));
    _resetProgress(); // another serverless instance: nothing local
    const p = await getStage("j3", "u1");
    expect(p?.stage).toBe("exercises");
    expect(rows.has("jp|j3")).toBe(true);
  });
});

describe("🔁 a queued retry", () => {
  it("keeps its attempt number through the later stages", async () => {
    const { setStage: set } = await import("./jobProgress.js");
    set("jr1", "u1", { stage: "received", attempt: 2 }, 1000);
    const p = set("jr1", "u1", { stage: "extracting" }, 2000);
    expect(p.attempt).toBe(2);
  });
});
