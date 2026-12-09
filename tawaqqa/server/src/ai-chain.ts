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
}

interface Def {
  label: string;
  keyEnv: string;
  base: string | (() => string | null);
  model: string;
  maxChars: number;
  json?: boolean;
  headers?: Record<string, string>;
  /** Free tier exists (shown in the admin list). */
  free: boolean;
}

/** Every OpenAI-compatible provider we know. Model can be overridden with <NAME>_MODEL. */
export const PROVIDERS: Record<string, Def> = {
  groq: { label: "Groq", keyEnv: "GROQ_API_KEY", base: "https://api.groq.com/openai/v1", model: "openai/gpt-oss-120b", maxChars: 24_000, free: true },
  cerebras: { label: "Cerebras", keyEnv: "CEREBRAS_API_KEY", base: "https://api.cerebras.ai/v1", model: "gpt-oss-120b", maxChars: 60_000, free: true },
  mistral: { label: "Mistral", keyEnv: "MISTRAL_API_KEY", base: "https://api.mistral.ai/v1", model: "mistral-small-latest", maxChars: 90_000, free: true },
  openrouter: {
    label: "OpenRouter", keyEnv: "OPENROUTER_API_KEY", base: "https://openrouter.ai/api/v1", model: "meta-llama/llama-3.3-70b-instruct:free", maxChars: 90_000, free: true,
    headers: { "X-Title": "Tawaqqa" },
  },
  nvidia: { label: "NVIDIA", keyEnv: "NVIDIA_API_KEY", base: "https://integrate.api.nvidia.com/v1", model: "openai/gpt-oss-120b", maxChars: 90_000, json: false, free: true },
  sambanova: { label: "SambaNova", keyEnv: "SAMBANOVA_API_KEY", base: "https://api.sambanova.ai/v1", model: "Meta-Llama-3.3-70B-Instruct", maxChars: 60_000, json: false, free: true },
  cloudflare: {
    label: "Cloudflare Workers AI", keyEnv: "CLOUDFLARE_API_TOKEN",
    base: () => (process.env.CLOUDFLARE_ACCOUNT_ID ? `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/ai/v1` : null),
    model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", maxChars: 40_000, json: false, free: true,
  },
  huggingface: { label: "Hugging Face", keyEnv: "HF_TOKEN", base: "https://router.huggingface.co/v1", model: "meta-llama/Llama-3.3-70B-Instruct", maxChars: 60_000, json: false, free: true },
  zai: { label: "Z.ai (GLM)", keyEnv: "ZAI_API_KEY", base: "https://api.z.ai/api/paas/v4", model: "glm-4.5-flash", maxChars: 90_000, free: true },
  cohere: { label: "Cohere", keyEnv: "COHERE_API_KEY", base: "https://api.cohere.ai/compatibility/v1", model: "command-a-03-2025", maxChars: 90_000, json: false, free: true },
  together: { label: "Together", keyEnv: "TOGETHER_API_KEY", base: "https://api.together.xyz/v1", model: "meta-llama/Llama-3.3-70B-Instruct-Turbo-Free", maxChars: 24_000, free: true },
  github: { label: "GitHub Models", keyEnv: "GITHUB_MODELS_TOKEN", base: "https://models.github.ai/inference", model: "openai/gpt-4.1-mini", maxChars: 24_000, free: true },
  // Paid but cheap — the last safety net before Claude.
  deepseek: { label: "DeepSeek", keyEnv: "DEEPSEEK_API_KEY", base: "https://api.deepseek.com/v1", model: "deepseek-chat", maxChars: 150_000, free: false },
  openai: { label: "OpenAI", keyEnv: "OPENAI_API_KEY", base: "https://api.openai.com/v1", model: "gpt-4o-mini", maxChars: 150_000, free: false },
  xai: { label: "xAI (Grok)", keyEnv: "XAI_API_KEY", base: "https://api.x.ai/v1", model: "grok-3-mini", maxChars: 150_000, free: false },
  fireworks: { label: "Fireworks", keyEnv: "FIREWORKS_API_KEY", base: "https://api.fireworks.ai/inference/v1", model: "accounts/fireworks/models/llama-v3p3-70b-instruct", maxChars: 90_000, free: false },
  // Anything else OpenAI-compatible: CUSTOM_AI_BASE_URL + CUSTOM_AI_KEY + CUSTOM_AI_MODEL.
  custom: { label: "Custom", keyEnv: "CUSTOM_AI_KEY", base: () => process.env.CUSTOM_AI_BASE_URL?.replace(/\/+$/, "") || null, model: "", maxChars: 60_000, free: false },
};

