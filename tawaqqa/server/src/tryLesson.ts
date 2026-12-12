/**
 * «✨ جرّب من غير تسجيل»: one real lesson explanation for a visitor who hasn't signed up yet.
 * The student sees value first and signs up to keep it. Guarded so it can't become a free AI tap:
 *  - per visitor id: TRY_PER_VISITOR a day (default 2);
 *  - per IP: a generous cap (carrier NAT puts many students behind one IP) — TRY_PER_IP (default 30);
 *  - a global daily budget for the whole site: TRY_PER_DAY (default 400); 0 turns the feature off;
 *  - identical (stage, subject, lesson) answers are cached for a day and cost nothing.
 * In-memory per server instance: a soft budget, which is enough for a trial door.
 */
const DAY = 86_400_000;
const num = (v: string | undefined, d: number) => (v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d);

let day = 0;
const visitors = new Map<string, number>();
const ips = new Map<string, number>();
let total = 0;
const cache = new Map<string, { text: string; at: number }>();

function rollover(now: number) {
  const d = Math.floor(now / DAY);
  if (d !== day) { day = d; visitors.clear(); ips.clear(); total = 0; }
}

export const tryKey = (system: string, subject: string, lesson: string) =>
  [system, subject, lesson].map((s) => s.trim().toLowerCase().replace(/\s+/g, " ").replace(/[ًٌٍَُِّْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")).join("|");

export function cached(key: string, now = Date.now()): string | null {
  const c = cache.get(key);
  if (!c) return null;
  if (now - c.at > DAY) { cache.delete(key); return null; }
  return c.text;
}

export function remember(key: string, text: string, now = Date.now()) {
  if (cache.size > 2000) cache.delete(cache.keys().next().value!);
  cache.set(key, { text, at: now });
}

export const budget = (env = process.env) => num(env.TRY_PER_DAY, 400);
export const perVisitor = (env = process.env) => num(env.TRY_PER_VISITOR, 2);

/** Takes one slot, or says why not: "off" (feature closed / budget spent) or "limit" (this visitor/IP). */
export function take(visitor: string, ip: string, now = Date.now(), env = process.env): "ok" | "off" | "limit" {
  rollover(now);
  const cap = budget(env);
  if (cap <= 0 || total >= cap) return "off";
  if ((visitors.get(visitor) ?? 0) >= perVisitor(env)) return "limit";
  if ((ips.get(ip) ?? 0) >= num(env.TRY_PER_IP, 30)) return "limit";
  visitors.set(visitor, (visitors.get(visitor) ?? 0) + 1);
  ips.set(ip, (ips.get(ip) ?? 0) + 1);
  total++;
  return "ok";
}

/** The AI failed: the visitor keeps their try. */
export function giveBack(visitor: string, ip: string) {
  visitors.set(visitor, Math.max(0, (visitors.get(visitor) ?? 1) - 1));
  ips.set(ip, Math.max(0, (ips.get(ip) ?? 1) - 1));
  total = Math.max(0, total - 1);
}

export function _reset() { day = 0; visitors.clear(); ips.clear(); total = 0; cache.clear(); }
