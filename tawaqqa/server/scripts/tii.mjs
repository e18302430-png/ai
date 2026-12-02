import { readFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { cases, scoreFinal } from "./tii-cases.mjs";
import { aiProvider, generalLearn, tutorAnswer } from "../dist/engine.js";
import { geminiModel } from "../dist/ai-gemini.js";

const [mode = "--catalog", ...args] = process.argv.slice(2);
const print = (data) => process.stdout.write(JSON.stringify(data, null, 2) + "\n");
function assess(c, answer) {
  return { automated: scoreFinal(answer, c.final), humanReview: "required", reference: c.reference, rubric: c.rubric };
}

async function run() {
  if (mode === "--catalog" && args.length === 0) return print(cases);
  if (mode === "--score" && args.length === 1) {
    const samples = JSON.parse(await readFile(args[0], "utf8"));
    if (!Array.isArray(samples)) throw new Error("Expected an array of {id, answer}");
    return print(samples.map(({ id, answer }) => {
      const c = cases.find((item) => item.id === id);
      if (!c || typeof answer !== "string") throw new Error("Unknown case or invalid answer");
      return { id, ...assess(c, answer) };
    }));
  }
  if (mode !== "--live" || args.length !== 1) throw new Error("Use --catalog, --score <file>, or --live <single-case-id>");
  const c = cases.find((item) => item.id === args[0]);
  if (!c || c.mode === "manual") throw new Error("Unknown case or the case requires integration testing");
  const provider = aiProvider();
  if (provider === "demo") {
    print({ id: c.id, status: "blocked", reason: "No live AI configuration or MOCK_AI enabled" });
    process.exitCode = 2;
    return;
  }

  const started = performance.now();
  let answer;
  let usage = null;
  const observe = (result) => { usage = result; };
  try {
    answer = c.context
      ? await tutorAnswer(c.context, c.history ?? [], c.question, c.lang, "explain", observe)
      : await generalLearn({
        action: "ask", stage: c.stage, subject: c.subject, lesson: "",
        question: c.question, lang: c.lang, history: c.history ?? [], observe,
      });
  } catch (error) {
    print({ id: c.id, configuredProvider: provider, status: "failed", code: error?.code ?? "unknown", latencyMs: Math.round(performance.now() - started) });
    process.exitCode = 1;
    return;
  }
  print({
    id: c.id, status: "answered", configuredProvider: provider,
    configuredModel: provider === "gemini" ? geminiModel("chat") : process.env.MODEL_TUTOR ?? "claude-opus-5-5",
    usage,
    latencyMs: Math.round(performance.now() - started),
    costUsd: null,
    answer, ...assess(c, answer),
  });
}

run().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