const DEFAULT_ORDER = Object.keys(PROVIDERS);

/** Providers switched on in Vercel, in order. */
export function chainProviders(env: NodeJS.ProcessEnv = process.env): ChainProvider[] {
  const order = (env.AI_ORDER || "").split(/[,\s]+/).map((s) => s.trim().toLowerCase()).filter((s) => s in PROVIDERS);
  const names = [...new Set([...order, ...DEFAULT_ORDER])];
  const out: ChainProvider[] = [];
  for (const name of names) {
    const d = PROVIDERS[name];
    const key = env[d.keyEnv]?.trim();
    const base = typeof d.base === "function" ? d.base() : d.base;
    const model = env[`${name.toUpperCase()}_MODEL`]?.trim() || d.model;
    if (!key || !base || !model) continue;
    out.push({ name, label: d.label, base, key, model, maxChars: d.maxChars, json: d.json !== false, headers: d.headers });
  }
  return out;
}

export const chainConfigured = () => chainProviders().length > 0;

// ---- breaker ----------------------------------------------------------------------------------
const restUntil = new Map<string, number>();
const lastError = new Map<string, string>();
export function resting(name: string, now = Date.now()) {
  return (restUntil.get(name) ?? 0) > now;
}
function rest(name: string, ms: number, why: string) {
  restUntil.set(name, Date.now() + ms);
  lastError.set(name, why);
}
/** For the admin page: which providers are up right now. */
export function chainStatus() {
  const now = Date.now();
  return chainProviders().map((p) => ({ name: p.name, label: p.label, model: p.model, resting: resting(p.name, now), restSeconds: Math.max(0, Math.round(((restUntil.get(p.name) ?? 0) - now) / 1000)), lastError: lastError.get(p.name) ?? null }));
}
export function _resetBreakers() {
  restUntil.clear();
  lastError.clear();
}

export class ChainError extends Error {
  constructor(public code: "rate_limited" | "upstream" | "bad_output" | "aborted" | "unconfigured", message: string) {
    super(message);
  }
}

type Msg = { role: "system" | "user" | "assistant"; content: string };

