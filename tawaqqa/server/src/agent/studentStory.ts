import { PROBLEMS } from "./insights.js";

/**
 * «🩺 مشاكله واتحلت إزاي» — one student's problems as a story the admin can read in seconds:
 * what went wrong, when, whether it got solved, how, and how long it took.
 * Pure: built from rows the admin endpoint already loads (app_events, tickets, ops_actions).
 */

export type JourneyRow = { kind: string; path: string; code: string; message?: string | null; created_at: string };
export type TicketRow = { id?: string; category: string; message: string; status: string; created_at: string; updated_at?: string | null; context?: Record<string, unknown> | null };
export type OpsRow = { kind: string; code: string; action: string; ok: boolean; created_at: string };

export type StoryItem = {
  kind: "app" | "ticket";
  title: string;
  fix?: string;
  tone: "bad" | "warn" | "info";
  started: string;
  ended: string | null;
  state: "solved" | "open" | "expired" | "waiting_you" | "waiting_student";
  /** How it ended (or where it stands), in plain words. */
  how: string;
  took_ms: number | null;
  count: number;
  /** What «موظف توقّع» did about it, if anything. */
  bot?: string;
  sample?: string;
};
export type StudentStory = {
  /** The last thing the student did, and how long ago. */
  last: { label: string; at: string } | null;
  /** «ماشي كويس» / «واقف عند مشكلة» / «بقاله فترة مختفي» … */
  direction: { tone: "ok" | "warn" | "bad"; text: string };
  items: StoryItem[];
  totals: { open: number; solved: number; avg_ms: number | null };
};

/** Not problems: the free credit ending, exam pause, a session ending, the student's own choices. */
const SKIP = new Set(["quota_exceeded", "exam_blackout", "unauthorized", "need_profile", "rate_limited", "cancelled", "no_material", "choose_course", "suspended", "network"]);
/** Problems about analysing: only a finished analysis afterwards counts as solved. */
const ANALYSIS = new Set(["timeout", "upstream", "internal", "ai_error", "busy", "bad_output", "upload_fetch", "upload_failed", "unreadable", "missing_file", "aborted", "too_large", "unsupported_type", "refused", "unconfigured", "global_limit"]);
const DONE_SCREENS = new Set(["ready", "result"]);
/** Two of the same problem closer than this are one episode (the student retrying). */
const EPISODE_GAP = 2 * 3600_000;
/** An app problem that hasn't happened again for 3 days is over, even if the student didn't come back since. */
const FADE_MS = 3 * 86_400_000;
/** We answered and the student went quiet for a day: nothing is waiting on anyone (the 48 h clock closes it). */
const QUIET_REPLY_MS = 24 * 3600_000;

