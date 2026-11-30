import Anthropic from "@anthropic-ai/sdk";
import { randomUUID } from "node:crypto";
import { EXTRACT_SYSTEM, GENERATE_SYSTEM, extractUserText, generateUserText } from "./prompts.js";
import { confidenceFor, rankTopics } from "./scoring.js";
import {
  Extraction,
  Generation,
  toOutputSchema,
  type AnalysisResult,
  type AnalyzeMeta,
} from "./schemas.js";
import { mockExtraction, mockGeneration } from "./mock.js";

export interface UploadedFile {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
}

export class AnalysisError extends Error {
  constructor(
    public code: "refused" | "unreadable" | "upstream" | "rate_limited" | "bad_output",
    message: string,
  ) {
    super(message);
  }
}

const MODEL_EXTRACT = process.env.MODEL_EXTRACT || "claude-opus-5-5";
const MODEL_GENERATE = process.env.MODEL_GENERATE || "claude-opus-5-5";
const FALLBACK_BETA = "server-side-fallback-2026-07-01";
const SUPPORTS_FALLBACKS = /^claude-(opus-5|fable-5|sonnet-5-5)/;

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic());

export const isMockMode = () =>
  process.env.MOCK_AI === "1" || (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN);

/** Turn uploads into Claude content blocks (PDF → document, image → image, text → text). */
export function toContentBlocks(
  files: UploadedFile[],
  meta: AnalyzeMeta,
): Anthropic.Beta.BetaContentBlockParam[] {
  const blocks: Anthropic.Beta.BetaContentBlockParam[] = [];
  files.forEach((f, i) => {
    const info = meta.files[i] ?? { kind: "lecture", label: "" };
    const title = `File ${i + 1} — ${info.kind}${info.label ? ` (${info.label})` : ""}`;
    blocks.push({ type: "text", text: `<${title}>` });
    if (f.mimetype === "application/pdf") {
      blocks.push({
        type: "document",
        title,
        source: { type: "base64", media_type: "application/pdf", data: f.buffer.toString("base64") },
      });
    } else if (/^image\/(jpeg|png|webp|gif)$/.test(f.mimetype)) {
      blocks.push({
        type: "image",
        source: {
          type: "base64",
          media_type: f.mimetype as "image/jpeg" | "image/png" | "image/webp" | "image/gif",
          data: f.buffer.toString("base64"),
        },
      });
    } else if (f.mimetype.startsWith("text/")) {
      blocks.push({ type: "text", text: f.buffer.toString("utf8").slice(0, 200_000) });
    }
  });
  return blocks;
}

async function callStructured<T>(args: {
  model: string;
  system: string;
  content: Anthropic.Beta.BetaContentBlockParam[];
  schema: { parse: (v: unknown) => T };
  jsonSchema: Record<string, unknown>;
  effort: "low" | "medium" | "high";
  maxTokens: number;
}): Promise<{ data: T; usage: Anthropic.Beta.BetaUsage }> {
  const withFallback = SUPPORTS_FALLBACKS.test(args.model);
  let message: Anthropic.Beta.BetaMessage;
  try {
    message = await getClient()
      .beta.messages.stream({
        model: args.model,
        max_tokens: args.maxTokens,
        ...(withFallback ? { betas: [FALLBACK_BETA], fallbacks: "default" as const } : {}),
        system: [{ type: "text", text: args.system, cache_control: { type: "ephemeral" } }],
        output_config: { effort: args.effort, format: { type: "json_schema", schema: args.jsonSchema } },
        messages: [{ role: "user", content: args.content }],
      })
      .finalMessage();
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) throw new AnalysisError("rate_limited", "AI is busy, retry shortly");
    if (err instanceof Anthropic.BadRequestError) throw new AnalysisError("unreadable", err.message);
    if (err instanceof Anthropic.APIError) throw new AnalysisError("upstream", `AI error ${err.status}`);
    throw err;
  }

  if (message.stop_reason === "refusal") throw new AnalysisError("refused", "The material could not be analysed");
  if (message.stop_reason === "max_tokens") throw new AnalysisError("bad_output", "Output too long; upload fewer files");

  const text = message.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
  try {
    return { data: args.schema.parse(JSON.parse(text)), usage: message.usage };
  } catch {
    throw new AnalysisError("bad_output", "AI returned malformed data");
  }
}

