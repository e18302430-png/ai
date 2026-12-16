/**
 * «صوّر صفحة» on Gemini's free quota: photos are read a few per call by the cheap «read» model, each page kept
 * apart and remembered by its own hash — not one strong-model call per photo.
 */
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => [] as { task: string; images: number; tier?: string }[]);
const reply = vi.hoisted(() => ({ pages: null as null | ((n: number) => { n: number; text: string }[]) }));
vi.mock("./ai-gemini.js", async (orig) => {
  const real = await orig<typeof import("./ai-gemini.js")>();
  return {
    ...real,
    geminiStructured: vi.fn(async (a: { task: string; parts: ({ text: string } | { file: { mimetype: string } })[]; tier?: string }) => {
      const images = a.parts.filter((p) => "file" in p && p.file.mimetype.startsWith("image/")).length;
      calls.push({ task: a.task, images, tier: a.tier });
      const page = (k: number) => `صفحة ${k}: قانون أوم ينص على أن الجهد يساوي التيار في المقاومة. ⭐ مهم للامتحان. `.repeat(4);
      if (images > 1) return { data: { pages: reply.pages ? reply.pages(images) : Array.from({ length: images }, (_, k) => ({ n: k + 1, text: page(k + 1) })) }, usage: { input: 1000, output: 500, thinking: 0 } };
      return { data: { text: page(99) }, usage: { input: 400, output: 200, thinking: 0 } };
    }),
  };
});

const KEYS = ["GEMINI_API_KEY", "GEMINI_POOL", "GEMINI_PHOTO_BATCH", "GEMINI_MODEL_READ", "GEMINI_OVERLOAD_CHAIN", "MOCK_AI"];
const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
for (const k of Object.keys(process.env)) if (/^(ANTHROPIC_|GROQ_|CEREBRAS_|OPENROUTER_|MISTRAL_|NVIDIA_)/.test(k)) delete process.env[k];
delete process.env.MOCK_AI;
process.env.GEMINI_API_KEY = "test";
process.env.GEMINI_POOL = "off";
process.env.GEMINI_OVERLOAD_CHAIN = "gemini-a,gemini-b";

const engine = await import("./engine.js");
const gem = await import("./ai-gemini.js");
const { planReads, splitBatch, readScansOnce, readKey, memory } = engine;

afterAll(() => {
  for (const [k, v] of Object.entries(saved)) v === undefined ? delete process.env[k] : (process.env[k] = v);
  memory.store = null;
});

const png = (seed: number) => Buffer.concat([Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"), Buffer.from([seed])]);
const photo = (seed: number) => ({ buffer: png(seed), mimetype: "image/png", originalname: `p${seed}.png`, size: 70 }) as never;
const meta = (n: number) => ({ level: "thanaweya", track: "علمي", subject: "الفيزياء", teacher: "", hints: "", lang: "ar", out: "auto", examDate: "", files: Array.from({ length: n }, () => ({ kind: "lecture", label: "" })), share_exams: false }) as never;

let store: Map<string, unknown>;
beforeEach(() => {
  calls.length = 0;
  reply.pages = null;
  delete process.env.GEMINI_PHOTO_BATCH;
  gem._resetSpent();
  store = new Map();
  memory.store = {
    getMany: async (keys: string[]) => new Map(keys.filter((k) => store.has(k)).map((k) => [k, store.get(k)])),
    put: async (k: string, v: unknown) => void store.set(k, v),
  };
});

describe("planning the reads", () => {
  it("batches photos, keeps PDFs alone", () => {
    expect(planReads([true, true, true, true, true, true], 3)).toEqual([[0, 1, 2], [3, 4, 5]]);
    expect(planReads([true, false, true, true], 3)).toEqual([[1], [0, 2, 3]]);
    expect(planReads([true, true], 1)).toEqual([[0], [1]]);
  });
  it("splits a batched answer by File number, dropping unknown numbers", () => {
    expect(splitBatch([{ n: 2, text: " b " }, { n: 1, text: "a" }, { n: 7, text: "x" }, { n: 3, text: "" }], 3)).toEqual(["a", "b", ""]);
  });
});

describe("the read model", () => {
  it("defaults to a cheap flash-lite and can be changed", () => {
    delete process.env.GEMINI_MODEL_READ;
    expect(gem.geminiModel("read")).toMatch(/flash-lite/);
    process.env.GEMINI_MODEL_READ = "gemini-x";
    expect(gem.geminiModel("read")).toBe("gemini-x");
    delete process.env.GEMINI_MODEL_READ;
  });
});

describe("«صوّر صفحة»: 6 photos", () => {
  it("are read in 2 Gemini calls (not 6) on the read model, each page remembered on its own", async () => {
    const files = [1, 2, 3, 4, 5, 6].map(photo);
    const out = await readScansOnce(files, meta(6));
    expect(calls).toHaveLength(2);
    expect(calls.every((c) => c.task === "read" && c.images === 3)).toBe(true);
    expect(out.every((f: { mimetype: string }) => f.mimetype === "text/plain")).toBe(true);
    await new Promise((r) => setTimeout(r, 0));
    for (const f of files) expect(store.has(readKey(f))).toBe(true);
    // Another student, same photos: no call at all.
    calls.length = 0;
    await readScansOnce(files, meta(6));
    expect(calls).toHaveLength(0);
  });

  it("a page the batch missed is read again on its own (never lost)", async () => {
    reply.pages = (n) => Array.from({ length: n }, (_, k) => ({ n: k + 1, text: k === 1 ? "" : "سطر من المحاضرة عن قانون أوم والمقاومة. ".repeat(10) }));
    const out = await readScansOnce([1, 2, 3].map(photo), meta(3));
    expect(calls.map((c) => c.images)).toEqual([3, 1]);
    expect(out.every((f: { mimetype: string }) => f.mimetype === "text/plain")).toBe(true);
  });

  it("GEMINI_PHOTO_BATCH=1 → one call per photo, like before", async () => {
    process.env.GEMINI_PHOTO_BATCH = "1";
    await readScansOnce([1, 2, 3].map(photo), meta(3));
    expect(calls.map((c) => c.images)).toEqual([1, 1, 1]);
  });
});
