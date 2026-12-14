/**
 * «📈 صحة التحليلات» (admin): real numbers only, computed from what the server already records —
 * analysis_jobs (every paid analysis: status, error, created/updated), analysis_queue (retries) and the
 * «⏳ مراحل التحليل» rows (time to the first useful part). Nothing here is estimated or invented; a number
 * that cannot be computed is null and the panel says «مفيش بيانات كفاية».
 */
export interface JobRow { status: string; error: string | null; created_at: string; updated_at: string }
export interface QueueRow { status: string; attempts: number; last_error: string | null }
export interface StageRow { startedAt: number; firstAt?: number; stage: string }

export interface JobMetrics {
  days: number;
  total: number;
  done: number;
  failed: number;
  refunded: number;
  running: number;
  /** Running for longer than a function can live: the sweep refunds them. */
  stuck: number;
  /** done / (done + failed + refunded); null without finished jobs. */
  successRate: number | null;
  /** Seconds from start to saved result, finished jobs only. */
  duration: { p50: number; p95: number; p99: number; n: number } | null;
  /** Seconds from start to the first useful content (first part / material read). */
  firstResult: { p50: number; p95: number; n: number } | null;
  reasons: { reason: string; n: number }[];
  queue: { waiting: number; running: number; done: number; failed: number; retries: number; maxAttempts: number };
}

export function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[i];
}

/** A failure text → a short family the admin can act on («rate_limited», «timeout», «unreadable» …). */
export function reasonOf(error: string | null): string {
  const e = (error ?? "").toLowerCase();
  if (!e) return "unknown";
  if (e.includes("timeout")) return "timeout";
  for (const k of ["rate_limited", "upstream", "unreadable", "refused", "bad_output", "quota_exceeded", "cancelled", "missing_file", "too_large", "unsupported_type", "upload_fetch", "killed", "internal", "busy"]) if (e.includes(k)) return k;
  return e.split(/[:\s]/)[0].slice(0, 30) || "unknown";
}

const MARKERS = new Set(["uncharged", "saving", "refunding"]);

export function jobMetrics(jobs: JobRow[], queue: QueueRow[], stages: StageRow[], days: number, now = Date.now(), stuckMs = 8 * 60_000): JobMetrics {
  const by = (s: string) => jobs.filter((j) => j.status === s).length;
  const done = by("done"), failed = by("failed"), refunded = by("refunded"), running = by("running");
  const stuck = jobs.filter((j) => j.status === "running" && now - Date.parse(j.created_at) > stuckMs).length;
  const finished = done + failed + refunded;
  const secs = jobs.filter((j) => j.status === "done").map((j) => (Date.parse(j.updated_at) - Date.parse(j.created_at)) / 1000).filter((s) => Number.isFinite(s) && s >= 0).sort((a, b) => a - b);
  const first = stages.filter((s) => s.firstAt && s.firstAt >= s.startedAt).map((s) => (s.firstAt! - s.startedAt) / 1000).sort((a, b) => a - b);
  const counts = new Map<string, number>();
  for (const j of jobs) {
    if (j.status !== "failed" && j.status !== "refunded") continue;
    const err = j.error && !MARKERS.has(j.error.toLowerCase()) ? j.error : j.status === "refunded" ? "killed" : j.error;
    const r = reasonOf(err);
    counts.set(r, (counts.get(r) ?? 0) + 1);
  }
  const q = (s: string) => queue.filter((r) => r.status === s).length;
  const round = (x: number) => Math.round(x);
  return {
    days,
    total: jobs.length,
    done, failed, refunded, running, stuck,
    successRate: finished ? done / finished : null,
    duration: secs.length ? { p50: round(percentile(secs, 50)), p95: round(percentile(secs, 95)), p99: round(percentile(secs, 99)), n: secs.length } : null,
    firstResult: first.length ? { p50: round(percentile(first, 50)), p95: round(percentile(first, 95)), n: first.length } : null,
    reasons: [...counts].map(([reason, n]) => ({ reason, n })).sort((a, b) => b.n - a.n).slice(0, 8),
    queue: {
      waiting: q("pending"), running: q("running"), done: q("done"), failed: q("failed"),
      retries: queue.reduce((n, r) => n + Math.max(0, r.attempts - 1), 0),
      maxAttempts: queue.reduce((n, r) => Math.max(n, r.attempts), 0),
    },
  };
}