const SCREEN: Record<string, string> = {
  landing: "صفحة البداية", home: "الرئيسية", result: "صفحة المادة", processing: "شاشة التحليل", ready: "التحليل الجاهز", plan: "الخطة",
  progress: "التقدم", settings: "الإعدادات", support: "الدعم", tools: "الأدوات", learn: "ذاكر من غير رفع", lectures: "المحاضرات", bank: "مكتبة المادة",
  schedule: "الجدول", checkout: "صفحة الدفع", ask: "المدرّس", new: "تحليل جديد", reading: "الملخص", suggestions: "الاقتراحات", signin_open: "شاشة التسجيل",
};
export const screenName = (p: string) => SCREEN[p] ?? SCREEN[p?.split(/[/?#]/)[0]] ?? (p || "التطبيق");
const CATEGORY: Record<string, string> = { bug: "🐞 مشكلة في الموقع", payment: "💰 الدفع", analysis: "🔮 التحليل", content_report: "🚩 بلاغ", suggestion: "💡 اقتراح", other: "💬 رسالة" };

const t = (iso: string) => Date.parse(iso);
export function duration(ms: number): string {
  const m = Math.max(1, Math.round(ms / 60_000));
  if (m < 60) return `${m} دقيقة`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} ساعة`;
  return `${Math.round(h / 24)} يوم`;
}

function appItems(journey: JourneyRow[], ops: OpsRow[], now: number): StoryItem[] {
  const ev = [...journey].sort((a, b) => t(a.created_at) - t(b.created_at));
  const episodes: { code: string; first: number; last: number; count: number; sample: string; path: string }[] = [];
  for (const e of ev) {
    if (e.kind !== "problem" || !e.code || SKIP.has(e.code)) continue;
    const at = t(e.created_at);
    const open = [...episodes].reverse().find((x) => x.code === e.code);
    if (open && at - open.last < EPISODE_GAP) { open.last = at; open.count++; if (!open.sample && e.message) open.sample = e.message; continue; }
    episodes.push({ code: e.code, first: at, last: at, count: 1, sample: e.message ?? "", path: e.path });
  }
  return episodes.map((x) => {
    const info = PROBLEMS[x.code] ?? PROBLEMS.generic;
    const after = ev.filter((e) => e.kind !== "problem" && t(e.created_at) > x.last);
    const win = ANALYSIS.has(x.code) ? after.find((e) => DONE_SCREENS.has(e.path)) : after.find((e) => e.kind === "visit");
    const bot = ops.find((o) => t(o.created_at) >= x.first - 60_000 && t(o.created_at) <= x.last + 6 * 3600_000 && o.kind !== "ticket");
    const base = { kind: "app" as const, title: PROBLEMS[x.code] ? info.ar : `${info.ar} (${x.code})`, fix: info.fix, tone: info.tone, started: new Date(x.first).toISOString(), count: x.count, bot: bot?.action, sample: x.sample || undefined };
    if (win) {
      const end = t(win.created_at);
      return { ...base, ended: win.created_at, state: "solved" as const, took_ms: end - x.first, how: ANALYSIS.has(x.code) ? "✅ اتحلت: التحليل نجح بعدها" : `✅ اتحلت: رجع كمّل عادي (فتح ${screenName(win.path)})` };
    }
    if (now - x.last > FADE_MS) return { ...base, ended: new Date(x.last).toISOString(), state: "solved" as const, took_ms: x.last - x.first, how: `💤 ماتكررتش من ${duration(now - x.last)} — اعتبرناها خلصت` };
    return { ...base, ended: null, state: "open" as const, took_ms: now - x.first, how: after.length ? `⏳ لسه: ماوصلش للنتيجة من ساعتها (آخر حاجة فتحها ${screenName(after[after.length - 1].path)})` : "⏳ لسه: دي آخر حاجة حصلت له — غالبًا ده اللي وقّفه" };
  });
}

function ticketItem(k: TicketRow, now: number): StoryItem {
  const ctx = (k.context ?? {}) as { thread?: { by: string; at: string }[]; resolved?: { at: string }; expired?: { at: string; reason: string }; from_team?: boolean; appeal_of?: string };
  const thread = ctx.thread ?? [];
  const firstAdmin = thread.find((m) => m.by === "admin")?.at ?? null;
  const lastBy = thread.length ? thread[thread.length - 1].by : "student";
  const reply = firstAdmin ? ` · أول رد بعد ${duration(t(firstAdmin) - t(k.created_at))}` : "";
  const title = `${ctx.appeal_of ? "📜 تظلم رسمي" : ctx.from_team ? "📩 رسالة منك" : CATEGORY[k.category] ?? "💬 رسالة"}: «${k.message.slice(0, 70)}${k.message.length > 70 ? "…" : ""}»`;
  const base = { kind: "ticket" as const, title, tone: (k.category === "suggestion" || ctx.from_team ? "info" : "warn") as StoryItem["tone"], started: k.created_at, count: 1 };
  if (ctx.expired) {
    const quiet = ctx.expired.reason === "quiet" || ctx.expired.reason === "no_reply";
    return { ...base, ended: ctx.expired.at, state: quiet ? "solved" : "expired", took_ms: t(ctx.expired.at) - t(k.created_at), how: quiet ? `💬 المحادثة خلصت واتقفلت بهدوء${reply}` : `⏱️ اتقفلت بعد 48 ساعة من غير حل${reply} — من حقه يتظلم` };
  }
  if (ctx.resolved) return { ...base, ended: ctx.resolved.at, state: "solved", took_ms: t(ctx.resolved.at) - t(k.created_at), how: `✅ اتحلت والطالب أكّد${reply}` };
  if (k.status === "closed") { const end = k.updated_at ?? k.created_at; return { ...base, ended: end, state: "solved", took_ms: t(end) - t(k.created_at), how: `✅ اتقفلت${reply}` }; }
  // A message the team sent that the student never answered isn't an open problem: it was delivered.
  if (ctx.from_team && !thread.some((m) => m.by === "student")) return { ...base, ended: k.created_at, state: "solved", took_ms: 0, how: "📩 رسالتك وصلته — مافيش حاجة مستنية" };
  const you = lastBy !== "admin" && !(ctx.from_team && thread.length <= 1);
  const lastAt = thread.length ? t(thread[thread.length - 1].at) : t(k.created_at);
  if (!you && now - lastAt > QUIET_REPLY_MS) return { ...base, ended: new Date(lastAt).toISOString(), state: "solved", took_ms: lastAt - t(k.created_at), how: `💬 رديت عليه ومارجعش من ${duration(now - lastAt)} — اعتبرناها خلصت${reply}` };
  return { ...base, ended: null, state: you ? "waiting_you" : "waiting_student", took_ms: now - t(k.created_at), how: you ? `🔴 مستنية ردك${reply || " · لسه محدش رد"}` : `🟡 رديت عليه — مستني رده${reply}` };
}

export function studentStory(journey: JourneyRow[], tickets: TicketRow[], ops: OpsRow[], now = Date.now()): StudentStory {
  const items = [...appItems(journey, ops, now), ...tickets.map((k) => ticketItem(k, now))]
    // Open first (they need you), then newest.
    .sort((a, b) => Number(!!a.ended) - Number(!!b.ended) || t(b.started) - t(a.started));
  const solved = items.filter((i) => i.ended && i.took_ms !== null && i.state !== "expired");
  // «مفتوح» = something waits on US (his message, or a problem still happening) — not «we answered, he's reading».
  const open = items.filter((i) => !i.ended && i.state !== "waiting_student").length;
  const lastEv = [...journey].sort((a, b) => t(b.created_at) - t(a.created_at))[0];
  const last = lastEv ? { label: lastEv.kind === "problem" ? `قابل مشكلة في ${screenName(lastEv.path)}` : `فتح ${screenName(lastEv.path)}`, at: lastEv.created_at } : null;
  const idle = last ? now - t(last.at) : Infinity;
  const stuck = items.find((i) => i.kind === "app" && i.state === "open" && last && i.started <= last.at && !items.some((j) => j.ended && j.ended > i.started));
  const youOwe = items.some((i) => i.state === "waiting_you");
  const direction: StudentStory["direction"] = youOwe ? { tone: "bad", text: "🔴 فيه رسالة منه مستنية ردك — ابدأ بيها" }
    : stuck && idle < 7 * 86_400_000 ? { tone: "bad", text: `🔴 واقف عند مشكلة: ${stuck.title}` }
    : idle > 7 * 86_400_000 ? { tone: "warn", text: last ? `🟠 بقاله ${duration(idle)} ما فتحش المنصة — ممكن تبعتله رسالة` : "🟠 لسه ما استخدمش المنصة بعد التسجيل" }
    : open ? { tone: "warn", text: "🟠 فيه حاجة لسه مفتوحة — شوفها تحت" }
    : { tone: "ok", text: items.length ? "🟢 ماشي كويس — كل مشاكله اتحلت" : "🟢 ماشي كويس — ماقابلش أي مشكلة" };
  return { last, direction, items, totals: { open, solved: solved.length, avg_ms: solved.length ? Math.round(solved.reduce((s, i) => s + (i.took_ms ?? 0), 0) / solved.length) : null } };
}
