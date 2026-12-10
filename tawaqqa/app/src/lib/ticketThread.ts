import type { Ticket } from "./cloudData";

/** One bubble in a support conversation. */
export interface Bubble { by: "student" | "admin" | "bot"; text: string; at: string }
type Ctx = { thread?: { by: "student" | "admin"; text: string; at: string }[]; bot?: { reply?: string; at?: string }; seen_at?: string };

/**
 * The ticket as a conversation: the first message, the instant AI answer, then everything written after.
 * Old tickets (before the conversation existed) have only admin_reply: it shows as the team's answer.
 */
export function ticketThread(t: Ticket): Bubble[] {
  const ctx = (t.context ?? {}) as Ctx;
  const out: Bubble[] = [{ by: "student", text: t.message, at: t.created_at }];
  if (ctx.bot?.reply) out.push({ by: "bot", text: ctx.bot.reply, at: ctx.bot.at ?? t.created_at });
  const thread = Array.isArray(ctx.thread) ? ctx.thread.filter((m) => m && typeof m.text === "string") : [];
  out.push(...thread);
  if (t.admin_reply && !thread.some((m) => m.by === "admin")) out.push({ by: "admin", text: t.admin_reply, at: t.updated_at ?? t.created_at });
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

/** Where the request is now: 0 sent · 1 the team saw it · 2 answered · 3 closed. */
export function ticketStep(t: Ticket): 0 | 1 | 2 | 3 {
  if (t.status === "closed") return 3;
  const thread = ticketThread(t);
  const last = [...thread].reverse().find((m) => m.by !== "bot");
  if (last?.by === "admin") return 2;
  const ctx = (t.context ?? {}) as Ctx;
  return ctx.seen_at || thread.some((m) => m.by === "admin") ? 1 : 0;
}
