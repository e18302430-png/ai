import { AnalysisError } from "./engine.js";

/**
 * Time budgets for paid AI work on Vercel (the function is killed at 300 s, and a killed function never
 * runs its refund). Every charged call races its work against what is left of the request's budget, so the
 * refund and a clear «timeout» always happen before the platform pulls the plug.
 */
export const REQUEST_BUDGET_MS = () => Number(process.env.ANALYSIS_BUDGET_MS || 280_000);

/** Rejects with AnalysisError("upstream", "timeout") when `p` takes longer than `ms`. */
export const withBudget = <T,>(p: Promise<T>, ms = 270_000) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([p, new Promise<never>((_, rej) => { timer = setTimeout(() => rej(new AnalysisError("upstream", "timeout")), ms); })]).finally(() => clearTimeout(timer));
};

/** What is left of the request's budget (never less than `floor`, so a slow sign-in still gets a fair try). */
export function budgetLeft(startedAt: number | undefined, now = Date.now(), total = REQUEST_BUDGET_MS(), floor = 20_000): number {
  const used = typeof startedAt === "number" && Number.isFinite(startedAt) ? Math.max(0, now - startedAt) : 0;
  return Math.max(Math.min(floor, total), total - used);
}

/**
 * Wraps an async callback handed to a non-promise API (body parsers, multer): Express 5 only catches
 * rejections of the route handler itself, so an error thrown inside these callbacks used to become an
 * unhandled rejection and the request hung until Vercel killed it.
 */
export function safely<A extends unknown[]>(next: (err?: unknown) => void, fn: (...args: A) => Promise<unknown> | unknown) {
  return (...args: A) => {
    try {
      const out = fn(...args);
      if (out && typeof (out as Promise<unknown>).then === "function") (out as Promise<unknown>).then(undefined, (e) => next(e));
    } catch (e) {
      next(e);
    }
  };
}

/** Error codes safe to show a student for a failed upload download; anything else is an internal detail. */
const UPLOAD_CODES = new Set(["too_large", "unsupported_type", "missing_file", "forbidden_path", "no_material", "unreadable"]);
export const uploadErrorCode = (e: unknown) => {
  const m = (e as Error | undefined)?.message ?? "";
  return UPLOAD_CODES.has(m) ? m : "upload_failed";
};
