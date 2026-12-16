// «السلسلة»: every AI provider the owner adds in Vercel, tried one after another, so a student is
// never stopped because one provider is busy, out of free quota, or down.
//
// Gemini (and Claude) keep their own native code in engine.ts / ai-gemini.ts. This file adds every
// provider that speaks the OpenAI-compatible chat API — which is almost all of them. A provider is
// switched on simply by setting its key in Vercel; nothing else to configure. Order can be changed
// with AI_ORDER (comma separated names).
//
// Each provider has a «breaker»: after a 429 / quota error it rests for the time it asks (or a
// minute), after a bad key or missing model it rests for an hour, after a 5xx / timeout for 30s.
// Resting providers are skipped instantly, so a busy provider costs the student nothing.

import { countAi } from "./aiCount.js";

export interface ChainProvider {
  name: string;
  label: string;
  base: string;
  key: string;
  model: string;
  /** Rough input budget in characters (free tiers have small context / tokens-per-minute). */
  maxChars: number;
  /** Supports response_format: json_object. */
  json: boolean;
  headers?: Record<string, string>;
  /** The provider this entry belongs to (several models of one key → several entries, one breaker each). */
  base_name?: string;
}

interface Def {
  label: string;
  keyEnv: string;
  base: string | ((env: NodeJS.ProcessEnv) => string | null);
  model: string;
  maxChars: number;
  json?: boolean;
  headers?: Record<string, string>;
  /** Free tier exists (shown in the admin list). */
  free: boolean;
  /**
   * More models on the SAME key, tried after the main one. Each model has its own free limit and its own
   * breaker, so one key keeps answering after its first model is used up. Override: <NAME>_MODELS=a,b,c.
   */
  extra?: string[];
  /** Where the provider lists its models, when it isn't `${base}/models`. */
  catalog?: string;
}

/** Every OpenAI-compatible provider we know. Model can be overridden with <NAME>_MODEL. */
export const PROVIDERS: Record<string, Def> = {
  groq: { label: "Groq", keyEnv: "GROQ_API_KEY", base: "https://api.groq.com/openai/v1", model: "openai/gpt-oss-120b", maxChars: 24_000, free: true },
  cerebras: { label: "Cerebras", keyEnv: "CEREBRAS_API_KEY", base: "https://api.cerebras.ai/v1", model: "gpt-oss-120b", maxChars: 60_000, free: true },
  mistral: { label: "Mistral", keyEnv: "MISTRAL_API_KEY", base: "https://api.mistral.ai/v1", model: "mistral-small-latest", maxChars: 90_000, free: true },
  openrouter: {
    // gpt-oss-120b / DeepSeek V3 write clearly better Arabic than Llama 3.3; a retired id is re-discovered by itself.
    label: "OpenRouter", keyEnv: "OPENROUTER_API_KEY", base: "https://openrouter.ai/api/v1", model: "openai/gpt-oss-120b:free", maxChars: 90_000, free: true,
    headers: { "X-Title": "Tawaqqa" },
    extra: ["deepseek/deepseek-chat-v3-0324:free", "meta-llama/llama-3.3-70b-instruct:free", "qwen/qwen3-235b-a22b:free", "google/gemma-3-27b-it:free", "mistralai/mistral-small-3.2-24b-instruct:free"],
  },
  nvidia: { label: "NVIDIA", keyEnv: "NVIDIA_API_KEY", base: "https://integrate.api.nvidia.com/v1", model: "openai/gpt-oss-120b", maxChars: 90_000, json: false, free: true },
  sambanova: { label: "SambaNova", keyEnv: "SAMBANOVA_API_KEY", base: "https://api.sambanova.ai/v1", model: "Meta-Llama-3.3-70B-Instruct", maxChars: 60_000, json: false, free: true },
  cloudflare: {
    label: "Cloudflare Workers AI", keyEnv: "CLOUDFLARE_API_TOKEN",
    base: (e) => (e.CLOUDFLARE_ACCOUNT_ID ? `https://api.cloudflare.com/client/v4/accounts/${e.CLOUDFLARE_ACCOUNT_ID}/ai/v1` : null),
    model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", maxChars: 40_000, json: false, free: true,
  },
  // OVH AI Endpoints (Europe): ~400 requests/minute with a free key. Model names use «_» for dots.
  ovh: {
    label: "OVH AI Endpoints", keyEnv: "OVH_AI_ENDPOINTS_ACCESS_TOKEN", base: "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1",
    model: "Meta-Llama-3_3-70B-Instruct", maxChars: 60_000, json: false, free: true,
    extra: ["gpt-oss-120b", "Qwen3-32B", "Mistral-Small-3.2-24B-Instruct-2506"],
  },
  huggingface: { label: "Hugging Face", keyEnv: "HF_TOKEN", base: "https://router.huggingface.co/v1", model: "meta-llama/Llama-3.3-70B-Instruct", maxChars: 60_000, json: false, free: true },
  zai: { label: "Z.ai (GLM)", keyEnv: "ZAI_API_KEY", base: "https://api.z.ai/api/paas/v4", model: "glm-4.5-flash", maxChars: 90_000, free: true },
  // OpenTyphoon: ~200 requests/minute, no daily cap. Arabic is weaker than the others, so it sits late.
  typhoon: { label: "OpenTyphoon", keyEnv: "TYPHOON_API_KEY", base: "https://api.opentyphoon.ai/v1", model: "typhoon-v2.5-30b-a3b-instruct", maxChars: 40_000, json: false, free: true },
  // Cohere also has a free model trained for Arabic: tried right after the main one on the same key.
  cohere: { label: "Cohere", keyEnv: "COHERE_API_KEY", base: "https://api.cohere.ai/compatibility/v1", model: "command-a-03-2025", maxChars: 90_000, json: false, free: true, extra: ["command-r7b-arabic-02-2025"] },
  // From the GitHub lists of free AI APIs (awesome-free-llm-apis): free keys, no card. Off until the key is set.
  llm7: { label: "LLM7", keyEnv: "LLM7_API_KEY", base: "https://api.llm7.io/v1", model: "glm-5.3-flash", maxChars: 90_000, json: false, free: true, extra: ["DeepSeek-V4-Flash-0731", "deepseek-v4-pro"] },
  ollama: { label: "Ollama Cloud", keyEnv: "OLLAMA_API_KEY", base: "https://ollama.com/v1", model: "deepseek-v4-pro:0813", maxChars: 150_000, json: false, free: true, extra: ["minimax-m3"] },
  together: { label: "Together", keyEnv: "TOGETHER_API_KEY", base: "https://api.together.xyz/v1", model: "meta-llama/Llama-3.3-70B-Instruct-Turbo-Free", maxChars: 24_000, free: true },
  github: {
    label: "GitHub Models", keyEnv: "GITHUB_MODELS_TOKEN", base: "https://models.github.ai/inference", model: "openai/gpt-4.1-mini", maxChars: 24_000, free: true,
    extra: ["meta/llama-3.3-70b-instruct", "deepseek/deepseek-v3-0324", "mistral-ai/mistral-small-2503", "openai/gpt-4.1-nano"],
    catalog: "https://models.github.ai/catalog/models",
    // The headers GitHub's own docs send with every inference call (live: without them a call got a bare «OK»).
    headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
  },
  // Paid but cheap — the last safety net before Claude.
  deepseek: { label: "DeepSeek", keyEnv: "DEEPSEEK_API_KEY", base: "https://api.deepseek.com/v1", model: "deepseek-chat", maxChars: 150_000, free: false },
  openai: { label: "OpenAI", keyEnv: "OPENAI_API_KEY", base: "https://api.openai.com/v1", model: "gpt-4o-mini", maxChars: 150_000, free: false },
  xai: { label: "xAI (Grok)", keyEnv: "XAI_API_KEY", base: "https://api.x.ai/v1", model: "grok-3-mini", maxChars: 240_000, free: false }, // long uploads read whole (no Vercel variable needed)
  fireworks: { label: "Fireworks", keyEnv: "FIREWORKS_API_KEY", base: "https://api.fireworks.ai/inference/v1", model: "accounts/fireworks/models/llama-v3p3-70b-instruct", maxChars: 90_000, free: false },
  // Anything else OpenAI-compatible: CUSTOM_AI_BASE_URL + CUSTOM_AI_KEY + CUSTOM_AI_MODEL (+ CUSTOM_AI_MAX_CHARS),
  // e.g. paid Gemini Flash through OpenRouter (prepaid credit, no business registration).
  custom: { label: "Custom", keyEnv: "CUSTOM_AI_KEY", base: (e) => e.CUSTOM_AI_BASE_URL?.replace(/\/+$/, "") || null, model: "", maxChars: 60_000, free: false },
};