export async function analyze(files: UploadedFile[], meta: AnalyzeMeta): Promise<AnalysisResult> {
  const mock = isMockMode();

  // ---- Step 1: read the material ----
  let extraction: Extraction;
  if (mock) {
    extraction = mockExtraction(meta);
  } else {
    const fileList = meta.files
      .map((f, i) => `${i + 1}. ${f.kind}${f.label ? ` — ${f.label}` : ""} (${files[i]?.originalname ?? "?"})`)
      .join("\n");
    const content = toContentBlocks(files, meta);
    content.push({
      type: "text",
      text: extractUserText({ ...meta, fileList }),
    });
    const res = await callStructured({
      model: MODEL_EXTRACT,
      system: EXTRACT_SYSTEM,
      content,
      schema: Extraction,
      jsonSchema: toOutputSchema(Extraction),
      effort: "medium",
      maxTokens: 32000,
    });
    extraction = res.data;
    log("extract", res.usage);
  }
  if (extraction.topics.length === 0) throw new AnalysisError("unreadable", "No course content found in the files");

  // ---- Step 2: deterministic ranking ----
  let ranked = rankTopics({ extraction, level: meta.level });

  // ---- Step 3: explanations + mock exam ----
  let generation: Generation;
  if (mock) {
    generation = mockGeneration(meta, ranked);
  } else {
    const compact = {
      examiner_style: extraction.examiner_style,
      topics: ranked.map((t) => ({
        id: t.id,
        name: t.name,
        chapter: t.chapter,
        probability: t.probability,
        times_asked: t.times_asked,
        exams_seen: t.exams_seen,
        last_asked: t.last_asked,
        emphasis_evidence: t.emphasis_evidence,
        key_points: t.key_points,
      })),
      past_questions: extraction.past_exams.map((e) => ({
        label: e.label,
        questions: e.questions.map((q) => ({ q: q.summary, topics: q.topic_ids, type: q.type, marks: q.marks })),
      })),
    };
    const res = await callStructured({
      model: MODEL_GENERATE,
      system: GENERATE_SYSTEM,
      content: [
        {
          type: "text",
          text: generateUserText({
            lang: meta.lang,
            subject: meta.subject,
            examDate: meta.examDate,
            analysisJson: JSON.stringify(compact),
          }),
        },
      ],
      schema: Generation,
      jsonSchema: toOutputSchema(Generation),
      effort: "medium",
      maxTokens: 48000,
    });
    generation = res.data;
    log("generate", res.usage);
  }

  const notes = new Map(generation.topic_notes.map((n) => [n.topic_id, n]));
  ranked = rankTopics({ extraction, notes, level: meta.level });

  const examCount = extraction.past_exams.filter((e) => e.questions.length > 0).length;
  const conf = confidenceFor(examCount, ranked.length);
  const { files: fileMeta, ...rest } = meta;

  return {
    id: randomUUID(),
    created_at: new Date().toISOString(),
    meta: { ...rest, file_count: fileMeta.length },
    course_title: extraction.course_title || meta.subject,
    confidence: conf.level,
    confidence_reason: conf.reason[meta.lang],
    examiner_style: extraction.examiner_style,
    topics: ranked,
    mock_exam: generation.mock_exam,
    last_night_summary: generation.last_night_summary,
    disclaimer:
      meta.lang === "ar"
        ? "التوقعات احتمالات مبنية على تحليل إحصائي لنمط المدرس، ومش ضمان. ذاكر المنهج كله وابدأ بالأعلى احتمالًا."
        : "Predictions are probabilities from a statistical analysis of the examiner's pattern, not a guarantee. Study the whole syllabus, starting with the highest-ranked topics.",
  };
}

function log(step: string, u: Anthropic.Beta.BetaUsage) {
  console.log(
    JSON.stringify({
      step,
      input: u.input_tokens,
      cache_read: u.cache_read_input_tokens,
      cache_write: u.cache_creation_input_tokens,
      output: u.output_tokens,
    }),
  );
}
