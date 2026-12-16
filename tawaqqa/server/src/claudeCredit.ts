/**
 * «💳 رصيد Claude خلص»: what to do when the paid Claude account has no credit left, or hit the spend limit set
 * in the Anthropic Console.
 *
 * Anthropic answers those with a 400 (or 402/403) whose text says «credit balance is too low» or «reached your
 * specified API usage limits». Before this, the analysis read that 400 as «the files could not be processed»
 * («unreadable»): the student was told their files were bad, and the analysis was never queued for a retry.
 * Now an out-of-credit answer:
 *  - is a «rate_limited» error, so the student sees «busy, it continues on its own» and the analysis joins the
 *    existing retry line («🚦 الدور») instead of failing for good;
 *  - rests Claude for CLAUDE_CREDIT_REST_MIN minutes (default 30) on this instance, so every following student
 *    doesn't wait on a call that can't succeed;
 *  - shows on /api/health (services.claude_credit), next to the other providers' rests.
 */

const CREDIT_TEXT = /credit balance|billing|payment required|usage limits?|spend(ing)? limit/i;

/** True when an Anthropic error means «no credit / spend limit reached» (not a normal busy 429 or a bad file). */
export function isClaudeOutOfCredit(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const status = (err as { status?: unknown }).status;
  if (typeof status !== "number") return false;
  if (status === 402) return true;
  if (status !== 400 && status !== 403) return false;
  const e = err as { message?: unknown; error?: unknown };
  const text = `${typeof e.message === "string" ? e.message : ""} ${safeJson(e.error)}`;
  return CREDIT_TEXT.test(text);
}

function safeJson(v: unknown): string {
  try { return v === undefined ? "" : JSON.stringify(v); } catch { return ""; }
}

let restingUntil = 0;
const restMs = () => {
  const min = Number(process.env.CLAUDE_CREDIT_REST_MIN);
  return (Number.isFinite(min) && min > 0 ? min : 30) * 60_000;
};

/** Claude said «no credit»: skip it for a while. Logged once per rest so the owner sees it in the Vercel logs. */
export function restClaude(now = Date.now()) {
  const wasResting = now < restingUntil;
  restingUntil = now + restMs();
  if (!wasResting) console.error("Claude: no credit left or the spend limit was reached. Claude rests until", new Date(restingUntil).toISOString(), "— add credit or raise the limit in the Anthropic Console.");
}

export const claudeResting = (now = Date.now()) => now < restingUntil;

/** For /api/health: whether Claude is resting for credit, and for how long (never any key or amount). */
export function claudeCreditStatus(now = Date.now()) {
  const left = Math.max(0, restingUntil - now);
  return { out: left > 0, restSeconds: Math.ceil(left / 1000) };
}

/** Tests only. */
export function resetClaudeCredit() {
  restingUntil = 0;
}