const DEFAULT_ORDER = Object.keys(PROVIDERS);

/**
 * «الأحسن الأول»: who answers first, per kind of work. A judgement from the Arabic each model writes for an
 * Egyptian student (not a benchmark run here): GPT-4.1 mini and gpt-oss-120b (Groq / Cerebras / NVIDIA /
 * OpenRouter) teach in clean Arabic; Cohere Command A is Arabic-strong but has a small monthly free cap; GLM,
 * Mistral Small and Llama 3.3 slip more (English words, odd phrasing); OpenTyphoon is weakest in Arabic.
 * Gemini «flash-lite» is not here at all: it is the late fallback after this whole chain (engine.ts).
 *  - chat: a student is waiting; the fast chat races 3 at a time, so the first three are all strong ones.
 *  - json: structured study material (MCQs, notes, solutions): JSON discipline + Arabic + context size.
 *  - check: the blind answer-key checker — a DIFFERENT model family first (GPT-4.1 mini, DeepSeek), so a
 *    question written by gpt-oss is not re-solved by the same model that wrote its key.
 * Override per task with AI_ORDER_CHAT / AI_ORDER_JSON / AI_ORDER_CHECK, or all with AI_ORDER. Paid stay last.
 */
export type ChainTask = "chat" | "json" | "check";
export const TASK_ORDER: Record<ChainTask, string[]> = {
  chat: ["nvidia", "groq", "github", "cerebras", "openrouter", "cohere", "zai", "mistral", "sambanova", "ovh", "cloudflare", "huggingface", "together", "typhoon"],
  json: ["nvidia", "groq", "cerebras", "github", "openrouter", "mistral", "zai", "cohere", "sambanova", "ovh", "cloudflare", "huggingface", "together", "typhoon"],
  check: ["github", "openrouter", "cohere", "groq", "cerebras", "nvidia", "mistral", "zai", "sambanova", "ovh", "cloudflare", "huggingface", "together", "typhoon"],
};

/**
 * Keys pasted into Vercel often carry invisible passengers: quotes, "Bearer ", a newline, or zero-width
 * characters picked up when copying from a chat or a page. Any of them makes fetch throw before the
 * request even leaves («network») or the provider answer 401. API keys are plain ASCII: keep only that.
 */
