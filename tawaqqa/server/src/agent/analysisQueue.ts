/**
 * «⏳ طابور التحليل» — an analysis that failed only because every AI was busy (Gemini's free daily limit,
 * the whole chain resting) isn't lost. Its uploaded files are kept, it is retried automatically with a
 * growing wait (10 min → hours, up to ~24 h), and the student hears the outcome on email + Telegram +
 * «📬 صندوق توقّع». The charge is always refunded at failure time and taken again only when a retry runs.
 */
import * as cloud from "../cloud.js";
import type { StoredFileRef } from "../cloud.js";
import { tellStudent } from "./automation.js";
import { tellStudentEverywhere } from "./notify.js";

/** Failures worth retrying later: the AI was busy, not the files' fault. */
export const QUEUEABLE = new Set(["rate_limited", "upstream"]);
/** Minutes to wait before attempt n (1-based). The total is ~24 h. */
export const BACKOFF_MIN = [10, 20, 40, 60, 120, 180, 180, 240, 240, 300];
export const MAX_ATTEMPTS = BACKOFF_MIN.length;
/** A running retry older than this was killed with its function: put it back. */
const STALE_MS = 8 * 60_000;

export type QueueRow = { id: string; user_id: string; job_id: string; refs: StoredFileRef[]; meta: Record<string, unknown> & { subject?: string; examDate?: string }; attempts: number };
/** What one retry ended as. `retry`: still busy, try again later. */
export type RunOutcome = { ok: true } | { ok: false; code: string; retry: boolean };

const site = (appUrl: string) => (appUrl || process.env.APP_URL || "").replace(/\/$/, "");
const subjectOf = (r: { meta: { subject?: unknown } }) => String(r.meta.subject || "").slice(0, 60) || "المادة";

export const nextDelayMs = (attempts: number) => BACKOFF_MIN[Math.min(attempts, BACKOFF_MIN.length - 1)] * 60_000;

/** A card in «📬 صندوق توقّع» (kept even when Telegram/email reached the student). */
async function inbox(uid: string, code: string, title: string, text: string, tg: boolean) {
  await cloud.admin!.from("ops_actions").insert({ kind: "analysis_queue", code, user_id: uid, action: title.slice(0, 300), ok: true, detail: { title, text, tg } }).then(() => {}, () => {});
}

/** Saves the failed analysis for a later retry. false = couldn't (table missing, too many waiting): the old behaviour applies. */
export async function enqueue(uid: string, jobId: string, refs: StoredFileRef[], meta: Record<string, unknown>, appUrl: string): Promise<boolean> {
  if (!cloud.cloudMode || !refs.length) return false;
  try {
    const db = cloud.admin!;
    const { count, error: cErr } = await db.from("analysis_queue").select("id", { count: "exact", head: true }).eq("user_id", uid).in("status", ["pending", "running"]);
    if (cErr || (count ?? 0) >= 3) return false;
    const { error } = await db.from("analysis_queue").insert({ user_id: uid, job_id: jobId, refs, meta, next_at: new Date(Date.now() + nextDelayMs(0)).toISOString() });
    if (error) return false;
    const subject = subjectOf({ meta });
    const title = "✅ استلمنا موادك";
    const text = `استلمنا «${subject}» ورصيدك محفوظ ✅ التحليل بياخد وقت أطول من المعتاد شوية.\n\nمش محتاج تعمل حاجة: أول ما يجهز هيوصلك على الإيميل وتيليجرام (لو مربوط) وهنا في التطبيق.\n\n${site(appUrl)}/`;
    const tg = await tellStudent(uid, { kind: "text", body: `${title}\n\n${text}` }).catch(() => false);
    await inbox(uid, "queued", title, text, tg);
    return true;
  } catch (e) {
    console.error("analysis queue enqueue", (e as Error).message);
    return false;
  }
}

/** Is there a retry due now? (cheap: used to decide whether to wake the worker) */
export async function hasDue(now = new Date()): Promise<boolean> {
  if (!cloud.cloudMode) return false;
  const { count, error } = await cloud.admin!.from("analysis_queue").select("id", { count: "exact", head: true }).eq("status", "pending").lte("next_at", now.toISOString());
  return !error && (count ?? 0) > 0;
}

/** Due rows with subscribers first, oldest first within each group (stable). */
export const paidFirst = <T extends { user_id: string }>(rows: T[], paid: Set<string>): T[] =>
  [...rows.filter((r) => paid.has(r.user_id)), ...rows.filter((r) => !paid.has(r.user_id))];

