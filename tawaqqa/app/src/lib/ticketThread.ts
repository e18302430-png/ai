import type { Ticket } from "./cloudData";

/** One bubble in a support conversation. */
export interface Bubble { by: "student" | "admin" | "bot"; text: string; at: string }
type Ctx = {
  thread?: { by: "student" | "admin"; text: string; at: string }[];
  bot?: { reply?: string; at?: string };
  seen_at?: string;
  student_read_at?: string;
  resolve_asked_at?: string;
  resolved?: { at: string; rating: number | null };
  from_team?: boolean;
  clock_from?: string;
  expired?: { at: string; reason: "no_solution" | "not_confirmed" | "no_reply" | "quiet" };
  quote_ask?: { text: string; at: string };
  quote_answer?: { ok: boolean; at: string };
  appeal_of?: string;
  appealed?: string;
};

/** ⏳ Every request has 48 hours to be solved (from when it opened or reopened); then it closes by itself. */
export const SLA_MS = 48 * 3_600_000;
export const slaDeadline = (t: Ticket) => Math.max(new Date(t.created_at).getTime(), ctxOf(t).clock_from ? new Date(ctxOf(t).clock_from!).getTime() : 0) + SLA_MS;
/** Milliseconds left (≤ 0 = over), or null when the request is closed. */
export const slaLeft = (t: Ticket, now = Date.now()) => (t.status === "closed" ? null : slaDeadline(t) - now);
/** Closed by the clock (not solved): why. */
export const expiredOf = (t: Ticket) => ctxOf(t).expired ?? null;
/** This request IS a formal appeal. */
export const isAppeal = (t: Ticket) => !!ctxOf(t).appeal_of;
/** The student may file one formal appeal against a request that expired unsolved. */
export function canAppeal(t: Ticket): boolean {
  const c = ctxOf(t);
  return t.status === "closed" && !!c.expired && (c.expired.reason === "no_solution" || c.expired.reason === "not_confirmed") && !c.appeal_of && !c.appealed;
}
/** «⭐ ننشر كلامك؟»: the pending ask (null once answered or never asked). */
export const quoteAsk = (t: Ticket) => (ctxOf(t).quote_ask && !ctxOf(t).quote_answer ? ctxOf(t).quote_ask! : null);
export const quoteAnswer = (t: Ticket) => ctxOf(t).quote_answer ?? null;
export function quietEnd(t: Ticket): boolean {
  const r = ctxOf(t).expired?.reason;
  return r === "no_reply" || r === "quiet";
}
export const appealedAs = (t: Ticket) => ctxOf(t).appealed ?? null;
/** «فاضل 31 ساعة» / «فاضل 40 دقيقة». */
export function leftText(ms: number, lang: string): string {
  const ar = lang === "ar";
  if (ms <= 0) return ar ? "المدة خلصت" : "time's up";
  const m = Math.ceil(ms / 60_000);
  if (m < 60) return ar ? `فاضل ${m.toLocaleString("ar-EG")} دقيقة` : `${m} min left`;
  const h = Math.floor(m / 60);
  return ar ? `فاضل ${h.toLocaleString("ar-EG")} ${h === 1 ? "ساعة" : h === 2 ? "ساعتين" : h <= 10 ? "ساعات" : "ساعة"}` : `${h} h left`;
}
/** The team wrote first («✉️ ابعتله رسالة»): there is no student message to show before it. */
export const fromTeam = (t: Ticket) => !!ctxOf(t).from_team;
const ctxOf = (t: Ticket) => (t.context ?? {}) as Ctx;

/**
 * The ticket as a conversation: the first message, the instant AI answer, then everything written after.
 * Old tickets (before the conversation existed) have only admin_reply: it shows as the team's answer.
 */
export function ticketThread(t: Ticket): Bubble[] {
  const ctx = ctxOf(t);
  const out: Bubble[] = ctx.from_team ? [] : [{ by: "student", text: t.message, at: t.created_at }];
  if (ctx.bot?.reply) out.push({ by: "bot", text: ctx.bot.reply, at: ctx.bot.at ?? t.created_at });
  const thread = Array.isArray(ctx.thread) ? ctx.thread.filter((m) => m && typeof m.text === "string") : [];
  out.push(...thread);
  if (t.admin_reply && !thread.some((m) => m.by === "admin")) out.push({ by: "admin", text: t.admin_reply, at: t.updated_at ?? t.created_at });
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

/**
 * Where the request stands, step by step:
 * 0 sent · 1 the team saw it · 2 the team answered (working on it) · 3 waiting for YOUR «اتحلت» · 4 solved.
 * Only the student moves it to 4.
 */
export type TicketStep = 0 | 1 | 2 | 3 | 4;
export function ticketStep(t: Ticket): TicketStep {
  const ctx = ctxOf(t);
  if (t.status === "closed") return 4;
  if (ctx.resolve_asked_at) return 3;
  const thread = ticketThread(t);
  const last = [...thread].reverse().find((m) => m.by !== "bot");
  if (last?.by === "admin") return 2;
  return ctx.seen_at || thread.some((m) => m.by === "admin") ? 1 : 0;
}

/** When each step happened (null = not yet). */
export function stepTimes(t: Ticket): (string | null)[] {
  const ctx = ctxOf(t);
  const firstAdmin = ticketThread(t).find((m) => m.by === "admin")?.at ?? null;
  return [t.created_at, ctx.seen_at ?? firstAdmin, firstAdmin, ctx.resolve_asked_at ?? null, ctx.resolved?.at ?? (t.status === "closed" ? t.updated_at ?? null : null)];
}

/** The student wrote again after the team answered: the team owes a reply. */
export function waitingOnTeam(t: Ticket): boolean {
  const s = ticketStep(t);
  return s <= 1 && ticketThread(t).some((m) => m.by === "admin");
}

/** A team message the student hasn't opened yet. */
export function unreadForStudent(t: Ticket): boolean {
  const ctx = ctxOf(t);
  const lastAdmin = [...ticketThread(t)].reverse().find((m) => m.by === "admin");
  if (!lastAdmin) return false;
  return !ctx.student_read_at || ctx.student_read_at < lastAdmin.at;
}

/** The student opened the team's last message (read receipt for the admin). */
export function studentSawReply(t: Ticket): boolean {
  const lastAdmin = [...ticketThread(t)].reverse().find((m) => m.by === "admin");
  return !!lastAdmin && !unreadForStudent(t);
}

/** Minutes from the message to the team's first answer (a real number, shown only once it exists). */
export function firstReplyMinutes(t: Ticket): number | null {
  const first = ticketThread(t).find((m) => m.by === "admin");
  if (!first) return null;
  return Math.max(1, Math.round((new Date(first.at).getTime() - new Date(t.created_at).getTime()) / 60_000));
}

/** The one request that matters most for the home card: unread reply → confirm → still open. */
export function headlineTicket(list: Ticket[]): Ticket | null {
  const live = list.filter((t) => t.status !== "closed");
  return live.find(unreadForStudent) ?? live.find((t) => ticketStep(t) === 3) ?? live[0] ?? null;
}