export function cleanKey(raw: string | undefined): string {
  return (raw ?? "").replace(/[^\x21-\x7E]/g, "").replace(/^["'`]+|["'`]+$/g, "").replace(/^Bearer/i, "");
}

/**
 * Providers retire models all the time (404 / 410 Gone). Instead of the chain silently losing a
 * provider until someone edits Vercel, we ask it which models it has and pick the best one we like.
 */
const discovered = new Map<string, string>();
/** Models a key has proven useless (gone, or answering empty): discovery never picks them again. */
const badModels = new Map<string, Set<string>>();
const markBad = (baseName: string, model: string) => { const s = badModels.get(baseName) ?? new Set<string>(); s.add(model); badModels.set(baseName, s); };
const PREFER = [/gpt-oss-120b/i, /llama-3\.3-70b/i, /llama-4-(maverick|scout)/i, /qwen3?[-.\w]*(480b|235b|72b|32b|30b)/i, /deepseek[-\w]*(v3|chat|r1)/i, /kimi-k2/i, /glm-4/i, /gemma-?3[-\w]*27b/i, /gpt-oss-20b/i, /mistral-(small|medium|large)|mixtral/i, /nemotron[-\w]*(49|70|253)b/i, /hermes[-\w]*(70|405)b/i, /llama[-\w]*70b/i];
const NOT_CHAT = /embed|whisper|tts|speech|guard|rerank|image|vision|audio|ocr|moderation|transcri|safety|toolcall|tool-call|router|reward|classif/i;
/** "lfm-3-1.7b" → 1.7, "qwen3-30b-a3b" → 30 (the biggest "<n>b" in the id); null when the id names no size. */
export function sizeOf(id: string): number | null {
  const all = [...id.toLowerCase().matchAll(/(?:^|[-_/.:])(\d+(?:\.\d+)?)b(?=$|[-_/.:])/g)].map((m) => Number(m[1]));
  return all.length ? Math.max(...all) : null;
}
/**
 * Best model for a student: a family we trust first; else the biggest named size ≥ 20B; else (only on
 * OpenRouter's free list, which changes every month) a model of unknown size, longest context first.
 * Never a tiny model (< 8B) — a 1.7B model answers in broken Arabic, which is worse than skipping.
 */
export function pickModel(ids: string[], provider: string, avoid: Set<string> = new Set(), ctx: Record<string, number> = {}): string | null {
  const usable = ids.filter((id) => !avoid.has(id) && !NOT_CHAT.test(id) && (provider !== "openrouter" || id.endsWith(":free")))
    .filter((id) => (sizeOf(id) ?? 99) >= 8);
  for (const re of PREFER) { const hit = usable.find((id) => re.test(id)); if (hit) return hit; }
  const big = usable.filter((id) => (sizeOf(id) ?? 0) >= 20).sort((a, b) => sizeOf(b)! - sizeOf(a)!);
  if (big[0]) return big[0];
  if (provider !== "openrouter") return null;
  return usable.filter((id) => sizeOf(id) === null).sort((a, b) => (ctx[b] ?? 0) - (ctx[a] ?? 0))[0] ?? null;
}
async function discover(p: ChainProvider): Promise<string | null> {
  const baseName = p.base_name ?? p.name;
  try {
    const r = await fetch(PROVIDERS[baseName]?.catalog ?? `${p.base}/models`, { headers: { Authorization: `Bearer ${p.key}`, ...(p.headers ?? {}) }, signal: AbortSignal.timeout(10_000) });
    if (!r.ok) return null;
    const raw = (await r.json()) as { data?: { id?: string; context_length?: number }[] } | { id?: string; context_length?: number }[];
    const list = Array.isArray(raw) ? raw : raw.data ?? [];
    // Siblings on the same key already use their models: pick a different one, so each entry stays distinct.
    const siblings = new Set(chainProviders().filter((x) => (x.base_name ?? x.name) === baseName && x.name !== p.name).map((x) => x.model));
    for (const m of badModels.get(baseName) ?? []) siblings.add(m);
    const ctx = Object.fromEntries(list.map((m) => [String(m.id ?? ""), Number(m.context_length) || 0]));
    const pick = pickModel(list.map((m) => String(m.id ?? "")).filter(Boolean), baseName, siblings, ctx);
    if (pick && pick !== p.model) { discovered.set(p.name, pick); console.info(`chain: ${p.name} model ${p.model} retired → using ${pick}`); return pick; }
  } catch { /* discovery is best-effort */ }
  return null;
}

/** Providers switched on in Vercel, in order. */
export function chainProviders(env: NodeJS.ProcessEnv = process.env, task?: ChainTask): ChainProvider[] {
  const named = (task && env[`AI_ORDER_${task.toUpperCase()}`]) || env.AI_ORDER || "";
  const order = [...named.split(/[,\s]+/).map((s) => s.trim().toLowerCase()).filter((s) => s in PROVIDERS), ...(task ? TASK_ORDER[task] : [])];
  // «المجاني الأول»: paid providers always come after every free one, even when AI_ORDER names them first,
  // so a paid key is the safety net and not the daily engine (a $20 monthly cap ran out this way).
  // AI_PAID_FIRST=1 brings back the old order.
  const all = [...new Set([...order, ...DEFAULT_ORDER])];
  const names = env.AI_PAID_FIRST === "1" ? all : [...all.filter((n) => PROVIDERS[n].free !== false), ...all.filter((n) => PROVIDERS[n].free === false)];
  const groups: ChainProvider[][] = [];
  for (const name of names) {
    const out: ChainProvider[] = [];
    groups.push(out);
    const d = PROVIDERS[name];
    const key = cleanKey(env[d.keyEnv]);
    const base = typeof d.base === "function" ? d.base(env) : d.base;
    if (!key || !base) continue;
    // <NAME>_MODELS=a,b,c replaces the whole list; otherwise <NAME>_MODEL (or a discovered one) + the extras.
    const listEnv = env[`${name.toUpperCase()}_MODELS`]?.split(",").map((x) => x.trim()).filter(Boolean);
    // The key's own prefix works too: CUSTOM_AI_KEY → CUSTOM_AI_MODEL / CUSTOM_AI_MAX_CHARS (as documented).
    const pre = d.keyEnv.replace(/_(API_)?KEY$/, "");
    const models = listEnv?.length ? listEnv : [env[`${name.toUpperCase()}_MODEL`]?.trim() || env[`${pre}_MODEL`]?.trim() || d.model, ...(d.extra ?? [])];
    const maxChars = Number(env[`${pre}_MAX_CHARS`] || env[`${name.toUpperCase()}_MAX_CHARS`]) || d.maxChars;
    models.forEach((m, i) => {
      const entry = i === 0 ? name : `${name}~${i + 1}`;
      const model = discovered.get(entry) || m;
      if (!model) return;
      out.push({ name: entry, base_name: name, label: i === 0 ? d.label : `${d.label} · ${model.split("/").pop()}`, base, key, model, maxChars, json: d.json !== false, headers: d.headers });
    });
  }
  // Every provider's main model first, then every provider's 2nd model, and so on: a student's question
  // spreads over different providers (different limits) before it spends a second model of the same key.
  const out: ChainProvider[] = [];
  for (let i = 0; groups.some((g) => g[i]); i++) for (const g of groups) if (g[i]) out.push(g[i]);
  return out;
}

export const chainConfigured = () => chainProviders().length > 0;
/** Some awake provider can read `chars` of input without clipping it. */
export const chainFits = (chars: number) => chainProviders().some((p) => !resting(p.name) && p.maxChars >= chars);
/** Same, but only FREE providers count (so "text first" never sends a long upload to a paid model while Gemini is free). */
export const chainFitsFree = (chars: number) => chainProviders().some((p) => !resting(p.name) && p.maxChars >= chars && PROVIDERS[p.base_name ?? p.name]?.free !== false);

// ---- breaker ----------------------------------------------------------------------------------
const restUntil = new Map<string, number>();
const lastError = new Map<string, string>();
/** When each resting provider comes back (ms epoch), for «🚦 الدور»'s «ارجع الساعة كذا». */
export function restEnds(now = Date.now()): number[] {
  return chainProviders().map((p) => restUntil.get(p.name) ?? 0).filter((t) => t > now);
}
export function resting(name: string, now = Date.now()) {
  return (restUntil.get(name) ?? 0) > now;
}
let onRest: ((name: string, until: number, why: string) => void) | null = null;
/** Lets the server share rests between serverless instances (a cold instance then skips dead providers at once). */
export const setRestListener = (fn: typeof onRest) => void (onRest = fn);
/** Providers rested only for a short blip (timeout, network, 5xx): safe to try again as a last resort. */
const blipRest = new Set<string>();
function rest(name: string, ms: number, why: string) {
  restUntil.set(name, Date.now() + ms);
  lastError.set(name, why);
  if (ms <= 30_000) blipRest.add(name); else blipRest.delete(name);
  // Only rests worth sharing (a bad key / missing model / quota) — a 30 s blip stays local.
  if (ms >= 60_000) onRest?.(name, Date.now() + ms, why);
}
/** Rests other instances recorded: kept only when they end later than what this instance knows. */
export function importRests(rows: Record<string, { until: number; why: string }>, now = Date.now()) {
  for (const [name, r] of Object.entries(rows ?? {})) {
    if (!r || typeof r.until !== "number" || r.until <= now) continue;
    if ((restUntil.get(name) ?? 0) < r.until) { restUntil.set(name, r.until); lastError.set(name, String(r.why ?? "").slice(0, 80)); blipRest.delete(name); }
  }
}
/** For the admin page: which providers are up right now. */
export function chainStatus() {
  const now = Date.now();
  return chainProviders().map((p) => ({ name: p.name, label: p.label, model: p.model, paid: PROVIDERS[p.base_name ?? p.name]?.free === false, resting: resting(p.name, now), restSeconds: Math.max(0, Math.round(((restUntil.get(p.name) ?? 0) - now) / 1000)), lastError: lastError.get(p.name) ?? null, health: modelHealth(p.name) }));
}
export function _resetBreakers() {
  restUntil.clear();
  lastError.clear();
  blipRest.clear();
  badModels.clear();
  discovered.clear();
}

export class ChainError extends Error {
  constructor(public code: "rate_limited" | "upstream" | "bad_output" | "aborted" | "unconfigured", message: string) {
    super(message);
  }
}

type Msg = { role: "system" | "user" | "assistant"; content: string };

function clip(text: string, max: number) {
  if (text.length <= max) return text;
  const fair = fairClip(text, max);
  return fair ?? `${text.slice(0, max)}\n…[اتقص جزء من النص عشان الطول]`;
}

/**
 * Several files over budget: every <document> keeps its own fair share (its start), so a past exam at the
 * end of a long upload is never dropped whole. null = not a multi-file text (plain clip instead).
 */
export function fairClip(text: string, max: number): string | null {
  const parts = text.split(/(?=<document[\s>])/);
  if (parts.filter((p) => p.startsWith("<document")).length < 2) return null;
  const note = "\n…[اتقص جزء عشان الطول]\n</document>";
  const budget = Math.max(0, max - parts.length * note.length);
  // Water-filling: short files keep everything, the long ones split what's left equally.
  const lens = parts.map((p) => p.length);
  const share = new Array(parts.length).fill(0);
  let left = budget, open = parts.map((_, i) => i);
  while (open.length && left > 0) {
    const each = Math.floor(left / open.length);
    if (!each) break;
    const next: number[] = [];
    for (const i of open) {
      const take = Math.min(each, lens[i] - share[i]);
      share[i] += take; left -= take;
      if (share[i] < lens[i]) next.push(i);
    }
    if (next.length === open.length && next.every((i) => share[i] < lens[i]) && left < next.length) break;
    open = next;
  }
  return parts.map((p, i) => (share[i] >= p.length ? p : p.slice(0, share[i]) + (p.startsWith("<document") ? note : ""))).join("");
}

/** Fit a conversation into a provider's budget: keep the question, trim the system context first. */
function fit(msgs: Msg[], max: number): Msg[] {
  const total = msgs.reduce((n, m) => n + m.content.length, 0);
  if (total <= max) return msgs;
  const sys = msgs[0]?.role === "system" ? msgs[0] : null;
  const rest = sys ? msgs.slice(1) : msgs;
  // Keep the latest turns (the last one is the question).
  const kept: Msg[] = [];
  let used = 0;
  for (let i = rest.length - 1; i >= 0; i--) {
    const m = { ...rest[i], content: clip(rest[i].content, Math.floor(max * 0.6)) };
    if (used + m.content.length > max * 0.6 && kept.length) break;
    kept.unshift(m);
    used += m.content.length;
  }
  return sys ? [{ role: "system", content: clip(sys.content, Math.max(2000, max - used)) }, ...kept] : kept;
}

// ---- model health (Ch.16): success / errors / timeouts / rate limits / p50 / p95 per provider ----
type Shot = { at: number; ms: number; kind: "ok" | "rate" | "timeout" | "error" };
const shots = new Map<string, Shot[]>();
const SHOTS_KEPT = 100;
export function recordShot(name: string, ms: number, kind: Shot["kind"], at = Date.now()) {
  const list = shots.get(name) ?? [];
  list.push({ at, ms, kind });
  if (list.length > SHOTS_KEPT) list.splice(0, list.length - SHOTS_KEPT);
  shots.set(name, list);
}
const pct = (sorted: number[], q: number) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] : null);
/** This instance's last 100 calls per provider (serverless: each instance sees its own share). */
export function modelHealth(name: string) {
  const list = shots.get(name) ?? [];
  const n = list.length;
  const okMs = list.filter((x) => x.kind === "ok").map((x) => x.ms).sort((a, b) => a - b);
  const count = (k: Shot["kind"]) => list.filter((x) => x.kind === k).length;
  return {
    calls: n,
    successRate: n ? Math.round((okMs.length / n) * 100) : null,
    timeouts: count("timeout"),
    rateLimited: count("rate"),
    errors: count("error"),
    p50Ms: pct(okMs, 0.5),
    p95Ms: pct(okMs, 0.95),
  };
}
export const _resetShots = () => shots.clear();

