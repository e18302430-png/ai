/**
 * analysis_jobs outcomes that are NOT a failure of ours: the student cancelled, or had no analyses left
 * (the job is closed right away so a retry with the same request id isn't stuck on «running»).
 * Follow-ups, aftercare and the support agent must not treat them as «your analysis didn't finish».
 */
export const notAFailure = (error: string | null | undefined) => error === "cancelled" || /^quota_exceeded\b/.test(error ?? "");
