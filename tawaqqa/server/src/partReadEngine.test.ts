/**
 * «📖 القراية على أجزاء» end to end on the engine: strong Gemini out, only a free provider that reads ~24k
 * characters a call (Groq). A long course is read in parts; a part that fails leaves the finished parts
 * remembered, and the retry reads ONLY the missing part.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

process.env.NODE_ENV = "test";
delete process.env.MOCK_AI;
delete process.env.GEMINI_API_KEY;
for (const k of Object.keys(process.env)) if (/^(ANTHROPIC_|CLAUDE_CODE_|CEREBRAS_|MISTRAL_|OPENROUTER_|NVIDIA_|SAMBANOVA_|CLOUDFLARE_|HF_|ZAI_|GITHUB_MODELS|XAI_|TOGETHER_|COHERE_|LLM7_|OLLAMA_|TYPHOON_|DEEPSEEK_|OPENAI_)/.test(k)) delete process.env[k];
process.env.GROQ_API_KEY = "test-groq";

let calls: string[] = [];
let failPart = 0;
vi.stubGlobal("fetch", async (_input: RequestInfo | URL, init?: RequestInit) => {
  const body = JSON.parse(String(init?.body ?? "{}")) as { messages?: { content: string }[] };
  const text = (body.messages ?? []).map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content))).join("\n");
  if (!/expert exam analyst/.test(text)) return new Response("{}", { status: 500 }); // generation steps: skipped (soft)
  const m = /part (\d+) of (\d+) of a long course/.exec(text);
  const part = m ? Number(m[1]) : 0;
  calls.push(m ? `part${part}` : "other");
  if (part && part === failPart) return new Response(JSON.stringify({ error: { message: "busy" } }), { status: 429 });
  const out = {
    course_title: "فيزياء", detected_language: "ar",
    topics: [{ id: "t1", name: `درس ${part || 0}`, chapter: "", coverage: 1, emphasis: 0.5, emphasis_evidence: [], key_points: ["نقطة"] }],
    past_exams: [], files: [], examiner_style: { summary: "", type_mix: [], typical_question_count: null, typical_duration_minutes: null, repeats_questions: false },
  };
  return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(out) } }], usage: { prompt_tokens: 10, completion_tokens: 10 } }), { status: 200, headers: { "content-type": "application/json" } });
});

const engine = await import("./engine.js");
const { _resetBreakers: resetChain } = await import("./ai-chain.js");

const store = new Map<string, unknown>();
engine.memory.store = {
  getMany: async (keys) => new Map(keys.filter((k) => store.has(k)).map((k) => [k, store.get(k)])),
  put: async (k, v) => { store.set(k, v); },
};

// ~5 lessons of ~15k characters each: far over one Groq call, so 5 parts.
const lesson = (n: number) => `الدرس ${n}: موضوع رقم ${n}\n${"قانون أوم يربط الجهد بالتيار والمقاومة في الدائرة الكهربية. ".repeat(260)}`;
const book = Buffer.from([1, 2, 3, 4, 5].map(lesson).join("\n"), "utf8");
const meta = { level: "thanaweya", track: "علمي رياضة", subject: "الفيزياء", teacher: "", hints: "", lang: "ar", out: "auto", examDate: "", files: [{ kind: "book", label: "كتاب" }], share_exams: false } as never;
const files = [{ buffer: book, mimetype: "text/plain", originalname: "book.txt" }];

beforeEach(() => { calls = []; resetChain?.(); });

describe("reading a long course in parts", () => {
  it("a failing part leaves the finished parts remembered; the retry reads only the missing one", async () => {
    failPart = 3;
    await expect(engine.analyze(files, meta)).rejects.toBeTruthy();
    const firstRun = calls.filter((c) => c.startsWith("part"));
    expect(firstRun.length).toBeGreaterThanOrEqual(3);
    const saved = [...store.keys()].filter((k) => k.startsWith("xp|")).length;
    expect(saved).toBeGreaterThanOrEqual(2);

    calls = [];
    failPart = 0;
    resetChain?.();
    const stages: { stage: string; part?: number; parts?: number; topics?: string[] }[] = [];
    const r = await engine.analyze(files, meta, undefined, { onStage: (u) => stages.push(u) });
    // Real stages, in order: reading → first part ready (with its real topics) → the rest → exercises.
    const names = stages.map((x) => x.stage);
    expect(names[0]).toBe("extracting");
    expect(names).toContain("first_part");
    expect(names.indexOf("first_part")).toBeLessThan(names.indexOf("exercises"));
    expect(stages.find((x) => x.stage === "first_part")?.topics?.length).toBeGreaterThan(0);
    expect(stages.filter((x) => x.stage === "remaining").every((x) => x.parts === 5)).toBe(true);
    const retry = calls.filter((c) => c.startsWith("part"));
    // Only what wasn't saved is read again.
    expect(retry.length).toBe(5 - saved);
    expect(retry).toContain("part3");
    expect(r.topics.map((t) => t.name).sort()).toEqual(["درس 1", "درس 2", "درس 3", "درس 4", "درس 5"]);
    expect(r.readNote).toBeUndefined();
  }, 120_000);
});