async function callOne(p: ChainProvider, msgs: Msg[], o: { json: boolean; maxTokens: number; timeoutMs: number; signal?: AbortSignal; cut?: boolean }): Promise<{ text: string; model: string; input: number; output: number }> {
  const t0 = Date.now();
  try {
    const r = await callOneRaw(p, msgs, o);
    recordShot(p.name, Date.now() - t0, "ok");
    // A last-resort try that worked: it's back, no need to wait out the rest of its blip.
    if (blipRest.has(p.name)) { restUntil.delete(p.name); blipRest.delete(p.name); }
    return r;
  } catch (e) {
    if (!(e instanceof ChainError && e.code === "aborted")) {
      const m = String((e as Error).message ?? "");
      recordShot(p.name, Date.now() - t0, e instanceof ChainError && e.code === "rate_limited" ? "rate" : /timeout|abort/i.test(m) || (lastError.get(p.name) ?? "") === "timeout" ? "timeout" : "error");
    }
    throw e;
  }
}

async function callOneRaw(p: ChainProvider, msgs: Msg[], o: { json: boolean; maxTokens: number; timeoutMs: number; signal?: AbortSignal; cut?: boolean }): Promise<{ text: string; model: string; input: number; output: number }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(new Error("timeout")), o.timeoutMs);
  const onAbort = () => ctrl.abort(new Error("aborted"));
  o.signal?.addEventListener("abort", onAbort, { once: true });
  try {
    let model = p.model;
    const send = (withJson: boolean) => fetch(`${p.base}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${p.key}`, "Content-Type": "application/json", ...(p.headers ?? {}) },
      body: JSON.stringify({
        model,
        messages: fit(msgs, p.maxChars),
        max_tokens: o.maxTokens,
        temperature: 0.4,
        ...(withJson ? { response_format: { type: "json_object" } } : {}),
      }),
      signal: ctrl.signal,
    });
    let r = await send(o.json && p.json);
    // Some models reject response_format: retry once without it (we still parse JSON ourselves).
    if (r.status === 400 && o.json && p.json) r = await send(false);
    // Model retired or renamed: find the provider's current one and try again once.
    if (r.status === 404 || r.status === 410 || (r.status === 400 && /model/i.test(await r.clone().text().catch(() => "")))) {
      markBad(p.base_name ?? p.name, model);
      const next = await discover(p);
      if (next) { model = next; r = await send(o.json && p.json); if (r.status === 400 && o.json && p.json) r = await send(false); }
    }
    if (r.status === 429 || r.status === 402) {
      const after = Number(r.headers.get("retry-after"));
      // 402 from a paid provider = billing refused (no credit / spending limit hit): retrying every minute is
      // pointless, so rest it for an hour and say so plainly in the admin.
      // Any 402 is a billing/plan refusal (free plans too, e.g. an unverified account): rest an hour, not a minute.
      const billing = r.status === 402;
      rest(p.name, billing ? 3_600_000 : Number.isFinite(after) && after > 0 ? Math.min(after, 3600) * 1000 : 60_000, billing ? "402 billing: credit or spending limit" : `${r.status} busy / quota`);
      throw new ChainError("rate_limited", `${p.name} ${r.status}`);
    }
    if (r.status === 401 || r.status === 403) {
      // A bad key is bad for every model on it: rest them all at once.
      for (const x of chainProviders()) if ((x.base_name ?? x.name) === (p.base_name ?? p.name)) rest(x.name, 3_600_000, `${r.status} bad key`);
      throw new ChainError("upstream", `${p.name} ${r.status}`);
    }
    if (r.status === 404 || r.status === 410) { rest(p.name, 3_600_000, `${r.status} model not found`); throw new ChainError("upstream", `${p.name} ${r.status}`); }
    if (r.status === 413) throw new ChainError("upstream", `${p.name} too large`);
    if (!r.ok) { rest(p.name, 30_000, `${r.status} error`); throw new ChainError("upstream", `${p.name} ${r.status}`); }
    type Reply = { model?: string; choices?: { message?: { content?: string | null } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
    const textOf = (d: Reply) => (d.choices?.[0]?.message?.content ?? "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
    // A 200 that isn't JSON (seen live: GitHub Models answering a bare «OK») is not a network blip: the key or
    // the endpoint is wrong. Rest it an hour with a message the admin can act on, instead of retrying every 30 s.
    const body = await r.text();
    let data: Reply;
    try { data = JSON.parse(body) as Reply; } catch {
      // Say WHERE the answer came from: a redirect to another page, or a plain-text/HTML reply, points at the
      // address or the network, not the key.
      let at = "";
      try { const u = new URL(r.url); at = r.redirected ? ` ← redirected to ${u.host}${u.pathname}` : ""; } catch { /* no url */ }
      const type = (r.headers.get("content-type") ?? "?").split(";")[0];
      rest(p.name, 3_600_000, `not an AI reply (${JSON.stringify(body.trim().slice(0, 20))}, ${r.status} ${type}${at}): check the key`);
      throw new ChainError("upstream", `${p.name} non-JSON 200`);
    }
    let text = textOf(data);
    if (!text) {
      // An empty answer is the model's fault, not the key's (a thinking model that spent the whole budget
      // thinking, or an overloaded giant): never use that model again and try another on the same key once.
      markBad(p.base_name ?? p.name, model);
      const next = await discover(p);
      if (next && next !== model) {
        model = next;
        const r2 = await send(false);
        if (r2.ok) { data = (await r2.json()) as Reply; text = textOf(data); }
      }
      if (!text) { rest(p.name, 600_000, "empty answer"); throw new ChainError("bad_output", `${p.name} empty`); }
    }
    return { text, model: data.model || model, input: data.usage?.prompt_tokens ?? 0, output: data.usage?.completion_tokens ?? 0 };
  } catch (e) {
    if (e instanceof ChainError) throw e;
    if (o.signal?.aborted) throw new ChainError("aborted", "cancelled");
    const why = ((e as Error & { cause?: Error }).cause?.message || (e as Error).message || "").replace(p.key, "***").slice(0, 80);
    // Timed out only because the caller's budget was almost spent (not its own full timeout): the provider isn't
    // slow, the request is late. Benching it would make the next student wait for nothing (AI_FAIR_TIMEOUT=off → old way).
    if (ctrl.signal.aborted && o.cut && process.env.AI_FAIR_TIMEOUT !== "off") throw new ChainError("upstream", `${p.name} out of budget`);
    rest(p.name, 30_000, ctrl.signal.aborted ? "timeout" : `network${why ? `: ${why}` : ""}`);
    throw new ChainError("upstream", `${p.name} ${(e as Error).message}`);
  } finally {
    clearTimeout(timer);
    o.signal?.removeEventListener("abort", onAbort);
  }
}

/**
 * Try the awake providers until one answers. `parallel` > 1 races that many at once (a student is waiting:
 * the fastest healthy provider wins and the rest are cancelled), then the next group, and so on.
 */
async function runChain<T>(msgs: Msg[], o: { json: boolean; maxTokens: number; timeoutMs: number; signal?: AbortSignal; accept: (text: string) => T; budgetMs?: number; parallel?: number; task?: ChainTask }): Promise<{ value: T; provider: ChainProvider; model: string; input: number; output: number }> {
  const list = chainProviders(process.env, o.task ?? (o.json ? "json" : "chat"));
  if (!list.length) throw new ChainError("unconfigured", "no chain providers");
  const deadline = Date.now() + (o.budgetMs ?? 240_000);
  // A long input goes first to the providers that can read ALL of it (a clipped reading is worse than a later
  // provider); the order among them is kept (stable sort).
  const need = msgs.reduce((n, m) => n + m.content.length, 0);
  let awake = list.filter((p) => !resting(p.name)).sort((a, b) => Number(b.maxChars >= need) - Number(a.maxChars >= need));
  let sawBusy = awake.length < list.length;
  // «آخر محاولة»: everything is resting, but some only for a short blip (a timeout, a network hiccup, a 5xx).
  // Try those (soonest-back first) instead of failing the student at once. Never a bad key, billing or quota rest.
  // AI_LAST_RESORT=off → the old way.
  const probing = new Set<string>();
  if (!awake.length && process.env.AI_LAST_RESORT !== "off") {
    awake = list.filter((p) => blipRest.has(p.name)).sort((a, b) => (restUntil.get(a.name) ?? 0) - (restUntil.get(b.name) ?? 0));
    for (const p of awake) probing.add(p.name);
  }
  const width = Math.max(1, o.parallel ?? 1);
  for (let i = 0; i < awake.length; i += width) {
    if (o.signal?.aborted) throw new ChainError("aborted", "cancelled");
    const left = deadline - Date.now();
    if (left < 5_000) break;
    const group = awake.slice(i, i + width);
    const ctrl = new AbortController(); // cancels the losers of this group
    const onAbort = () => ctrl.abort();
    o.signal?.addEventListener("abort", onAbort, { once: true });
    try {
      return await Promise.any(group.map(async (p) => {
        // Re-checked here: an earlier group may have just rested this entry (e.g. its key turned out bad).
        if (resting(p.name) && !probing.has(p.name)) throw new ChainError("rate_limited", `${p.name} resting`);
        let r: Awaited<ReturnType<typeof callOne>>;
        try { r = await callOne(p, msgs, { ...o, signal: ctrl.signal, timeoutMs: Math.min(o.timeoutMs, left), cut: left < o.timeoutMs }); } catch (err) {
          if (!ctrl.signal.aborted) countAi(p.name, false); // a loser cancelled by the winner isn't a failure
          throw err;
        }
        try {
          const value = o.accept(r.text);
          countAi(p.name, true);
          return { value, provider: p, model: r.model, input: r.input, output: r.output };
        } catch {
          countAi(p.name, false);
          console.warn(`chain: ${p.name} returned unusable output, trying next`);
          throw new ChainError("bad_output", `${p.name} unusable`);
        }
      }));
    } catch (e) {
      if (o.signal?.aborted) throw new ChainError("aborted", "cancelled");
      for (const c of (e as AggregateError).errors ?? [e]) {
        if ((c as ChainError).code === "rate_limited") sawBusy = true;
        console.warn("chain:", (c as Error).message);
      }
    } finally {
      ctrl.abort();
      o.signal?.removeEventListener("abort", onAbort);
    }
  }
  throw new ChainError(sawBusy ? "rate_limited" : "upstream", "every provider failed");
}

export async function chainChat(a: { system: string; history: { role: "user" | "assistant"; content: string }[]; question: string; maxTokens?: number; signal?: AbortSignal; fast?: boolean; check?: (text: string) => boolean }) {
  const turns = a.history.slice(-10).filter((h, i) => !(i === 0 && h.role === "assistant"));
  const msgs: Msg[] = [{ role: "system", content: a.system }, ...turns.map((t) => ({ role: t.role, content: t.content })), { role: "user", content: a.question }];
  // fast: a student is staring at «بيفكّر…» — race 3 providers at a time and give up well inside a minute.
  // check: an answer that fails it (e.g. slid into Chinese) is treated like unusable output → next provider.
  const accept = (t: string) => { if (a.check && !a.check(t)) throw new Error("rejected by check"); return t; };
  const r = await runChain(msgs, a.fast
    ? { json: false, maxTokens: a.maxTokens ?? 3000, timeoutMs: 28_000, budgetMs: 50_000, parallel: 3, signal: a.signal, accept }
    : { json: false, maxTokens: a.maxTokens ?? 3000, timeoutMs: 60_000, budgetMs: 120_000, signal: a.signal, accept });
  return { text: r.value, provider: r.provider.name, model: r.model, input: r.input, output: r.output };
}

/** Pull the first JSON object out of a reply (models sometimes wrap it in prose or ```json). */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("no json");
  const raw = body.slice(start, end + 1);
  try {
    return JSON.parse(raw);
  } catch (e) {
    // Trailing commas are the most common open-model slip.
    const fixed = raw.replace(/,\s*([}\]])/g, "$1");
    if (fixed === raw) throw e;
    return JSON.parse(fixed);
  }
}

