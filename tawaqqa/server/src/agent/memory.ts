/**
 * «🧠 ذاكرة توقّع» on Supabase: the engine's memory (files already read, exam questions already solved)
 * kept in «ai_cache» (0033) as JSON, 60 days. Any failure (table missing, network) just means
 * "not remembered" — the AI does the work as before.
 */
import * as cloud from "../cloud.js";
import { countAi } from "../aiCount.js";
import type { Memory } from "../engine.js";

const MAX_AGE_MS = 60 * 86_400_000;

export const supabaseMemory: Memory = {
  async getMany(keys) {
    const out = new Map<string, unknown>();
    if (!cloud.cloudMode || !keys.length) return out;
    for (let i = 0; i < keys.length; i += 100) {
      const { data } = await cloud.admin!.from("ai_cache").select("key,answer,hits,created_at").in("key", keys.slice(i, i + 100));
      for (const row of (data ?? []) as { key: string; answer: string; hits: number; created_at: string }[]) {
        if (Date.now() - new Date(row.created_at).getTime() > MAX_AGE_MS) continue;
        try {
          out.set(row.key, JSON.parse(row.answer));
          countAi("cache", true);
          void cloud.admin!.from("ai_cache").update({ hits: row.hits + 1 }).eq("key", row.key).then(() => {}, () => {});
        } catch { /* a broken row is simply not remembered */ }
      }
    }
    return out;
  },
  async put(key, value) {
    if (!cloud.cloudMode) return;
    await cloud.admin!.from("ai_cache").upsert({ key, answer: JSON.stringify(value), hits: 0, created_at: new Date().toISOString() });
  },
};

/**
 * «⏳ مراحل التحليل»: the same ai_cache table, but a plain read/write — a progress poll is not a memory hit,
 * so it never bumps «hits» nor the cache counter of «⚡ سعة الذكاء الاصطناعي».
 */
export const plainStore: Memory = {
  async getMany(keys) {
    const out = new Map<string, unknown>();
    if (!cloud.cloudMode || !keys.length) return out;
    const { data } = await cloud.admin!.from("ai_cache").select("key,answer").in("key", keys.slice(0, 100));
    for (const row of (data ?? []) as { key: string; answer: string }[]) {
      try { out.set(row.key, JSON.parse(row.answer)); } catch { /* skip */ }
    }
    return out;
  },
  async put(key, value) {
    if (!cloud.cloudMode) return;
    await cloud.admin!.from("ai_cache").upsert({ key, answer: JSON.stringify(value), hits: 0, created_at: new Date().toISOString() });
  },
};
