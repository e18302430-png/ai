/**
 * Google Gemini provider (docs/experts/24-gemini-migration.md).
 * Gemini is the primary AI when GEMINI_API_KEY is set; Claude stays as a fallback.
 *
 * Models are env-overridable because names move fast:
 *   GEMINI_MODEL_SMART  (analysis, grading)            default gemini-4-neon (paid) / gemini-4-hydrogen (free tier)
 *   GEMINI_MODEL_FAST   (generation, lectures, scans)  default gemini-4-hydrogen
 *   GEMINI_MODEL_CHAT   (tutor, answer-key checks)     default gemini-3.8-flash
 * If a configured model is rejected (404), the call is retried once on GEMINI_MODEL_FALLBACK
 * (default gemini-flash-latest) so a renamed model never takes the platform down.
 */
import { GoogleGenAI, ApiError, FinishReason, FileState, ThinkingLevel, createPartFromBase64, createPartFromUri, type Content, type GenerateContentConfig, type GenerateContentResponse, type Part } from "@google/genai";

export type GTask = "smart" | "fast" | "chat" | "read";
export type GEffort = "low" | "medium" | "high";
export interface GFile {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
}
/** A provider-neutral content piece: text, or a file (PDF / image / audio / text). */
export type GPart = { text: string } | { file: GFile };

export class GeminiError extends Error {
  constructor(
    public code: "refused" | "unreadable" | "upstream" | "rate_limited" | "bad_output" | "aborted",
    message: string,
  ) {
    super(message);
  }
}

export const geminiConfigured = () => !!process.env.GEMINI_API_KEY;

let client: GoogleGenAI | null = null;
const ai = () => (client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!, httpOptions: { timeout: 270_000 } }));

const free = () => process.env.GEMINI_TIER === "free";
export function geminiModel(task: GTask): string {
  if (task === "smart") return process.env.GEMINI_MODEL_SMART || (free() ? "gemini-4-hydrogen" : "gemini-4-neon");
  if (task === "fast") return process.env.GEMINI_MODEL_FAST || "gemini-4-hydrogen";
  // «القراية على الـ lite»: copying photos/scans to text writes no Arabic of its own, so the cheap «flash-lite»
  // reads them (its own daily quota, ~1/6 the price when paid) and the strong models are kept for the analysis.
  // GEMINI_MODEL_READ=<model> to change it (e.g. back to the fast model if a lite reads handwriting badly).
  if (task === "read") return process.env.GEMINI_MODEL_READ || "gemini-flash-lite-latest";
  return process.env.GEMINI_MODEL_CHAT || chatPick || "gemini-3.8-flash";
}
/** The chat model picked from the latest probe when the configured one is slow (an env setting always wins). */
let chatPick: string | null = null;
export const setChatPick = (m: string | null) => void (chatPick = m);
/**
 * Pure: from a probe of every tier, the model to chat on. Keeps the default unless it failed or took > 15 s
 * while another tier answered in under half that time — a student waits on every chat answer.
 */
export function pickChatModel(probes: { task: string; configured: string; served?: string | null; ms: number; error: string | null }[]): string | null {
  const chat = probes.find((p) => p.task === "chat");
  const ok = probes.filter((p) => !p.error && p.ms > 0);
  if (!chat || !ok.length) return null;
  if (!chat.error && chat.ms <= 15_000) return null;
  const best = ok.filter((p) => p.task !== "chat").sort((a, b) => a.ms - b.ms)[0];
  if (!best) return null;
  if (!chat.error && best.ms >= chat.ms / 2) return null;
  return best.configured;
}
const FALLBACK = () => process.env.GEMINI_MODEL_FALLBACK || discovered || "gemini-flash-latest";

/**
 * Google renames and retires models (in Dec 2026 «gemini-flash-latest» answered 404 and the safety net itself
 * was down). When a model is missing, ask Google which ones this key can use and keep the best general «flash».
 */