type JS = { type?: string | string[]; properties?: Record<string, JS>; required?: string[]; items?: JS; enum?: unknown[]; anyOf?: JS[]; oneOf?: JS[]; default?: unknown };

/**
 * Open models get the JSON *almost* right: "5" for 5, a lone object for a one-item list, "MCQ" for
 * "mcq", a missing list. One such slip used to throw away the whole answer and burn the next provider.
 * This walks the JSON Schema and repairs only those harmless slips; anything really wrong still fails zod.
 */
export function repairToSchema(v: unknown, s: JS | undefined): unknown {
  if (!s || typeof s !== "object") return v;
  const alts = s.anyOf ?? s.oneOf;
  if (alts) {
    if (v === undefined || v === "" || v === "null") { if (alts.some((a) => a.type === "null")) return null; }
    if (v === null) return null;
    const real = alts.filter((a) => a.type !== "null");
    return real.length === 1 ? repairToSchema(v, real[0]) : v;
  }
  const types = Array.isArray(s.type) ? s.type : s.type ? [s.type] : [];
  if (types.includes("null") && (v === null || v === undefined || v === "null" || v === "")) return null;
  const t = types.find((x) => x !== "null");
  if (s.enum && typeof v === "string") {
    const hit = s.enum.find((e) => typeof e === "string" && e.toLowerCase() === v.trim().toLowerCase().replace(/[\s-]+/g, "_"));
    return hit ?? s.enum.find((e) => typeof e === "string" && e.toLowerCase() === v.trim().toLowerCase()) ?? v;
  }
  switch (t) {
    case "object": {
      if (!v || typeof v !== "object" || Array.isArray(v)) return v;
      const o = { ...(v as Record<string, unknown>) };
      for (const [k, sub] of Object.entries(s.properties ?? {})) {
        if (o[k] === undefined && s.required?.includes(k)) o[k] = emptyFor(sub);
        if (o[k] !== undefined) o[k] = repairToSchema(o[k], sub);
      }
      return o;
    }
    case "array": {
      if (v === undefined || v === null) return [];
      const list = Array.isArray(v) ? v : [v];
      return list.map((x) => repairToSchema(x, s.items));
    }
    case "number": case "integer": {
      if (typeof v === "string" && /\d/.test(v)) { const n = Number(v.replace(/[^\d.\-]/g, "")); if (Number.isFinite(n)) return t === "integer" ? Math.round(n) : n; }
      return v;
    }
    case "string":
      return typeof v === "number" || typeof v === "boolean" ? String(v) : Array.isArray(v) && v.every((x) => typeof x === "string") ? v.join("\n") : v;
    case "boolean":
      return v === "true" ? true : v === "false" ? false : v;
    default:
      return v;
  }
}

