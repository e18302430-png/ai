/** «⚡ سعة الذكاء الاصطناعي»: one hook every AI answer (or failure) reports to; index.ts stores it (ai_usage). */
let sink: ((provider: string, ok: boolean) => void) | null = null;
export const setAiCountSink = (fn: (provider: string, ok: boolean) => void) => void (sink = fn);
export function countAi(provider: string, ok: boolean) {
  try { sink?.(provider, ok); } catch { /* counting never breaks an answer */ }
}
