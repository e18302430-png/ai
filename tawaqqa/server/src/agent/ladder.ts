/**
 * Ch.4–6 «🪜 سلّم الإجابة»: the one order every student question climbs, cheapest first. Each route uses the
 * steps that apply to it (the open «اسأل أي حاجة» box has no course, so no material/memory steps), and every
 * answer says which step served it (`via`), so the admin can see how much is answered without a model.
 *
 *  1 rules     — care / safety replies, commands, quota & blackout walls (no AI)
 *  2 saved     — the course's saved lesson, «اشرحلي <درس>» (no AI)
 *  3 cache     — the same opening question already answered at this stage (ai_cache, no AI)
 *  4 memory    — the student's own file passages / brain-first answer (no AI)
 *  5 coalesce  — a double tap joins the call already running (one call, one charge)
 *  6 model     — free chain + Gemini (hedged), Claude only if configured
 *  7 queued    — every model busy → kept and answered later («📬»), never lost
 *  8 error     — a clear JSON code (busy / quota), never a made-up answer
 */
export const LADDER = ["rules", "saved", "cache", "memory", "coalesce", "model", "queued", "error"] as const;
export type Via = (typeof LADDER)[number];
/** Steps that cost no model call. */
export const FREE_STEPS: ReadonlySet<Via> = new Set<Via>(["rules", "saved", "cache", "memory"]);
