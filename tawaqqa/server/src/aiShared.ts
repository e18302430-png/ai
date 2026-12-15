/**
 * What every serverless instance should know about the AI before its first call (app_meta, shared):
 *  - «ai_rest»: providers another instance found dead (bad key / quota / retired model) → skipped at once,
 *    instead of each cold instance re-discovering them while a student waits.
 *  - «ai_probe»: the latest per-tier latency probe → a slow chat model is swapped for the fastest one.
 *  - «gemini_spent»: Gemini models whose free DAILY quota is gone → a cold instance knows at once that the strong
 *    ones are used up, and sends students to the free chain first instead of to «flash-lite».
 */
import * as cloud from "./cloud.js";
import { chainConfigured, importRests, setRestListener, sweepChain } from "./ai-chain.js";
import { geminiConfigured, geminiDiscover, geminiPing, importSpent, pickChatModel, setChatPick, setSpentListener } from "./ai-gemini.js";

let restAt = 0;
let probeAt = 0;
const pending = new Map<string, { until: number; why: string }>();
let saveTimer: NodeJS.Timeout | null = null;

async function readMeta(key: string): Promise<unknown> {
  const { data } = await cloud.admin!.from("app_meta").select("value").eq("key", key).maybeSingle();
  try { return data ? JSON.parse((data as { value: string }).value) : null; } catch { return null; }
}
async function writeMeta(key: string, value: unknown) {
  await cloud.admin!.from("app_meta").upsert({ key, value: JSON.stringify(value), updated_at: new Date().toISOString() });
}

async function flushRests() {
  saveTimer = null;
  if (!pending.size) return;
  const now = Date.now();
  const merged = { ...((await readMeta("ai_rest").catch(() => null)) as Record<string, { until: number; why: string }> | null ?? {}) };
  for (const [k, v] of pending) if (!merged[k] || merged[k].until < v.until) merged[k] = v;
  pending.clear();
  for (const k of Object.keys(merged)) if (merged[k].until <= now) delete merged[k];
  await writeMeta("ai_rest", merged).catch(() => {});
}

const spentPending = new Map<string, number>();
let spentTimer: NodeJS.Timeout | null = null;
async function flushSpent() {
  spentTimer = null;
  if (!spentPending.size) return;
  const now = Date.now();
  const merged = { ...((await readMeta("gemini_spent").catch(() => null)) as Record<string, number> | null ?? {}) };
  for (const [m, until] of spentPending) if (!(merged[m] >= until)) merged[m] = until;
  spentPending.clear();
  for (const m of Object.keys(merged)) if (typeof merged[m] !== "number" || merged[m] <= now) delete merged[m];
  await writeMeta("gemini_spent", merged).catch(() => {});
}

export function installAiShared() {
  setSpentListener((model, until) => {
    if (!cloud.cloudMode) return;
    spentPending.set(model, until);
    spentTimer ??= setTimeout(() => void flushSpent(), 1500);
  });
  setRestListener((name, until, why) => {
    if (!cloud.cloudMode) return;
    pending.set(name, { until, why });
    saveTimer ??= setTimeout(() => void flushRests(), 1500);
  });
}

/** Cheap and throttled: call on any request; refreshes rests every minute and the chat pick every 10 minutes. */
export async function refreshAiShared(now = Date.now()) {
  if (!cloud.cloudMode) return;
  if (now - restAt > 60_000) {
    restAt = now;
    const rows = await readMeta("ai_rest").catch(() => null);
    if (rows && typeof rows === "object") importRests(rows as Record<string, { until: number; why: string }>, now);
    const spent = await readMeta("gemini_spent").catch(() => null);
    if (spent && typeof spent === "object") importSpent(spent as Record<string, number>, now);
  }
  if (now - probeAt > 10 * 60_000) {
    probeAt = now;
    const p = (await readMeta("ai_probe").catch(() => null)) as { probes?: Parameters<typeof pickChatModel>[0] } | null;
    setChatPick(p?.probes ? pickChatModel(p.probes) : null);
  }
}

/** Re-measure every tier (the daily cron + hourly from the ops sweep) and apply the pick right away. */
export async function probeAi() {
  if (!cloud.cloudMode || !geminiConfigured()) return null;
  // Each probe is 3 real Gemini calls: at most every 6 hours, or a 15-minute pinger eats the free daily quota.
  const last = (await readMeta("ai_probe").catch(() => null)) as { at?: string } | null;
  if (last?.at && Date.now() - Date.parse(last.at) < 6 * 3_600_000) return null;
  const [probes, fallback] = await Promise.all([Promise.all((["smart", "fast", "chat"] as const).map((t) => geminiPing(t))), geminiDiscover(true)]);
  await writeMeta("ai_probe", { at: new Date().toISOString(), probes, fallback }).catch(() => {});
  setChatPick(pickChatModel(probes));
  probeAt = Date.now();
  return probes;
}

/**
 * «🩺 فحص المزودين المجانيين»: at most every 3 hours (across all instances, via app_meta «chain_probe»), ping every
 * awake free provider so dead keys are benched for everyone before a student waits on them. AI_CHAIN_SWEEP=off → never.
 */
export async function probeChain(now = Date.now()) {
  if (!cloud.cloudMode || !chainConfigured() || process.env.AI_CHAIN_SWEEP === "off") return null;
  const last = (await readMeta("chain_probe").catch(() => null)) as { at?: string } | null;
  if (last?.at && now - Date.parse(last.at) < 3 * 3_600_000) return null; // every 3 h: free quotas are small
  // Claim the hour first so two instances don't both sweep.
  await writeMeta("chain_probe", { at: new Date(now).toISOString(), results: null }).catch(() => {});
  const results = await sweepChain();
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  await flushRests(); // now, not in 1.5 s: a serverless instance may be frozen right after this request
  await writeMeta("chain_probe", { at: new Date(now).toISOString(), results }).catch(() => {});
  return results;
}