function emptyFor(s: JS): unknown {
  const alts = s.anyOf ?? s.oneOf;
  if (alts?.some((a) => a.type === "null")) return null;
  const t = Array.isArray(s.type) ? s.type.find((x) => x !== "null") : s.type;
  if (Array.isArray(s.type) && s.type.includes("null")) return null;
  return t === "array" ? [] : t === "string" && !s.enum ? "" : undefined;
}

export async function chainStructured<T>(a: { system: string; text: string; schema: { parse: (v: unknown) => T }; jsonSchema: Record<string, unknown>; maxTokens: number; signal?: AbortSignal; task?: ChainTask }) {
  const schemaText = JSON.stringify(a.jsonSchema);
  const system = `${a.system}\n\nأخرج JSON فقط، كائن واحد مطابق تمامًا للـ JSON Schema ده، من غير أي كلام قبله أو بعده:\n${schemaText.length > 12_000 ? schemaText.slice(0, 12_000) : schemaText}`;
  const r = await runChain([{ role: "system", content: system }, { role: "user", content: a.text }], {
    json: true, maxTokens: Math.min(a.maxTokens, 16_000), timeoutMs: 150_000, signal: a.signal, task: a.task ?? "json",
    accept: (t) => a.schema.parse(repairToSchema(extractJson(t), a.jsonSchema as JS)),
  });
  return { data: r.value, provider: r.provider.name, model: r.model, input: r.input, output: r.output };
}