/** Takes the oldest due row (atomically: two workers never run the same one). */
async function claimNext(now: Date): Promise<QueueRow | null> {
  const db = cloud.admin!;
  // Retries killed with their function come back.
  await db.from("analysis_queue").update({ status: "pending", updated_at: now.toISOString() }).eq("status", "running").lt("updated_at", new Date(now.getTime() - STALE_MS).toISOString()).then(() => {}, () => {});
  const { data } = await db.from("analysis_queue").select("id,user_id,job_id,refs,meta,attempts").eq("status", "pending").lte("next_at", now.toISOString()).order("next_at").limit(20);
  const rows = (data as QueueRow[]) ?? [];
  // Subscribers first: when the AI has little room, it goes to the students who paid.
  const paid = new Set<string>();
  if (rows.length > 1) {
    const ids = [...new Set(rows.map((r) => r.user_id))];
    const { data: ps } = await db.from("profiles").select("id,paid_until").in("id", ids).then((x) => x, () => ({ data: null }));
    for (const p of (ps as { id: string; paid_until: string | null }[] | null) ?? []) if (p.paid_until && Date.parse(p.paid_until) > now.getTime()) paid.add(p.id);
  }
  const ordered = paidFirst(rows, paid);
  for (const r of ordered.slice(0, 3)) {
    const { data: got } = await db.from("analysis_queue").update({ status: "running", attempts: r.attempts + 1, updated_at: now.toISOString() }).eq("id", r.id).eq("status", "pending").select("id");
    if ((got as unknown[] | null)?.length) return { ...r, attempts: r.attempts + 1 };
  }
  return null;
}

/**
 * Runs ONE due retry (an analysis can take minutes: one per function call). `run` does the real work
 * (download, charge, analyze, save, refund on failure) and lives next to the /api/analyze code.
 */
export async function processNext(appUrl: string, run: (row: QueueRow) => Promise<RunOutcome>, now = new Date()): Promise<{ ran: boolean; outcome?: string }> {
  if (!cloud.cloudMode) return { ran: false };
  const row = await claimNext(now).catch(() => null);
  if (!row) return { ran: false };
  const db = cloud.admin!;
  let out: RunOutcome;
  try {
    out = await run(row);
  } catch (e) {
    out = { ok: false, code: `internal: ${(e as Error).message}`.slice(0, 200), retry: true };
  }
  const subject = subjectOf(row);
  const url = site(appUrl);
  if (out.ok) {
    await db.from("analysis_queue").update({ status: "done", last_error: null, updated_at: new Date().toISOString() }).eq("id", row.id);
    await cloud.removeUploads(row.user_id, row.refs).catch(() => {});
    const title = `✅ تحليل «${subject}» جهز`;
    const text = `التحليل اللي كان في الطابور خلص 🎉\nافتحه دلوقتي من الصفحة الرئيسية في توقّع: هتلاقي أهم النقط والتوقعات والأسئلة.\n\n${url}/`;
    const sent = await tellStudentEverywhere(row.user_id, { subject: title, text, appUrl: url }).catch(() => ({ tg: false, email: false }));
    await inbox(row.user_id, "ready", title, text, sent.tg);
    return { ran: true, outcome: "done" };
  }
  const giveUp = !out.retry || row.attempts >= MAX_ATTEMPTS;
  if (!giveUp) {
    await db.from("analysis_queue").update({ status: "pending", last_error: out.code.slice(0, 200), next_at: new Date(Date.now() + nextDelayMs(row.attempts)).toISOString(), updated_at: new Date().toISOString() }).eq("id", row.id);
    return { ran: true, outcome: `retry: ${out.code}` };
  }
  await db.from("analysis_queue").update({ status: "failed", last_error: out.code.slice(0, 200), updated_at: new Date().toISOString() }).eq("id", row.id);
  await cloud.removeUploads(row.user_id, row.refs).catch(() => {});
  const code = out.code.split(":")[0];
  const title = `😔 تحليل «${subject}» ماكملش`;
  const why =
    code === "quota_exceeded" ? "رصيد التحليلات بتاعك خلص قبل ما نعيده — جدّد الاشتراك وارفع الملفات تاني."
    : code === "missing_file" || code === "upload_fetch" ? "الملفات ماعادتش موجودة عندنا — ارفعها تاني."
    : "جرّبنا أكتر من مرة على مدار اليوم والذكاء الاصطناعي لسه عليه ضغط. ارفع الملفات تاني (ولو كتير قسّمها على دفعتين).";
  const text = `${why}\nرصيدك ماتخصمش ✅\n\n${url}/?start=upload`;
  const sent = await tellStudentEverywhere(row.user_id, { subject: title, text, appUrl: url }).catch(() => ({ tg: false, email: false }));
  await inbox(row.user_id, "failed", title, text, sent.tg);
  return { ran: true, outcome: `failed: ${out.code}` };
}

/** Wakes the worker in its own function call (an analysis needs the full time budget, not a heartbeat's). */
export async function kick(appUrl: string): Promise<boolean> {
  const secret = process.env.CRON_SECRET;
  if (!secret || !(await hasDue().catch(() => false))) return false;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 2500);
  try {
    // We don't wait for the analysis: the call keeps running on its own after we hang up.
    await fetch(`${site(appUrl)}/api/internal/analysis-queue`, { method: "POST", headers: { authorization: `Bearer ${secret}` }, signal: ctrl.signal });
  } catch { /* aborted on purpose */ }
  finally { clearTimeout(t); }
  return true;
}