let discovered: string | null = null;
let discoveredAt = 0;
const missing = new Set<string>();
/** Pure: the best general text model in a models.list answer — a «flash» that can generateContent. */
export function pickGeminiFallback(models: { name?: string; supportedActions?: string[] }[], avoid: Set<string> = new Set()): string | null {
  const all = models
    .map((m) => ({ id: (m.name ?? "").replace(/^models\//, ""), acts: m.supportedActions ?? [] }))
    .filter((m) => m.id && m.acts.includes("generateContent") && /flash/i.test(m.id) && !avoid.has(m.id) && !/(tts|image|live|audio|embed|vision|native|robotics|computer)/i.test(m.id));
  const ver = (id: string) => Number(id.match(/(\d+(?:\.\d+)?)/)?.[1] ?? 0);
  const rank = (id: string) => (/(exp|preview)/i.test(id) ? 2 : 0) + (/lite/i.test(id) ? 1 : 0); // stable first, full before lite
  all.sort((a, b) => rank(a.id) - rank(b.id) || ver(b.id) - ver(a.id) || a.id.localeCompare(b.id));
  return all[0]?.id ?? null;
}
export async function geminiDiscover(force = false): Promise<string | null> {
  if (!force && discovered && Date.now() - discoveredAt < 6 * 3_600_000) return discovered;
  try {
    const pager = await ai().models.list({ config: { pageSize: 100 } });
    const models: { name?: string; supportedActions?: string[] }[] = [];
    for await (const m of pager) { models.push(m); if (models.length >= 300) break; }
    const pick = pickGeminiFallback(models, missing);
    if (pick) { discovered = pick; discoveredAt = Date.now(); console.info(`Gemini fallback discovered: ${pick}`); }
    return pick;
  } catch (e) {
    console.error("Gemini model discovery failed", (e as Error)?.message);
    return null;
  }
}
const LEVEL: Record<GEffort, ThinkingLevel> = { low: ThinkingLevel.LOW, medium: ThinkingLevel.MEDIUM, high: ThinkingLevel.HIGH };

/* ---------- files → parts ---------- */
const INLINE_MAX = Number(process.env.GEMINI_INLINE_MAX_MB || 18) * 1024 * 1024;
const IMAGE = /^image\/(jpeg|png|webp|heic|heif)$/;
const AUDIO: Record<string, string> = {
  "audio/webm": "audio/webm", "video/webm": "video/webm",
  "audio/mp4": "audio/mp4", "audio/m4a": "audio/mp4", "audio/x-m4a": "audio/mp4", "video/mp4": "video/mp4",
  "audio/mpeg": "audio/mp3", "audio/mp3": "audio/mp3", "audio/aac": "audio/aac",
  "audio/ogg": "audio/ogg", "audio/opus": "audio/ogg",
  "audio/wav": "audio/wav", "audio/x-wav": "audio/wav", "audio/wave": "audio/wav",
  "audio/flac": "audio/flac", "audio/3gpp": "video/3gpp",
};
export const geminiAudioMime = (m: string) => AUDIO[m.split(";")[0]];

async function uploadFile(f: GFile, mimeType: string, signal?: AbortSignal) {
  let file = await ai().files.upload({ file: new Blob([new Uint8Array(f.buffer)], { type: mimeType }), config: { mimeType, displayName: f.originalname.slice(0, 60), abortSignal: signal } });
  for (let i = 0; file.state === FileState.PROCESSING && i < 60; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    file = await ai().files.get({ name: file.name! });
  }
  if (file.state !== FileState.ACTIVE) throw new GeminiError("unreadable", "The file could not be processed");
  return file;
}

async function toParts(parts: GPart[], signal?: AbortSignal): Promise<{ parts: Part[]; uploaded: string[] }> {
  const out: Part[] = [];
  const uploaded: string[] = [];
  for (const p of parts) {
    if ("text" in p) {
      out.push({ text: p.text });
      continue;
    }
    const f = p.file;
    const mime = f.mimetype.split(";")[0];
    if (mime.startsWith("text/")) {
      out.push({ text: f.buffer.toString("utf8").slice(0, 200_000) });
      continue;
    }
    const gm = mime === "application/pdf" || IMAGE.test(mime) ? mime : geminiAudioMime(mime);
    if (!gm) continue;
    if (f.buffer.length <= INLINE_MAX) out.push(createPartFromBase64(f.buffer.toString("base64"), gm));
    else {
      const file = await uploadFile(f, gm, signal);
      uploaded.push(file.name!);
      out.push(createPartFromUri(file.uri!, file.mimeType!));
    }
  }
  return { parts: out, uploaded };
}

/* ---------- zod JSON Schema → Gemini responseJsonSchema ---------- */
export function toGeminiSchema(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(toGeminiSchema);
  if (!node || typeof node !== "object") return node;
  const rest: Record<string, unknown> = { ...(node as Record<string, unknown>) };
  for (const k of ["$schema", "$id", "default", "additionalProperties"]) delete rest[k];
  for (const k of ["minimum", "maximum"]) if (typeof rest[k] === "number" && Math.abs(rest[k] as number) > 1e15) delete rest[k];
  if (Array.isArray(rest.anyOf) && rest.anyOf.length === 2) {
    const [a, b] = rest.anyOf as Record<string, unknown>[];
    const nonNull = a?.type === "null" ? b : b?.type === "null" ? a : undefined;
    if (nonNull && typeof nonNull.type === "string") {
      delete rest.anyOf;
      const merged = toGeminiSchema({ ...nonNull, ...rest }) as Record<string, unknown>;
      return { ...merged, type: [nonNull.type, "null"] };
    }
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rest))
    out[k] = k === "properties" && v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([n, s]) => [n, toGeminiSchema(s)])) : toGeminiSchema(v);
  return out;
}

/* ---------- errors ---------- */
const ACCOUNT_400 = /API[_ ]key|API_KEY_INVALID|billing|FAILED_PRECONDITION|location is not supported|PERMISSION_DENIED|consumer|project has been/i;
/** A Gemini 400 about our key/billing/project (not about the student's file). */
export const isGeminiAccountError = (message: string | undefined) => ACCOUNT_400.test(message ?? "");
function mapError(err: unknown, signal?: AbortSignal): never {
  if (signal?.aborted || (err as Error)?.name === "AbortError") throw new GeminiError("aborted", "Cancelled");
  if (err instanceof GeminiError) throw err;
  if (err instanceof ApiError) {
    if (err.status === 429) throw new GeminiError("rate_limited", "AI is busy, retry shortly");
    // A bad/expired key, billing or a blocked project is ours, not the student's file: «busy», so the queue retries
    // instead of telling the student «الصور مش واضحة» (they leave). Google sends these as 400 too.
    if (err.status === 400 && isGeminiAccountError(err.message)) {
      console.error("Gemini account problem (key/billing)", err.message);
      throw new GeminiError("upstream", "AI account problem, retry shortly");
    }
    if (err.status === 400 || err.status === 413) {
      console.error("Gemini bad request", err.message);
      throw new GeminiError("unreadable", "The files could not be processed");
    }
    console.error("Gemini error", err.status, err.message);
    throw new GeminiError("upstream", `AI error ${err.status}`);
  }
  throw err;
}
const REFUSALS = new Set<string>([FinishReason.SAFETY, FinishReason.PROHIBITED_CONTENT, FinishReason.BLOCKLIST, FinishReason.SPII, FinishReason.RECITATION]);
function textOf(res: GenerateContentResponse, allowPartial = false): string {
  if (res.promptFeedback?.blockReason) throw new GeminiError("refused", "The material could not be analysed");
  const reason = res.candidates?.[0]?.finishReason;
  if (reason && REFUSALS.has(reason)) throw new GeminiError("refused", "The material could not be analysed");
  // Chat: a long answer cut at the limit is still worth sending.
  if (reason === FinishReason.MAX_TOKENS && !(allowPartial && res.text?.trim())) throw new GeminiError("bad_output", "Output too long; upload fewer files");
  return res.text ?? "";
}
export interface GUsage {
  input: number;
  output: number;
  thinking: number;
  /** Prompt tokens Gemini served from its automatic (implicit) cache — billed at ~1/10. */
  cached?: number;
}
const usageOf = (r: GenerateContentResponse): GUsage => ({ input: r.usageMetadata?.promptTokenCount ?? 0, output: r.usageMetadata?.candidatesTokenCount ?? 0, thinking: r.usageMetadata?.thoughtsTokenCount ?? 0, cached: r.usageMetadata?.cachedContentTokenCount ?? 0 });

const notFound = (e: unknown) => e instanceof ApiError && (e.status === 404 || (e.status === 400 && /model/i.test(e.message) && /not (found|supported)/i.test(e.message)));

const transient = (e: unknown) => e instanceof ApiError && (e.status === 429 || e.status === 500 || e.status === 503 || e.status === 504);
const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((r) => { const t = setTimeout(r, ms); signal?.addEventListener("abort", () => { clearTimeout(t); r(); }, { once: true }); });

async function once(model: string, contents: Content[], config: GenerateContentConfig) {
  try {
    return await ai().models.generateContent({ model, contents, config });
  } catch (e) {
    if (!notFound(e)) throw e;
    missing.add(model);
    // The configured fallback is fine unless it is the one missing; then ask Google for a current model.
    let next = model === FALLBACK() || missing.has(FALLBACK()) ? await geminiDiscover(true) : FALLBACK();
    if (next && missing.has(next)) next = await geminiDiscover(true);
    if (!next || next === model) throw e;
    console.error(`Gemini model ${model} unavailable; using ${next}`);
    try {
      return await ai().models.generateContent({ model: next, contents, config });
    } catch (e2) {
      if (notFound(e2)) missing.add(next);
      throw e2;
    }
  }
}
/** Outcome of the last real AI call on this instance (shown in /api/health; costs nothing to read). */
export type AiOutcome = { at: string; model: string; served: string | null; ok: boolean; status: number | null; error: string | null };
export let lastAi: AiOutcome | null = null;
let onAi: ((o: AiOutcome) => void) | null = null;
/** Lets the server persist outcomes (serverless instances forget memory between requests). */
export const setAiListener = (fn: (o: AiOutcome) => void) => void (onAi = fn);

/**
 * «حصة اليوم»: on the free tier each model has its own daily cap (e.g. 20 a day). Once Google says a model's
 * DAILY quota is used up, it is skipped until the quota resets (midnight Pacific ≈ 08:00 UTC) instead of
 * costing every student a wasted call and seconds of waiting.
 */
const spent = new Map<string, number>();
/** Pure: is this a daily-quota 429 (not a per-minute one)? */
export function isDailyQuota(msg: string): boolean {
  // A short «retry in 12s» is the per-minute limit, even when the message also names the free tier.
  const retry = Number(msg.match(/retry in ([\d.]+)s/i)?.[1]);
  if (retry && retry < 120) return false;
  return /per ?day|PerDay|free_tier_requests|daily/i.test(msg) && !/per ?minute|PerMinute/i.test(msg);
}
/** Pure: when Google's daily quota resets next (08:00 UTC, the safe side of midnight Pacific). */
export function nextReset(now = Date.now()): number {
  const d = new Date(now);
  const r = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 8, 0, 0);
  return r > now ? r : r + 86_400_000;
}
let onSpent: ((model: string, until: number) => void) | null = null;
/** Lets the server share spent models between serverless instances (a cold instance then skips them at once). */
export const setSpentListener = (fn: typeof onSpent) => void (onSpent = fn);
export const markSpent = (model: string, now = Date.now()) => { const until = nextReset(now); spent.set(model, until); onSpent?.(model, until); };
/** Spent models another instance recorded (kept when they end later than what this instance knows). */
export function importSpent(rows: Record<string, number>, now = Date.now()) {
  for (const [m, until] of Object.entries(rows ?? {})) if (typeof until === "number" && until > now && (spent.get(m) ?? 0) < until) spent.set(m, until);
}
export const isSpent = (model: string, now = Date.now()) => (spent.get(model) ?? 0) > now;
/** Models whose daily quota is used up right now (admin/health). */
export const spentModels = (now = Date.now()) => [...spent].filter(([, t]) => t > now).map(([m]) => m);
export const _resetSpent = () => spent.clear();

