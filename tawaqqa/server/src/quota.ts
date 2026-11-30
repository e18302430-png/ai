import fs from "node:fs";
import path from "node:path";
import { FREE, PAID, cairoDay, paidPeriod, type Kind } from "./limits.js";

/**
 * Local-mode quota (no Supabase): per device, same rules as cloud — a lifetime free
 * trial per feature, per-term fair use for paid devices (tutor per day). Single instance only.
 */
const FILE = process.env.QUOTA_FILE || path.resolve("data/quota.json");

type Rec = { paidUntil?: string; counters: Record<string, number> }; // key: `${kind}:${period}`
type Store = Record<string, Rec>;
let store: Store = {};
if (fs.existsSync(FILE)) {
  // Fail loudly on a corrupt file instead of silently wiping everyone's quota & subscriptions.
  const raw = JSON.parse(fs.readFileSync(FILE, "utf8")) as Record<string, Partial<Rec>>;
  for (const [k, v] of Object.entries(raw)) store[k] = { paidUntil: v.paidUntil, counters: v.counters ?? {} };
}

function save() {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(store));
  fs.renameSync(tmp, FILE); // atomic replace
}

const rec = (id: string) => (store[id] ??= { counters: {} });
const isPaid = (id: string) => !!store[id]?.paidUntil && store[id]!.paidUntil! > new Date().toISOString();
const key = (id: string, kind: Kind) => `${kind}:${kind === "tutor_daily" ? cairoDay() : isPaid(id) ? paidPeriod(kind) : "trial"}`;
const limit = (id: string, kind: Kind) => (isPaid(id) ? PAID : FREE)[kind];

export function status(id: string) {
  const of = (k: Kind) => {
    const used = store[id]?.counters[key(id, k)] ?? 0;
    return { used, limit: limit(id, k), remaining: Math.max(0, limit(id, k) - used) };
  };
  const analysis = of("analysis");
  const tutor = of("tutor");
  if (!isPaid(id)) tutor.remaining += of("tutor_daily").remaining;
  return { paid: isPaid(id), paid_until: store[id]?.paidUntil ?? null, used: analysis.used, limit: analysis.limit, remaining: analysis.remaining, analysis, tutor, scan: of("scan") };
}

export function canUse(id: string, kind: Kind = "analysis") {
  return (store[id]?.counters[key(id, kind)] ?? 0) < limit(id, kind);
}
/** Back-compat alias. */
export const canAnalyze = (id: string) => canUse(id, "analysis");

export function consume(id: string, kind: Kind = "analysis") {
  if (!canUse(id, kind)) return false;
  const r = rec(id);
  const k = key(id, kind);
  r.counters[k] = (r.counters[k] ?? 0) + 1;
  save();
  return true;
}

export function refund(id: string, kind: Kind = "analysis") {
  const r = store[id];
  const k = key(id, kind);
  if (r && (r.counters[k] ?? 0) > 0) {
    r.counters[k]--;
    save();
  }
}

export function grantPaid(id: string, untilIso: string) {
  rec(id).paidUntil = untilIso;
  save();
}
