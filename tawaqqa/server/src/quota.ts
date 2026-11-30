import fs from "node:fs";
import path from "node:path";

/**
 * Free-tier quota per device per calendar month, persisted to a small JSON file.
 * Paid users (verified Google Play purchase) bypass it — see billing.ts.
 * Single-instance only: for multiple instances swap this for Redis/Postgres.
 */
const FILE = process.env.QUOTA_FILE || path.resolve("data/quota.json");
const parsed = Number(process.env.FREE_ANALYSES_PER_MONTH);
export const FREE_PER_MONTH = Number.isFinite(parsed) && parsed >= 0 ? parsed : 2;

type Store = Record<string, { month: string; used: number; paidUntil?: string }>;
let store: Store = {};
if (fs.existsSync(FILE)) {
  // Fail loudly on a corrupt file instead of silently wiping everyone's quota & subscriptions.
  store = JSON.parse(fs.readFileSync(FILE, "utf8"));
}

const month = () => new Date().toISOString().slice(0, 7);

function save() {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(store));
  fs.renameSync(tmp, FILE); // atomic replace
}

export function status(deviceId: string) {
  const rec = store[deviceId];
  const paid = !!rec?.paidUntil && rec.paidUntil > new Date().toISOString();
  const used = rec && rec.month === month() ? rec.used : 0;
  return { paid, used, limit: FREE_PER_MONTH, remaining: paid ? null : Math.max(0, FREE_PER_MONTH - used) };
}

export function canAnalyze(deviceId: string) {
  const s = status(deviceId);
  return s.paid || s.used < FREE_PER_MONTH;
}

export function consume(deviceId: string) {
  const m = month();
  const rec = store[deviceId];
  if (!rec || rec.month !== m) store[deviceId] = { month: m, used: 1, paidUntil: rec?.paidUntil };
  else rec.used++;
  save();
}

export function refund(deviceId: string) {
  const rec = store[deviceId];
  if (rec && rec.month === month() && rec.used > 0) {
    rec.used--;
    save();
  }
}

export function grantPaid(deviceId: string, untilIso: string) {
  const rec = store[deviceId] ?? { month: month(), used: 0 };
  rec.paidUntil = untilIso;
  store[deviceId] = rec;
  save();
}