/** What the owner should do about each failure, in plain Egyptian Arabic (shown under the test). */
export function adviceFor(name: string, error: string): string {
  const d = PROVIDERS[name];
  const env = d?.keyEnv ?? "المفتاح";
  if (/^40[13]/.test(error)) return `المفتاح مرفوض: اعمل مفتاح جديد من موقع ${d?.label ?? name} وحطه في Vercel مكان ${env} (من غير مسافات أو علامات تنصيص)، وبعدين Redeploy.`;
  if (/^402 billing/.test(error)) return `${d?.label ?? name} رفض الطلب لأسباب فلوس (الرصيد خلص أو حد الصرف الشهري اتوصل). افتح لوحة الفواتير بتاعتهم وشوف Usage و Spending limit.`;
  if (/^402/.test(error)) return name === "mistral" ? "Mistral محتاج تفعّل الخطة المجانية «Experiment» وتأكد رقم موبايلك من console.mistral.ai ← Billing." : name === "huggingface" ? "الرصيد المجاني الشهري في Hugging Face خلص، بيرجع أول الشهر لوحده. مفيش حاجة تعملها." : `الحصة المجانية في ${d?.label ?? name} خلصت دلوقتي، بترجع لوحدها.`;
  if (/^429/.test(error)) return "مشغول دلوقتي أو الحصة الدقيقة خلصت، بيرجع لوحده خلال دقايق.";
  if (/^(404|410)/.test(error)) return `الموديل اتشال من عندهم، ومالقيناش بديل مناسب أوتوماتيك. لو عايز تحدد واحد: حط في Vercel متغير ${name.toUpperCase()}_MODEL باسم موديل موجود.`;
  if (/^network/.test(error)) return /header|ByteString|character/i.test(error) ? `في حرف مخفي في ${env}: امسحه من Vercel واكتبه تاني بنسخ من موقعهم مباشرة.` : "السيرفر ماقدرش يوصل لهم المرة دي، غالبًا مؤقت. جرّب تاني بعد دقيقة.";
  if (/^timeout/.test(error)) return "اتأخر في الرد. مش مشكلة: السلسلة بتعدّيه للي بعده.";
  return "";
}

/** Admin «🧪 جرّب السلسلة»: ask every configured provider a tiny question, in parallel. */
/**
 * «🩺 فحص كل ساعة»: one tiny call to every provider that is awake. A dead one (bad key, no credit, retired model,
 * non-AI reply) is rested by callOne exactly as if a student had hit it — and long rests are shared with every
 * instance — so no student waits on it later. Resting providers are skipped (their rest ends on its own).
 */
export async function sweepChain(timeoutMs = 12_000): Promise<{ name: string; ok: boolean; ms: number; error?: string }[]> {
  // One entry per account (extra models on the same key share its daily quota, e.g. OpenRouter's ~50 free calls
  // a day), and never a paid provider (a test call there costs money).
  const list = chainProviders().filter((p) => !resting(p.name) && p.name === (p.base_name ?? p.name) && PROVIDERS[p.name]?.free !== false);
  return Promise.all(list.map(async (p) => {
    const t0 = Date.now();
    try {
      await callOne(p, [{ role: "user", content: "رد بكلمة واحدة بس: تمام" }], { json: false, maxTokens: 200, timeoutMs });
      return { name: p.name, ok: true, ms: Date.now() - t0 };
    } catch (e) {
      return { name: p.name, ok: false, ms: Date.now() - t0, error: (lastError.get(p.name) ?? (e as Error).message.replace(p.key, "***")).slice(0, 80) };
    }
  }));
}

export async function testChain(): Promise<{ results: { name: string; label: string; model: string; ok: boolean; ms: number; reply?: string; error?: string; advice?: string }[]; missing: string[]; hints: string[] }> {
  const list = chainProviders();
  const results = await Promise.all(list.map(async (p) => {
    const t0 = Date.now();
    try {
      restUntil.delete(p.name); // a test always really asks
      const r = await callOne(p, [{ role: "user", content: "رد بكلمة واحدة بس: تمام" }], { json: false, maxTokens: 200, timeoutMs: 30_000 });
      return { name: p.name, label: p.label, model: r.model, ok: true, ms: Date.now() - t0, reply: r.text.slice(0, 40) };
    } catch (e) {
      const error = lastError.get(p.name) ?? (e as Error).message.replace(p.key, "***").slice(0, 120);
      return { name: p.name, label: p.label, model: discovered.get(p.name) ?? p.model, ok: false, ms: Date.now() - t0, error, advice: adviceFor(p.base_name ?? p.name, error) };
    }
  }));
  const on = new Set(list.map((p) => p.name));
  const missing = Object.entries(PROVIDERS).filter(([n, d]) => !on.has(n) && d.free).map(([, d]) => d.label);
  const hints: string[] = [];
  if (process.env.CLOUDFLARE_API_TOKEN && !process.env.CLOUDFLARE_ACCOUNT_ID) hints.push("Cloudflare: فيه CLOUDFLARE_API_TOKEN بس ناقص CLOUDFLARE_ACCOUNT_ID");
  if (!process.env.CLOUDFLARE_API_TOKEN && process.env.CLOUDFLARE_ACCOUNT_ID) hints.push("Cloudflare: فيه CLOUDFLARE_ACCOUNT_ID بس ناقص CLOUDFLARE_API_TOKEN");
  // Keys saved under a near-miss name (lowercase, spaces, NVIDIA_KEY…) are a common slip.
  const known = new Set(Object.values(PROVIDERS).map((d) => d.keyEnv));
  for (const k of Object.keys(process.env)) {
    const norm = k.trim().toUpperCase();
    if (known.has(k) || /^(GITHUB_TOKEN|VERCEL_|NEXT_)/.test(norm)) continue;
    const near = [...known].find((x) => x === norm || (x.split("_")[0] === norm.split("_")[0] && /KEY|TOKEN/.test(norm)));
    if (near && !process.env[near]) hints.push(`المتغير «${k}» اسمه غلط، لازم يكون بالظبط «${near}»`);
  }
  return { results, missing, hints };
}