/**
 * Every other Gemini model this key can use (flash, flash-lite, pro…). Each has its OWN free daily quota, so
 * rotating through all of them multiplies the free capacity instead of stopping at the first three.
 */
let pool: string[] = [];
let poolAt = 0;
/**
 * Every model this key can call (from the same models.list). A configured or fallback name Google doesn't list
 * (prod, Dec 2026: «gemini-flash-latest», «gemini-4-argon») is skipped instead of costing each student a 404
 * and a walk down the chain. Empty until the list is read (then nothing is skipped).
 */
const listed = new Set<string>();
/** Pure: may a call try this model? Not if Google said 404, or if Google's list is known and doesn't have it. */
export const modelUsable = (m: string, known: ReadonlySet<string>, gone: ReadonlySet<string>) => !gone.has(m) && (!known.size || known.has(m));
const usable = (m: string) => modelUsable(m, listed, missing);
/** Pure: the usable general models in a models.list answer, best first. */
export function pickGeminiPool(models: { name?: string; supportedActions?: string[] }[]): string[] {
  const all = models
    .map((m) => ({ id: (m.name ?? "").replace(/^models\//, ""), acts: m.supportedActions ?? [] }))
    .filter((m) => m.id && m.acts.includes("generateContent") && /^gemini-/i.test(m.id) && !/(tts|image|live|audio|embed|native|robotics|computer|thinking-exp|learnlm)/i.test(m.id));
  const ver = (id: string) => Number(id.match(/(\d+(?:\.\d+)?)/)?.[1] ?? 0);
  const rank = (id: string) => (/(exp|preview)/i.test(id) ? 2 : 0) + (/lite/i.test(id) ? 1 : 0);
  all.sort((a, b) => ver(b.id) - ver(a.id) || rank(a.id) - rank(b.id) || a.id.localeCompare(b.id));
  return [...new Set(all.map((m) => m.id))].slice(0, 12);
}
async function geminiPool(): Promise<string[]> {
  if (pool.length && Date.now() - poolAt < 6 * 3_600_000) return pool;
  if (process.env.GEMINI_POOL === "off") return [];
  try {
    const pager = await ai().models.list({ config: { pageSize: 100 } });
    const models: { name?: string; supportedActions?: string[] }[] = [];
    for await (const m of pager) { models.push(m); if (models.length >= 300) break; }
    listed.clear();
    for (const m of models) if ((m.supportedActions ?? []).includes("generateContent") && m.name) listed.add(m.name.replace(/^models\//, ""));
    pool = pickGeminiPool(models).filter((m) => !missing.has(m));
    poolAt = Date.now();
  } catch { poolAt = Date.now() - 5 * 3_600_000; /* retry in an hour */ }
  return pool;
}
/**
 * «الـ lite آخر حاجة»: the «flash-lite» models answer fast but write weaker Arabic (production, Dec 2026: «يححصل»,
 * «بنفس العكس», English terms in an Arabic-track chemistry answer). They keep their own quota, so once the strong
 * models are used up for the day they used to answer EVERY student. Now they are only a late fallback: when the
 * strong ones are gone, the free chain (gpt-oss-120b, GPT-4.1 mini …) answers first.
 */
export const isLiteModel = (m: string) => /lite/i.test(m);
/**
 * True while at least one Gemini model still has quota today (callers skip straight to the free chain otherwise).
 * strong: only count the non-lite models.
 */
export function geminiHasQuota(now = Date.now(), opts: { strong?: boolean } = {}): boolean {
  if (!geminiConfigured()) return false;
  const known = [...new Set([...overloadChain(), ...pool])].filter((m) => !opts.strong || !isLiteModel(m));
  return known.some((m) => !isSpent(m, now));
}
/** A strong (non-lite) Gemini model still has quota today. */
export const geminiStrongLeft = (now = Date.now()) => geminiHasQuota(now, { strong: true });

/** Busy/overloaded (429/5xx) → back off and retry twice (free tier hits per-minute caps often). */
/** Overload fallback chain: chat → fast → FALLBACK, each tried once per call. Env: GEMINI_OVERLOAD_CHAIN (comma list). */
export function overloadChain(): string[] {
  const env = process.env.GEMINI_OVERLOAD_CHAIN;
  return env ? env.split(",").map((x) => x.trim()).filter(Boolean) : [geminiModel("chat"), geminiModel("fast"), FALLBACK()];
}
/** deadline (epoch ms): a student is waiting — never retry past it (each try gets only the time left). */
/**
 * Which models a call may use: "strong" never slides to a «lite» model (the caller has better ones next; a lite
 * model the owner set as the main one is kept), "lite" uses only the lite ones (the late fallback, after the
 * strong ones and the free chain failed), "any" both.
 */
export type GTier = "strong" | "lite" | "any";
async function generate(model: string, contents: Content[], config: GenerateContentConfig, deadline?: number, tier: GTier = "any") {
  const used = new Set<string>();
  const extra = await geminiPool().catch(() => [] as string[]);
  const main = model;
  const fits = (m: string) => tier === "any" || (tier === "strong" ? !isLiteModel(m) || m === main : isLiteModel(m));
  const ladder = () => [...new Set([...overloadChain(), ...extra])].filter((m) => fits(m) && usable(m));
  const allowLite = tier !== "strong";
  // Today's quota for this model is already gone, it is not of the asked tier, or Google doesn't serve it to this
  // key: start on the next one that has some.
  if (isSpent(model) || !fits(model) || !usable(model)) {
    const alt = ladder().find((m) => !isSpent(m));
    if (alt) model = alt;
    else if (isSpent(model) || !fits(model)) throw new GeminiError("rate_limited", allowLite ? "Gemini daily quota used up" : "Gemini strong models used up today");
    // else: nothing listed fits — try the configured one anyway (Google's list may be partial).
  }
  const waits = [3000, 9000];
  for (let i = 0; ; i++) {
    const left = deadline ? deadline - Date.now() : Infinity;
    if (left < 4000) throw new GeminiError("rate_limited", "AI is busy, retry shortly");
    const cfg = deadline ? { ...config, httpOptions: { ...config.httpOptions, timeout: Math.min(config.httpOptions?.timeout ?? left, left) } } : config;
    try {
      const r = await once(model, contents, cfg);
      lastAi = { at: new Date().toISOString(), model, served: r.modelVersion ?? null, ok: true, status: 200, error: null };
      onAi?.(lastAi);
      return r;
    } catch (e) {
      lastAi = { at: new Date().toISOString(), model, served: null, ok: false, status: e instanceof ApiError ? e.status : null, error: String((e as Error)?.message ?? e).slice(0, 160) };
      onAi?.(lastAi);
      // A per-call timeout (AbortError, not the caller's own abort) moves on like a 503 would.
      const timedOut = (e as Error)?.name === "AbortError" && !config.abortSignal?.aborted;
      if ((!transient(e) && !timedOut) || config.abortSignal?.aborted) throw e;
      // Overloaded (5xx) or out of quota (429): don't make the student wait out retries on the same model —
      // switch to the next model in the chain at once. Each Gemini model has its own quota, so a 429 on
      // one (very common on the free tier) is usually not a 429 on the next. Back off only once all are used.
      used.add(model);
      if (e instanceof ApiError && e.status === 429 && isDailyQuota(e.message)) { markSpent(model); console.warn(`Gemini ${model}: today's quota used up — skipped until reset`); }
      const next = ladder().find((m) => !used.has(m) && !isSpent(m)) ?? null;
      if (next) {
        console.error(`Gemini ${model} overloaded; switching to ${next}`);
        model = next;
        continue;
      }
      // Every model's daily quota is gone: waiting won't help today — let the caller move to the free chain now.
      if (isSpent(model)) throw new GeminiError("rate_limited", allowLite ? "Gemini daily quota used up" : "Gemini strong models used up today");
      if (i >= waits.length) throw e;
      if (deadline && Date.now() + waits[i] + 5000 > deadline) throw e;
      console.error(`Gemini ${(e as ApiError).status}; retry in ${waits[i]}ms`);
      await sleep(waits[i] + Math.random() * 1000, config.abortSignal);
    }
  }
}

/* ---------- structured JSON call ---------- */
export async function geminiStructured<T>(a: {
  task: GTask;
  system: string;
  parts: GPart[];
  schema: { parse: (v: unknown) => T };
  jsonSchema: Record<string, unknown>;
  effort: GEffort;
  maxTokens: number;
  signal?: AbortSignal;
  /** Which Gemini models may answer (default "strong": no «flash-lite»; "lite" = the late fallback after the free chain). */
  tier?: GTier;
}): Promise<{ data: T; usage: GUsage }> {
  let uploaded: string[] = [];
  try {
    const built = await toParts(a.parts, a.signal);
    uploaded = built.uploaded;
    const schema = toGeminiSchema(a.jsonSchema);
    const base: GenerateContentConfig = {
      systemInstruction: a.system,
      maxOutputTokens: Math.min(a.maxTokens + 8000, 65_536),
      thinkingConfig: { thinkingLevel: LEVEL[a.effort] },
      abortSignal: a.signal,
    };
    const contents: Content[] = [{ role: "user", parts: built.parts }];
    let res: GenerateContentResponse;
    try {
      res = await generate(geminiModel(a.task), contents, { ...base, responseMimeType: "application/json", responseJsonSchema: schema }, undefined, a.tier ?? "strong");
    } catch (err) {
      // Very large schemas can be rejected as too complex → retry once in plain JSON mode.
      if (!(err instanceof ApiError && err.status === 400 && /schema/i.test(err.message))) throw err;
      res = await generate(geminiModel(a.task), contents, { ...base, responseMimeType: "application/json", systemInstruction: `${a.system}\n\nReturn ONLY JSON matching this JSON Schema:\n${JSON.stringify(schema)}` }, undefined, a.tier ?? "strong");
    }
    const text = textOf(res);
    try {
      return { data: a.schema.parse(JSON.parse(text)), usage: usageOf(res) };
    } catch {
      throw new GeminiError("bad_output", "AI returned malformed data");
    }
  } catch (err) {
    return mapError(err, a.signal);
  } finally {
    // Student files never outlive the request (the Files API would keep them 48 h).
    for (const name of uploaded) ai().files.delete({ name }).catch(() => {});
  }
}

/* ---------- tutor chat ---------- */
export async function geminiChat(a: { system: string; history: { role: "user" | "assistant"; content: string }[]; question: string; tier?: GTier; budgetMs?: number }): Promise<{ text: string; usage: GUsage; model: string | null }> {
  const contents = chatContents(a.history, a.question);
  const config = (timeout: number): GenerateContentConfig => ({ systemInstruction: a.system, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW }, maxOutputTokens: 8000, httpOptions: { timeout } });
  // A student is staring at «بيفكّر…»: the whole answer (every model, every retry) must land in ~50s.
  // Before this, an overloaded Gemini walked 3 models × 30s + a 20s retry ≈ 2 minutes, then failed anyway.
  const deadline = Date.now() + (a.budgetMs ?? 50_000);
  try {
    const res = await generate(geminiModel("chat"), contents, config(25_000), deadline - 12_000, a.tier ?? "strong");
    const text = textOf(res, true).trim();
    if (text) return { text, usage: usageOf(res), model: res.modelVersion ?? null };
    throw new GeminiError("bad_output", "empty answer");
  } catch (err) {
    if (err instanceof GeminiError && err.code === "refused") return mapError(err);
    console.error("Gemini chat failed, retrying without history", (err as Error)?.message);
    // Second chance: no history (a malformed or huge history is the usual cause) on the fallback model.
    try {
      const left = deadline - Date.now();
      if (left < 5000) throw new GeminiError("rate_limited", "AI is busy, retry shortly");
      const fb = FALLBACK();
      // Strong-only call: a lite or used-up fallback is not a second chance (the free chain is next).
      if (isSpent(fb) || ((a.tier ?? "strong") === "strong" && isLiteModel(fb))) throw err;
      const res = await once(fb, chatContents([], a.question), config(Math.min(20_000, left)));
      const text = textOf(res, true).trim();
      if (!text) throw new GeminiError("bad_output", "empty answer");
      return { text, usage: usageOf(res), model: res.modelVersion ?? null };
    } catch (e2) {
      return mapError(e2);
    }
  }
}

/** Gemini wants turns that alternate user/model and start with the user: merge repeats, drop a leading model turn. */
export function chatContents(history: { role: "user" | "assistant"; content: string }[], question: string): Content[] {
  const out: { role: "user" | "model"; text: string }[] = [];
  for (const h of history.slice(-10)) {
    const role = h.role === "assistant" ? "model" : "user";
    if (!h.content.trim()) continue;
    if (!out.length && role === "model") continue;
    const last = out.at(-1);
    if (last && last.role === role) last.text += `\n\n${h.content}`;
    else out.push({ role, text: h.content });
  }
  const last = out.at(-1);
  if (last && last.role === "user") last.text += `\n\n${question}`;
  else out.push({ role: "user", text: question });
  return out.map((t) => ({ role: t.role, parts: [{ text: t.text.slice(0, 12000) }] }));
}

/** Admin self-test: one tiny call per tier → which model actually answered, latency, raw error. */
export async function geminiPing(task: GTask): Promise<{ task: GTask; configured: string; served: string | null; ms: number; error: string | null }> {
  // The chat tier is always probed on its own model (not today's pick), so a recovered model is noticed.
  const configured = task === "chat" ? process.env.GEMINI_MODEL_CHAT || "gemini-3.8-flash" : geminiModel(task);
  const t0 = Date.now();
  try {
    const res = await once(configured, [{ role: "user", parts: [{ text: "Reply with the single word OK." }] }], { maxOutputTokens: 20, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } });
    return { task, configured, served: res.modelVersion ?? configured, ms: Date.now() - t0, error: null };
  } catch (e) {
    const msg = e instanceof ApiError ? `${e.status}: ${e.message}` : String((e as Error)?.message ?? e);
    return { task, configured, served: null, ms: Date.now() - t0, error: msg.slice(0, 400) };
  }
}
