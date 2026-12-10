/**
 * The whole analysis, end to end, on the free AI chain — the way it runs when Gemini is out of
 * quota on exam night. Real PDF in → text extraction → extraction call → ranking → notes + mock
 * exam + paper solutions + answer check → a complete result. The AI replies are deliberately
 * "messy" the way open models answer (numbers as strings, "MCQ", trailing commas, code fences).
 */
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";

const gemini = vi.hoisted(() => ({ fail: null as null | (() => Error) }));
vi.mock("./ai-gemini.js", async (orig) => {
  const real = await orig<typeof import("./ai-gemini.js")>();
  return {
    ...real,
    geminiStructured: vi.fn(async () => {
      throw gemini.fail ? gemini.fail() : new Error("gemini not expected");
    }),
  };
});

import { analyze, isMockMode, AnalysisError, memory, type UploadedFile } from "./engine.js";
import { _resetBreakers, repairToSchema, extractJson } from "./ai-chain.js";
import { GeminiError, markSpent, overloadChain, _resetSpent } from "./ai-gemini.js";
import { AnalyzeMeta } from "./schemas.js";

const ENV_KEYS = ["MOCK_AI", "GEMINI_API_KEY", "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "GROQ_API_KEY", "CEREBRAS_API_KEY", "AI_ORDER"];
const saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
afterAll(() => {
  for (const [k, v] of Object.entries(saved)) v === undefined ? delete process.env[k] : (process.env[k] = v);
  vi.unstubAllGlobals();
});

async function lecturePdf(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const lines = [
    "Lecture 1: Ohm's law. V = IR. Resistivity rho = RA/L. Series and parallel resistors.",
    "Lecture 2: Kirchhoff's junction rule and loop rule, worked examples.",
    "Lecture 3: Electromagnetic induction. Faraday's law emf = -N dPhi/dt. Lenz's rule. Transformers.",
    "Final exam 2024: Q1 (4 marks) A 10 ohm wire carries 2 A, find V. Q2 (2 marks) State Lenz's rule.",
  ];
  const page = doc.addPage([600, 400]);
  lines.forEach((t, i) => page.drawText(t, { x: 20, y: 360 - i * 30, size: 10, font }));
  return Buffer.from(await doc.save());
}

const meta = AnalyzeMeta.parse({
  level: "university", track: "Engineering", subject: "Physics", lang: "en",
  files: [{ kind: "lecture", label: "" }, { kind: "past_exam", label: "2024" }],
});

// ---------- what the "open models" answer, per request ----------
const seen: string[] = [];
function reply(system: string, user: string): string {
  if (system.includes('"past_exams"')) {
    seen.push("extract");
    expect(user).toContain("Faraday"); // the PDF really became text
    return "```json\n" + JSON.stringify({
      course_title: "Physics II",
      detected_language: "EN", // wrong case → repaired
      topics: [
        { id: "t1", name: "Ohm's law", chapter: "1", coverage: "0.4", emphasis: 0.8, emphasis_evidence: "repeated in 2 lectures", key_points: ["V = IR", "rho = RA/L"] },
        { id: "t2", name: "Kirchhoff's laws", chapter: "2", coverage: 0.2, emphasis: "0.5", key_points: ["Junction rule", "Loop rule"] },
        { id: "t3", name: "Induction", chapter: "3", coverage: 0.4, emphasis: 0.9, emphasis_evidence: [], key_points: ["Faraday's law", "Lenz's rule"] },
      ],
      past_exams: [{
        label: "2024", order: "0",
        questions: [
          { summary: "Ohm's law calculation", topic_ids: "t1", type: "Problem", bloom: "Apply", marks: "4", text: "A 10 ohm wire carries 2 A, find V." },
          { summary: "Lenz's rule", topic_ids: ["t3"], type: "short answer", bloom: "remember", marks: 2, text: "State Lenz's rule." },
        ],
      }],
      files: [{ index: "1", kind: "lecture", title: "Lectures 1-3" }, { index: 2, kind: "past_exam", title: "Final 2024" }],
      examiner_style: { summary: "Calculations plus short definitions.", type_mix: [{ type: "problem", share: "0.6" }, { type: "short_answer", share: 0.4 }], typical_question_count: "2", typical_duration_minutes: 120, repeats_questions: "false" },
    }, null, 1).replace(/\n}\n```$/, ",\n}\n```") + "\n```"; // a trailing comma, as Llama loves to add
  }
  if (system.includes('"flashcards"')) {
    seen.push("notes");
    return JSON.stringify({
      topic_notes: [{ topic_id: "t1", why: "Asked in 2024 and stressed in lectures.", likely_question_forms: ["Calculation"] }, { topic_id: "t3", why: "Heavily emphasised.", likely_question_forms: "Definition" }],
      last_night_summary: ["V = IR", "Lenz's rule opposes the change"],
      flashcards: [{ topic_id: "t1", front: "Ohm's law?", back: "V = IR" }],
    });
  }
  if (system.includes('"mock_exam"')) {
    seen.push("mock");
    return JSON.stringify({ mock_exam: {
      title: "Mock exam — Physics", duration_minutes: "120", instructions: "Answer all.",
      questions: [
        { n: 1, topic_id: "t1", type: "MCQ", prompt: "V across 5 ohm at 2 A?", options: ["10 V", "2.5 V", "7 V", "3 V"], model_answer: "V = IR = 10 V", correct_option: "0", marks: 2 },
        { n: "2", topic_id: "t3", type: "short_answer", prompt: "State Lenz's rule.", options: [], model_answer: "The induced current opposes the change in flux.", correct_option: "null", marks: 3 },
      ],
    } });
  }
  if (system.includes('"verdict"')) {
    seen.push("check");
    const ns = [...user.matchAll(/#(\d+)/g)].map((m) => Number(m[1]));
    return JSON.stringify({ checks: ns.map((n) => ({ n, verdict: "correct", fix: "" })) });
  }
  if (system.includes('"confidence"') && system.includes('"answers"')) {
    seen.push("solve");
    const ns = [...user.matchAll(/#(\d+)/g)].map((m) => Number(m[1]));
    return JSON.stringify({ answers: ns.map((n) => ({ n: String(n), answer: n === 1 ? "V = IR = 2 x 10 = 20 V" : "The induced current opposes the change that produced it.", confidence: "High" })) });
  }
  if (system.includes('"choice"')) {
    seen.push("verify");
    return JSON.stringify({ answers: [{ n: 0, choice: 0 }] });
  }
  throw new Error("unexpected request: " + system.slice(0, 120));
}

function stubChain(extra?: (url: string) => Response | null) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    calls.push(String(url));
    const pre = extra?.(String(url));
    if (pre) return pre;
    const body = JSON.parse(String(init?.body));
    const text = reply(body.messages[0].content, body.messages.at(-1).content);
    return new Response(JSON.stringify({ model: body.model, choices: [{ message: { content: text } }], usage: { prompt_tokens: 10, completion_tokens: 10 } }), { status: 200 });
  }));
  return calls;
}

function expectCompleteResult(r: Awaited<ReturnType<typeof analyze>>) {
  expect(r.course_title).toBe("Physics II");
  expect(r.meta.detected_language).toBe("en");
  // ranking: every topic, probabilities sane and ordered
  expect(r.topics.map((t) => t.id).sort()).toEqual(["t1", "t2", "t3"]);
  for (const t of r.topics) expect(t.probability).toBeGreaterThanOrEqual(0), expect(t.probability).toBeLessThanOrEqual(1);
  for (let i = 1; i < r.topics.length; i++) expect(r.topics[i - 1].probability).toBeGreaterThanOrEqual(r.topics[i].probability);
  // asked topics outrank the never-asked one
  expect(r.topics.at(-1)!.id).toBe("t2");
  // the past paper, with AI answers marked as AI and checked
  expect(r.examPapers).toHaveLength(1);
  const [q1, q2] = r.examPapers[0].questions;
  expect(q1.marks).toBe(4);
  expect(q1.type).toBe("problem");
  expect(q2.type).toBe("short_answer");
  expect(q1.answer).toContain("20 V");
  expect(q1.answer_source).toBe("ai");
  // the mock exam survived with a verified key
  expect(r.mock_exam.questions).toHaveLength(2);
  expect(r.mock_exam.questions[0].correct_option).toBe(0);
  expect(r.mock_exam.questions[1].correct_option).toBeNull();
  expect(r.mock_exam.duration_minutes).toBe(120);
  // notes, summary, cards, files
  expect(r.last_night_summary.length).toBeGreaterThan(0);
  expect(r.flashcards.length).toBeGreaterThan(0);
  expect(r.detectedFiles.map((f) => f.kind)).toEqual(["lecture", "past_exam"]);
  // honesty: never a promise
  expect(r.disclaimer).toMatch(/no leaked questions, no guarantee/);
  expect(r.course_title).not.toMatch(/demo/i);
}

describe("analysis on the free chain, end to end", () => {
  let files: UploadedFile[];
  beforeEach(async () => {
    for (const k of ENV_KEYS) delete process.env[k];
    _resetBreakers();
    seen.length = 0;
    gemini.fail = null;
    const pdf = await lecturePdf();
    files = [
      { originalname: "lectures.pdf", mimetype: "application/pdf", buffer: pdf, size: pdf.length } as UploadedFile,
      { originalname: "final-2024.txt", mimetype: "text/plain", buffer: Buffer.from("Final 2024. Q1 A 10 ohm wire carries 2 A. Q2 State Lenz's rule."), size: 64 } as UploadedFile,
    ];
  });

  it("chain-only keys are real AI, not demo data", () => {
    process.env.GROQ_API_KEY = "test";
    expect(isMockMode()).toBe(false);
    delete process.env.GROQ_API_KEY;
    expect(isMockMode()).toBe(true);
  });

  it("no Gemini at all: the chain does every step and the result is complete", async () => {
    process.env.GROQ_API_KEY = "test";
    const calls = stubChain();
    const r = await analyze(files, meta);
    expectCompleteResult(r);
    expect(new Set(seen)).toEqual(new Set(["extract", "notes", "mock", "solve", "check", "verify"]));
    expect(calls.every((u) => u.includes("groq.com"))).toBe(true);
  });

  it("Gemini out of quota: falls to the chain and still finishes", async () => {
    process.env.GEMINI_API_KEY = "test";
    process.env.GROQ_API_KEY = "test";
    gemini.fail = () => new GeminiError("rate_limited", "AI is busy");
    stubChain();
    expectCompleteResult(await analyze(files, meta));
  });

  it("🧠 memory: the same files are never read twice, and solved questions are answered from memory", async () => {
    process.env.GROQ_API_KEY = "test";
    const store = new Map<string, unknown>();
    memory.store = {
      getMany: async (keys) => new Map(keys.filter((k) => store.has(k)).map((k) => [k, JSON.parse(JSON.stringify(store.get(k)))])),
      put: async (k, v) => { store.set(k, v); },
    };
    try {
      stubChain();
      expectCompleteResult(await analyze(files, meta));
      expect(seen).toContain("extract");
      expect(seen).toContain("solve");
      await new Promise((r) => setTimeout(r, 0)); // remember() is fire-and-forget
      // Another student, same files but their own exam date: no reading, no solving — only their study material.
      seen.length = 0;
      const r2 = await analyze(files, { ...meta, examDate: "2027-01-20" });
      expectCompleteResult(r2);
      expect(seen).not.toContain("extract");
      expect(seen).not.toContain("solve");
      expect(seen).toContain("notes");
    } finally {
      memory.store = null;
    }
  });

  it("🧠 per-file memory: a photo read once is never re-read — mixed with a new file, it runs on the free text chain", async () => {
    process.env.GROQ_API_KEY = "test";
    const img = { originalname: "notes.jpg", mimetype: "image/jpeg", buffer: Buffer.from([0xff, 0xd8, 0xff, 0x01]), size: 4 } as UploadedFile;
    const { readKey } = await import("./engine.js");
    // Another student's analysis already transcribed this exact photo.
    const store = new Map<string, unknown>([[readKey(img), { text: "Lecture 3 (photo): Electromagnetic induction. Faraday's law emf = -N dPhi/dt. ⭐ Lenz's rule. Transformers step voltage up or down. ".repeat(3) }]]);
    memory.store = {
      getMany: async (keys) => new Map(keys.filter((k) => store.has(k)).map((k) => [k, store.get(k)])),
      put: async (k, v) => { store.set(k, v); },
    };
    try {
      stubChain();
      const pdf = files[0];
      // Without memory this photo would be "unreadable" here (only text AIs set) — now it is a complete analysis.
      expectCompleteResult(await analyze([img, pdf], { ...meta, files: [{ kind: "lecture", label: "" }, { kind: "past_exam", label: "2024" }] }));
      expect(seen).toContain("extract");
    } finally {
      memory.store = null;
    }
  });

  it("👁️ Gemini out of today's quota: a photo is read by the free vision model and the analysis completes on the free chain", async () => {
    process.env.GEMINI_API_KEY = "test";
    process.env.GROQ_API_KEY = "test";
    for (const m of overloadChain()) markSpent(m);
    gemini.fail = () => { throw new Error("Gemini must not be called when its quota is used up"); };
    try {
      const vision: string[] = [];
      stubChain();
      const base = (globalThis.fetch as unknown as (u: string, i?: RequestInit) => Promise<Response>);
      vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body));
        const last = body.messages.at(-1).content;
        if (Array.isArray(last) && last.some((p: { type: string }) => p.type === "image_url")) {
          vision.push(body.model);
          return new Response(JSON.stringify({ choices: [{ message: { content: "Lecture 3 (photo): Electromagnetic induction. Faraday's law emf = -N dPhi/dt. ⭐ Lenz's rule. Transformers. ".repeat(3) } }] }), { status: 200 });
        }
        return base(url, init);
      }));
      const img = { originalname: "notes.jpg", mimetype: "image/jpeg", buffer: Buffer.from([0xff, 0xd8, 0xff, 0x02]), size: 4 } as UploadedFile;
      expectCompleteResult(await analyze([img, files[1] ?? files[0]], meta));
      expect(vision[0]).toContain("llama-4-scout");
      expect(seen).toContain("extract");
    } finally {
      _resetSpent();
    }
  });

  it("first free provider down (429): the next one answers", async () => {
    process.env.GROQ_API_KEY = "test";
    process.env.CEREBRAS_API_KEY = "test";
    process.env.AI_ORDER = "groq,cerebras";
    const calls = stubChain((u) => (u.includes("groq.com") ? new Response("{}", { status: 429 }) : null));
    expectCompleteResult(await analyze(files, meta));
    expect(calls.some((u) => u.includes("cerebras"))).toBe(true);
  });

  it("scans with only text AIs set: a clear 'unreadable', never a crash or fake data", async () => {
    process.env.GROQ_API_KEY = "test";
    stubChain();
    const img = [{ originalname: "page.jpg", mimetype: "image/jpeg", buffer: Buffer.from([0xff, 0xd8, 0xff]), size: 3 } as UploadedFile];
    const err = await analyze(img, { ...meta, files: [{ kind: "lecture", label: "" }] }).catch((e) => e);
    expect(err).toBeInstanceOf(AnalysisError);
    expect((err as AnalysisError).code).toBe("unreadable");
    expect(seen).toEqual([]); // the chain was never shown a prompt without the pages
  });

  it("scanned PDF + Gemini busy: 'busy, retry' — the chain never guesses from a picture", async () => {
    process.env.GEMINI_API_KEY = "test";
    process.env.GROQ_API_KEY = "test";
    gemini.fail = () => new GeminiError("rate_limited", "AI is busy");
    stubChain();
    const blank = await PDFDocument.create();
    blank.addPage([600, 800]);
    const scan = Buffer.from(await blank.save());
    const err = await analyze([{ originalname: "scan.pdf", mimetype: "application/pdf", buffer: scan, size: scan.length } as UploadedFile], { ...meta, files: [{ kind: "past_exam", label: "2024" }] }).catch((e) => e);
    expect((err as AnalysisError).code).toBe("rate_limited");
    expect(seen).toEqual([]);
  });
});

describe("repairToSchema", () => {
  const schema = { type: "object", required: ["n", "kind", "list", "maybe", "s"], properties: {
    n: { type: "number" }, kind: { type: "string", enum: ["mcq", "short_answer"] }, list: { type: "array", items: { type: "string" } },
    maybe: { anyOf: [{ type: "number" }, { type: "null" }] }, s: { type: "string" },
  } };
  it("fixes only harmless slips", () => {
    expect(repairToSchema({ n: "4 marks", kind: "Short Answer", list: "one", maybe: "null", s: 5 }, schema)).toEqual({ n: 4, kind: "short_answer", list: ["one"], maybe: null, s: "5" });
    expect(repairToSchema({ kind: "mcq" }, schema)).toEqual({ kind: "mcq", list: [], maybe: null, s: "" });
  });
  it("leaves real nonsense for zod to reject", () => {
    expect(repairToSchema({ n: "abc", kind: "essay" }, schema)).toMatchObject({ n: "abc", kind: "essay" });
  });
  it("extractJson tolerates trailing commas", () => {
    expect(extractJson('{"a": [1, 2,], }')).toEqual({ a: [1, 2] });
  });
});