/**
 * «👁️ قراية الصور ببلاش»: when Gemini is out of today's quota, a photo of notes/exam can still be read by the
 * free vision models (Groq's Llama 4 Scout, then GitHub Models' GPT-4.1 mini). Returns plain text, or throws.
 */
export const VISION = [
  { name: "groq", keyEnv: "GROQ_API_KEY", base: "https://api.groq.com/openai/v1", model: () => process.env.GROQ_VISION_MODEL || "meta-llama/llama-4-scout-17b-16e-instruct", maxB64: 3_900_000 },
  { name: "github", keyEnv: "GITHUB_MODELS_TOKEN", base: "https://models.github.ai/inference", model: () => process.env.GITHUB_VISION_MODEL || "openai/gpt-4.1-mini", maxB64: 12_000_000 },
  // More free eyes on keys the owner already has (no money): OpenRouter's free vision models, then NVIDIA.
  // Each has its own daily limit, so when one is used up the next one reads the page. Override with *_VISION_MODEL(S).
  ...(process.env.OPENROUTER_VISION_MODELS?.split(",").map((m) => m.trim()).filter(Boolean)
    ?? ["google/gemma-3-27b-it:free", "mistralai/mistral-small-3.2-24b-instruct:free", "meta-llama/llama-4-maverick:free", "qwen/qwen2.5-vl-72b-instruct:free"])
    .map((m) => ({ name: `openrouter·${m.split("/").pop()}`, keyEnv: "OPENROUTER_API_KEY", base: "https://openrouter.ai/api/v1", model: () => m, maxB64: 4_000_000 })),
  // Mistral's small model reads pictures too, on the same free key the text chain uses (images up to ~10 MB).
  { name: "mistral", keyEnv: "MISTRAL_API_KEY", base: "https://api.mistral.ai/v1", model: () => process.env.MISTRAL_VISION_MODEL || "mistral-small-latest", maxB64: 7_000_000 },
  // NVIDIA takes small inline pictures only: the page is shrunk to fit before it's sent.
  { name: "nvidia", keyEnv: "NVIDIA_API_KEY", base: "https://integrate.api.nvidia.com/v1", model: () => process.env.NVIDIA_VISION_MODEL || "meta/llama-4-maverick-17b-128e-instruct", maxB64: 180_000 },
];
/** Vision entries that failed with a quota/limit error rest a while, so the next page goes straight to one that answers. */
const visionRest = new Map<string, number>();
export const visionConfigured = () => VISION.some((v) => !!process.env[v.keyEnv]?.trim());
export async function chainVisionText(a: { system: string; prompt: string; image: { mime: string; b64: string }; maxTokens: number; signal?: AbortSignal; budgetMs?: number }): Promise<{ text: string; provider: string }> {
  let last: Error = new ChainError("upstream", "no vision provider");
  // One deadline for the whole page, not 90 s per provider: a page never waits minutes walking the list.
  const deadline = Date.now() + (a.budgetMs ?? 120_000);
  for (const v of VISION) {
    const key = process.env[v.keyEnv]?.trim();
    const left = deadline - Date.now();
    if (left < 5_000) { last = new ChainError("upstream", "vision: page deadline reached"); break; }
    if (!key || a.signal?.aborted || (visionRest.get(v.name) ?? 0) > Date.now()) continue;
    let image = a.image;
    if (image.b64.length > v.maxB64) {
      // Too big for this provider: a smaller copy of the same page (JPEG photos only).
      const { shrinkPhoto } = await import("./scanImages.js");
      const side = v.maxB64 < 400_000 ? 900 : 1400;
      const small = shrinkPhoto(Buffer.from(image.b64, "base64"), image.mime, side);
      if (!small || small.b64.length > v.maxB64) continue;
      image = small;
    }
    try {
      const r = await fetch(`${v.base}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "content-type": "application/json" },
        body: JSON.stringify({
          model: v.model(), temperature: 0.1, max_tokens: Math.min(a.maxTokens, 8000),
          messages: [{ role: "system", content: a.system }, { role: "user", content: [{ type: "text", text: a.prompt }, { type: "image_url", image_url: { url: `data:${image.mime};base64,${image.b64}` } }] }],
        }),
        signal: a.signal ? AbortSignal.any([a.signal, AbortSignal.timeout(Math.min(90_000, deadline - Date.now()))]) : AbortSignal.timeout(Math.min(90_000, deadline - Date.now())),
      });
      if (!r.ok) {
        // Out of today's free quota / no access to this model: rest it (10 min / 1 h) instead of asking every page.
        if (r.status === 429 || r.status === 402) visionRest.set(v.name, Date.now() + 10 * 60_000);
        else if (r.status === 401 || r.status === 403 || r.status === 404) visionRest.set(v.name, Date.now() + 60 * 60_000);
        last = new ChainError(r.status === 429 ? "rate_limited" : "upstream", `${v.name} vision ${r.status}`);
        continue;
      }
      const j = (await r.json()) as { choices?: { message?: { content?: string } }[] };
      const text = (j.choices?.[0]?.message?.content ?? "").trim();
      if (text.length >= 40) return { text, provider: v.name };
      last = new ChainError("bad_output", `${v.name} vision: empty`);
    } catch (e) {
      if (a.signal?.aborted) throw new ChainError("aborted", "Cancelled");
      // A hung provider: rest it a little, so the next page doesn't wait on it too.
      if ((e as Error)?.name === "TimeoutError") visionRest.set(v.name, Date.now() + 5 * 60_000);
      last = e as Error;
    }
  }
  throw last;
}
