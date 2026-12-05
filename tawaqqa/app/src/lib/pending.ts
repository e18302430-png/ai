/** The analysis running right now, kept on the device so leaving the page (or reloading) never loses it. */
export interface PendingJob { id: string; subject: string; startedAt: number }
const KEY = "tawaqqa.pending.v1";
/** The server gives up at ~5 min; after this the job is treated as lost. */
export const PENDING_MAX_MS = 7 * 60_000;

export function loadPending(now = Date.now()): PendingJob | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as PendingJob | null;
    return v && typeof v.id === "string" && now - v.startedAt < PENDING_MAX_MS ? v : null;
  } catch {
    return null;
  }
}
export function savePending(job: PendingJob | null) {
  try {
    if (job) localStorage.setItem(KEY, JSON.stringify(job));
    else localStorage.removeItem(KEY);
  } catch { /* private mode */ }
}