function clip(text: string, max: number) {
  return text.length <= max ? text : `${text.slice(0, max)}\n…[اتقص جزء من النص عشان الطول]`;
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

async function callOne(p: ChainProvider, msgs: Msg[], o: { json: boolean; maxTokens: number; timeoutMs: number; signal?: AbortSignal }): Promise<{ text: string; model: string; input: number; output: number }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(new Error("timeout")), o.timeoutMs);
  const onAbort = () => ctrl.abort(new Error("aborted"));
  o.signal?.addEventListener("abort", onAbort, { once: true });
  try {
    const send = (withJson: boolean) => fetch(`${p.base}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${p.key}`, "Content-Type": "application/json", ...(p.headers ?? {}) },
      body: JSON.stringify({
        model: p.model,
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
    if (r.status === 429 || r.status === 402) {
      const after = Number(r.headers.get("retry-after"));
      rest(p.name, Number.isFinite(after) && after > 0 ? Math.min(after, 3600) * 1000 : 60_000, `${r.status} busy / quota`);
      throw new ChainError("rate_limited", `${p.name} ${r.status}`);
    }
    if (r.status === 401 || r.status === 403) { rest(p.name, 3_600_000, `${r.status} bad key`); throw new ChainError("upstream", `${p.name} ${r.status}`); }
    if (r.status === 404) { rest(p.name, 3_600_000, "404 model not found"); throw new ChainError("upstream", `${p.name} 404`); }
    if (r.status === 413) throw new ChainError("upstream", `${p.name} too large`);
    if (!r.ok) { rest(p.name, 30_000, `${r.status} error`); throw new ChainError("upstream", `${p.name} ${r.status}`); }
    const data = (await r.json()) as { model?: string; choices?: { message?: { content?: string | null } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
    const text = (data.choices?.[0]?.message?.content ?? "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
    if (!text) throw new ChainError("bad_output", `${p.name} empty`);
    return { text, model: data.model || p.model, input: data.usage?.prompt_tokens ?? 0, output: data.usage?.completion_tokens ?? 0 };
  } catch (e) {
    if (e instanceof ChainError) throw e;
    if (o.signal?.aborted) throw new ChainError("aborted", "cancelled");
    rest(p.name, 30_000, ctrl.signal.aborted ? "timeout" : "network");
    throw new ChainError("upstream", `${p.name} ${(e as Error).message}`);
  } finally {
    clearTimeout(timer);
    o.signal?.removeEventListener("abort", onAbort);
  }
}

/** Try every awake provider in order until one answers. */
async function runChain<T>(msgs: Msg[], o: { json: boolean; maxTokens: number; timeoutMs: number; signal?: AbortSignal; accept: (text: string) => T; budgetMs?: number }): Promise<{ value: T; provider: ChainProvider; model: string; input: number; output: number }> {
  const list = chainProviders();
  if (!list.length) throw new ChainError("unconfigured", "no chain providers");
  const deadline = Date.now() + (o.budgetMs ?? 240_000);
  let sawBusy = false;
  for (const p of list) {
    if (resting(p.name)) { sawBusy = true; continue; }
    if (o.signal?.aborted) throw new ChainError("aborted", "cancelled");
    const left = deadline - Date.now();
    if (left < 5_000) break;
    try {
      const r = await callOne(p, msgs, { ...o, timeoutMs: Math.min(o.timeoutMs, left) });
      try {
        return { value: o.accept(r.text), provider: p, model: r.model, input: r.input, output: r.output };
      } catch {
        console.warn(`chain: ${p.name} returned unusable output, trying next`);
        continue;
      }
    } catch (e) {
      const c = e as ChainError;
      if (c.code === "aborted") throw c;
      if (c.code === "rate_limited") sawBusy = true;
      console.warn("chain:", c.message);
    }
  }
  throw new ChainError(sawBusy ? "rate_limited" : "upstream", "every provider failed");
}

export async function chainChat(a: { system: string; history: { role: "user" | "assistant"; content: string }[]; question: string; maxTokens?: number; signal?: AbortSignal }) {
  const turns = a.history.slice(-10).filter((h, i) => !(i === 0 && h.role === "assistant"));
  const msgs: Msg[] = [{ role: "system", content: a.system }, ...turns.map((t) => ({ role: t.role, content: t.content })), { role: "user", content: a.question }];
  const r = await runChain(msgs, { json: false, maxTokens: a.maxTokens ?? 3000, timeoutMs: 60_000, budgetMs: 120_000, signal: a.signal, accept: (t) => t });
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

export async function chainStructured<T>(a: { system: string; text: string; schema: { parse: (v: unknown) => T }; jsonSchema: Record<string, unknown>; maxTokens: number; signal?: AbortSignal }) {
  const schemaText = JSON.stringify(a.jsonSchema);
  const system = `${a.system}\n\nأخرج JSON فقط، كائن واحد مطابق تمامًا للـ JSON Schema ده، من غير أي كلام قبله أو بعده:\n${schemaText.length > 12_000 ? schemaText.slice(0, 12_000) : schemaText}`;
  const r = await runChain([{ role: "system", content: system }, { role: "user", content: a.text }], {
    json: true, maxTokens: Math.min(a.maxTokens, 16_000), timeoutMs: 150_000, signal: a.signal,
    accept: (t) => a.schema.parse(repairToSchema(extractJson(t), a.jsonSchema as JS)),
  });
  return { data: r.value, provider: r.provider.name, model: r.model, input: r.input, output: r.output };
}

/** Admin «🧪 جرّب السلسلة»: ask every configured provider a tiny question, in parallel. */
export async function testChain(): Promise<{ results: { name: string; label: string; model: string; ok: boolean; ms: number; reply?: string; error?: string }[]; missing: string[]; hints: string[] }> {
  const list = chainProviders();
  const results = await Promise.all(list.map(async (p) => {
    const t0 = Date.now();
    try {
      restUntil.delete(p.name); // a test always really asks
      const r = await callOne(p, [{ role: "user", content: "رد بكلمة واحدة بس: تمام" }], { json: false, maxTokens: 200, timeoutMs: 30_000 });
      return { name: p.name, label: p.label, model: r.model, ok: true, ms: Date.now() - t0, reply: r.text.slice(0, 40) };
    } catch (e) {
      return { name: p.name, label: p.label, model: p.model, ok: false, ms: Date.now() - t0, error: lastError.get(p.name) ?? (e as Error).message.replace(p.key, "***").slice(0, 120) };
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
