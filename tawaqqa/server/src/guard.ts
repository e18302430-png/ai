/**
 * Abuse & cost protection. The device id is client-chosen, so it is only a
 * convenience for honest users' quota — the real limits are per IP, a global
 * daily cap (hard ceiling on AI spend), and a concurrency cap (memory).
 * At launch, add Google Play Integrity verification before granting free analyses.
 */

const num = (v: string | undefined, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : d;
};

export const LIMITS = {
  perIpPerDay: num(process.env.IP_ANALYSES_PER_DAY, 6),
  globalPerDay: num(process.env.GLOBAL_ANALYSES_PER_DAY, 500),
  concurrent: num(process.env.MAX_CONCURRENT_ANALYSES, 4),
  reportsPerIpPerHour: 20,
};

const day = () => new Date().toISOString().slice(0, 10);
const hour = () => new Date().toISOString().slice(0, 13);

let ipDay = day();
const ipCounts = new Map<string, number>();
let globalDay = day();
let globalCount = 0;
let reportHour = hour();
const reportCounts = new Map<string, number>();
let running = 0;

function rollover() {
  if (ipDay !== day()) {
    ipDay = day();
    ipCounts.clear();
  }
  if (globalDay !== day()) {
    globalDay = day();
    globalCount = 0;
  }
  if (reportHour !== hour()) {
    reportHour = hour();
    reportCounts.clear();
  }
}

export type Denial = "ip_limit" | "global_limit" | "busy";

/** Reserve a slot; returns a release function, or the reason it was denied. */
export function acquire(ip: string, paid: boolean): { release: (refund: boolean) => void } | { denied: Denial } {
  rollover();
  if (running >= LIMITS.concurrent) return { denied: "busy" };
  if (globalCount >= LIMITS.globalPerDay) return { denied: "global_limit" };
  const used = ipCounts.get(ip) ?? 0;
  if (!paid && used >= LIMITS.perIpPerDay) return { denied: "ip_limit" };

  running++;
  globalCount++;
  ipCounts.set(ip, used + 1);
  let done = false;
  return {
    release(refund) {
      if (done) return;
      done = true;
      running--;
      if (refund) {
        globalCount = Math.max(0, globalCount - 1);
        ipCounts.set(ip, Math.max(0, (ipCounts.get(ip) ?? 1) - 1));
      }
    },
  };
}

export function allowReport(ip: string) {
  return allow(`report:${ip}`, LIMITS.reportsPerIpPerHour);
}

/** Generic hourly limiter (reports, challenge attempts, scans…). */
export function allow(key: string, perHour: number) {
  rollover();
  const n = reportCounts.get(key) ?? 0;
  if (n >= perHour) return false;
  reportCounts.set(key, n + 1);
  return true;
}

/** Test helper. */
export function _reset() {
  ipCounts.clear();
  reportCounts.clear();
  globalCount = 0;
  running = 0;
}
