import type { Part } from "./books.js";
import { buildTwin, type TwinRow } from "./twin.js";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import type express from "express";
import type { AnalysisResult } from "./schemas.js";
import type { UploadedFile } from "./engine.js";

/**
 * Cloud mode = Supabase configured (production on Vercel).
 * Identity comes from the Google-backed Supabase session (Bearer token), quota is
 * per user in Postgres, uploads are read from the private "uploads" bucket.
 * The service-role key never leaves the server.
 */
// Accept the project URL however it was pasted (".../rest/v1/", trailing slashes) → "https://<ref>.supabase.co".
const URL = process.env.SUPABASE_URL?.trim().replace(/\/+(rest|auth|storage)\/v1.*$/i, "").replace(/\/+$/, "") || undefined;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
export const cloudMode = !!(URL && SERVICE_KEY);

export const admin: SupabaseClient | null = cloudMode
  ? createClient(URL!, SERVICE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } })
  : null;

import { FREE, PAID, cairoDay as cairoDayKey, cairoMidnight, paidPeriod, type Kind } from "./limits.js";

export async function userFrom(req: express.Request): Promise<User | null> {
  if (!admin) return null;
  const header = req.header("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token);
  return error ? null : data.user;
}

export async function profileOf(uid: string) {
  const { data } = await admin!.from("profiles").select("*").eq("id", uid).maybeSingle();
  return data as { whatsapp: string | null; track?: string | null; paid_until: string | null; role: string; status?: string; suspended_reason?: string | null; max_devices?: number; last_seen?: string | null } | null;
}

/** Subscribed right now (term or 24-hour provisional access). */
export async function isPaid(uid: string): Promise<boolean> {
  const p = await profileOf(uid);
  return !!p && (p.role === "admin" || (!!p.paid_until && new Date(p.paid_until).getTime() > Date.now()));
}

/* ───────── «مركز التحكم»: devices, activity, admin actions ───────── */

/**
 * Account-sharing guard: each account works on at most `max_devices` devices (default 2) seen in
 * the last 30 days. A new device beyond that is refused until the admin resets devices.
 * Also flags "parallel use" (two devices active within 10 minutes from different IPs).
 */
/**
 * Device limit without locking out honest students: a new device beyond the limit replaces the
 * least-recently-used one (phone changed, browser cleared…). Only when devices keep rotating —
 * the signature of a shared account — is the new device refused.
 */
export async function touchDevice(uid: string, device: string, ip: string, ua: string, maxDevices = 2): Promise<"ok" | "limit"> {
  if (!device) return "ok";
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const { data: rows } = await admin!.from("user_devices").select("device, ip, last_seen").eq("user_id", uid).gte("last_seen", since).order("last_seen", { ascending: true });
  const list = (rows as { device: string; ip: string | null; last_seen: string }[]) ?? [];
  const known = list.some((r) => r.device === device);
  if (!known && list.length >= maxDevices) {
    const week = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const { count } = await admin!.from("activity").select("id", { count: "exact", head: true }).eq("user_id", uid).in("action", ["new_device", "device_swap"]).gte("created_at", week);
    if ((count ?? 0) >= maxDevices + 2) {
      logActivity(uid, "device_blocked", { device: device.slice(0, 12), devices: list.length, new_devices_7d: count }, ip, device);
      return "limit";
    }
    const oldest = list[0];
    await admin!.from("user_devices").delete().eq("user_id", uid).eq("device", oldest.device);
    logActivity(uid, "device_swap", { replaced: oldest.device.slice(0, 12), ua: ua.slice(0, 120) }, ip, device);
  }
  const now = new Date().toISOString();
  const recentOther = list.find((r) => r.device !== device && r.ip && r.ip !== ip && Date.now() - Date.parse(r.last_seen) < 10 * 60_000);
  if (recentOther) logActivity(uid, "parallel_use", { other_device: recentOther.device.slice(0, 12), other_ip: recentOther.ip }, ip, device);
  if (!known && list.length < maxDevices) logActivity(uid, "new_device", { ua: ua.slice(0, 120) }, ip, device);
  await admin!.from("user_devices").upsert({ user_id: uid, device, ip, user_agent: ua.slice(0, 200), last_seen: now }, { onConflict: "user_id,device" });
  await admin!.from("profiles").update({ last_seen: now }).eq("id", uid);
  return "ok";
}

/** Fire-and-forget activity log (never blocks or fails a request). */
export function logActivity(uid: string, action: string, detail: Record<string, unknown> = {}, ip = "", device = "") {
  if (!admin) return;
  void admin.from("activity").insert({ user_id: uid, action, detail, ip: ip.slice(0, 64), device: device.slice(0, 64) }).then(() => {}, () => {});
}

export async function adminStudents(q: { search?: string; status?: string; limit?: number }) {
  let query = admin!.from("profiles").select("id, email, full_name, whatsapp, level, track, role, plan, paid_until, status, suspended_reason, created_at, last_seen, max_devices").order(q.status === "today" ? "last_seen" : "created_at", { ascending: false }).limit(Math.min(q.limit ?? 300, 1000));
  if (q.status === "suspended" || q.status === "active") query = query.eq("status", q.status);
  // «📅 النهارده»: students who opened توقّع today (Cairo day), most recent first.
  if (q.status === "today") query = query.gte("last_seen", cairoMidnight(cairoDayKey(new Date())).toISOString());
  if (q.status === "paid") query = query.gt("paid_until", new Date().toISOString());
  if (q.search) {
    const t = q.search.replace(/[%,()*]/g, "").trim();
    if (t) query = query.or(`email.ilike.%${t}%,full_name.ilike.%${t}%,whatsapp.ilike.%${t}%`);
  }
  const { data, error } = await query;
  if (error) throw error;
  const rows = (data as Record<string, unknown>[]) ?? [];
  const ids = rows.map((r) => r.id as string);
  const counts = new Map<string, number>();
  if (ids.length) {
    const { data: an } = await admin!.from("analyses").select("user_id").in("user_id", ids.slice(0, 1000));
    for (const r of (an as { user_id: string }[]) ?? []) counts.set(r.user_id, (counts.get(r.user_id) ?? 0) + 1);
  }
  return rows.map((r) => ({ ...r, analyses: counts.get(r.id as string) ?? 0 }));
}

/** «طالب مسجّل / مشترك / نشط / معلّق» for the whole platform: exact counts, not the (capped, filtered) list length. */
export async function adminStudentTotals() {
  const now = Date.now();
  const n = async (q: PromiseLike<{ count: number | null; error: { message: string } | null }>) => {
    const r = await q;
    if (r.error) throw new Error(r.error.message);
    return r.count ?? 0;
  };
  const base = () => admin!.from("profiles").select("id", { count: "exact", head: true }).neq("role", "admin");
  const [total, paid, active7, suspended, activeToday, active30] = await Promise.all([
    n(base()),
    n(base().gt("paid_until", new Date(now).toISOString())),
    n(base().gte("last_seen", new Date(now - 7 * 86_400_000).toISOString())),
    n(base().eq("status", "suspended")),
    n(base().gte("last_seen", cairoMidnight(cairoDayKey(new Date(now))).toISOString())),
    n(base().gte("last_seen", new Date(now - 30 * 86_400_000).toISOString())),
  ]);
  return { total, paid, active7, suspended, activeToday, active30 };
}

/** The student is browsing: move «آخر ظهور» without touching devices. */
export async function touchSeen(uid: string): Promise<void> {
  await admin!.from("profiles").update({ last_seen: new Date().toISOString() }).eq("id", uid);
}

export async function adminStudent(id: string) {
  const [{ data: profile }, auth, { data: analyses }, { data: usage }, { data: payments }, { data: devices }, { data: activity }, { data: tickets }] = await Promise.all([
    admin!.from("profiles").select("*").eq("id", id).maybeSingle(),
    admin!.auth.admin.getUserById(id),
    admin!.from("analyses").select("id, subject, created_at, exam_date").eq("user_id", id).order("created_at", { ascending: false }).limit(100),
    admin!.from("usage_counters").select("kind, period, used").eq("user_id", id),
    admin!.from("payments").select("id, amount_egp, method, status, created_at, reviewed_at").eq("user_id", id).order("created_at", { ascending: false }),
    admin!.from("user_devices").select("device, ip, user_agent, first_seen, last_seen").eq("user_id", id).order("last_seen", { ascending: false }),
    admin!.from("activity").select("action, detail, ip, created_at").eq("user_id", id).order("created_at", { ascending: false }).limit(200),
    admin!.from("tickets").select("id, category, message, status, created_at, updated_at, context").eq("user_id", id).order("created_at", { ascending: false }).limit(20),
  ]);
  // What «موظف توقّع» did for this student (refunds, replies…) — part of the problems story.
  const { data: ops } = await admin!.from("ops_actions").select("kind, code, action, ok, created_at").eq("user_id", id).order("created_at", { ascending: false }).limit(40).then((r) => r, () => ({ data: null }));
  // Ch.8 «🧬 صورة الطالب»: where they stand, from their saved analyses (best-effort).
  const { data: twinRows } = await admin!.from("analyses").select("id,subject,exam_date,created_at,topics:result->topics,mastery,mistakes:extras->mistakes").eq("user_id", id).order("created_at", { ascending: false }).limit(20).then((r) => r, () => ({ data: null }));
  // The student's own journey: which screens they opened and any problem they hit.
  const { data: journey } = await admin!.from("app_events").select("kind, path, code, detail, created_at").eq("user_id", id).order("created_at", { ascending: false }).limit(120);
  if (!profile) return null;
  const u = auth.data?.user;
  return {
    profile,
    auth: u ? { created_at: u.created_at, last_sign_in_at: u.last_sign_in_at, providers: (u.app_metadata?.providers as string[] | undefined) ?? [], email_confirmed_at: u.email_confirmed_at } : null,
    analyses: analyses ?? [],
    usage: usage ?? [],
    payments: payments ?? [],
    devices: devices ?? [],
    activity: activity ?? [],
    tickets: tickets ?? [],
    ops: ops ?? [],
    twin: buildTwin(((twinRows ?? []) as unknown as TwinRow[])),
    journey: ((journey as { kind: string; path: string; code: string; detail?: { message?: string } | null; created_at: string }[] | null) ?? []).map((j) => ({ kind: j.kind, path: j.path, code: j.code, message: j.detail?.message?.slice(0, 200) ?? null, created_at: j.created_at })),
  };
}

export async function adminSetStatus(id: string, status: "active" | "suspended", reason: string | null) {
  const { error } = await admin!.from("profiles").update({ status, suspended_reason: status === "suspended" ? reason : null }).eq("id", id);
  if (error) throw error;
}

/** Activate a subscription by hand: until the end of the current term (default) or for N days. */
export async function adminActivate(id: string, days?: number) {
  let until: string;
  if (days && days > 0) until = new Date(Date.now() + days * 86_400_000).toISOString();
  else {
    const { data } = await admin!.rpc("term_end");
    until = (data as string) ?? new Date(Date.now() + 120 * 86_400_000).toISOString();
  }
  const { error } = await admin!.from("profiles").update({ plan: "all", paid_until: until, status: "active", suspended_reason: null }).eq("id", id);
  if (error) throw error;
  return until;
}

export async function adminDeactivate(id: string) {
  const { error } = await admin!.from("profiles").update({ paid_until: new Date().toISOString() }).eq("id", id);
  if (error) throw error;
}

export async function adminResetDevices(id: string) {
  await admin!.from("user_devices").delete().eq("user_id", id);
}

export async function adminSetMaxDevices(id: string, n: number) {
  await admin!.from("profiles").update({ max_devices: Math.max(1, Math.min(5, n)) }).eq("id", id);
}

/** Permanently delete the account (auth user → cascades to every table). */
export async function adminDelete(id: string) {
  const { error } = await admin!.auth.admin.deleteUser(id);
  if (error) throw error;
}

/** Leak trace: the invisible fingerprint holds the first 8 hex chars of the user id. */
export async function adminTrace(prefix: string) {
  if (!/^[0-9a-f]{8}$/.test(prefix)) return [];
  const lo = `${prefix}-0000-0000-0000-000000000000`;
  const hi = `${prefix}-ffff-ffff-ffff-ffffffffffff`;
  const { data } = await admin!.from("profiles").select("id, email, full_name, whatsapp, track, created_at").gte("id", lo).lte("id", hi).limit(5);
  return data ?? [];
}


export async function quotaStatus(uid: string) {
  const profile = await profileOf(uid);
  const paid = !!profile?.paid_until && new Date(profile.paid_until) > new Date();
  const periods = paid ? [paidPeriod("analysis"), paidPeriod("tutor")] : ["trial"];
  const { data } = await admin!.from("usage_counters").select("kind, used, period").eq("user_id", uid).in("period", periods);
  const rows = (data as { kind: Kind; used: number; period: string }[]) ?? [];
  const used = Object.fromEntries(rows.filter((r) => !paid || r.period === paidPeriod(r.kind)).map((r) => [r.kind, r.used])) as Partial<Record<Kind, number>>;
  const limits = paid ? PAID : FREE;
  const of = (k: Kind) => ({ used: used[k] ?? 0, limit: limits[k], remaining: Math.max(0, limits[k] - (used[k] ?? 0)) });
  if (!paid) {
    const { data: d } = await admin!.from("usage_counters").select("used").eq("user_id", uid).eq("kind", "tutor_daily").eq("period", cairoDayKey()).maybeSingle();
    used.tutor_daily = (d?.used as number | undefined) ?? 0;
  }
  const analysis = of("analysis");
  const tutor = of("tutor");
  if (!paid) tutor.remaining += of("tutor_daily").remaining;
  return { paid, paid_until: profile?.paid_until ?? null, used: analysis.used, limit: analysis.limit, remaining: analysis.remaining, analysis, tutor, scan: of("scan") };
}

/** Atomically use one unit of a feature (trial for free users, monthly fair use for subscribers). */
/** Services that cost the student a counted credit (chat turns are too many to log one by one). */
const LEDGER = new Set<Kind>(["analysis", "book", "grade", "audio", "scan", "qbank"]);
/** `log: false` = the caller writes its own «use:<kind>» activity row (index.ts charge()), so the ledger isn't doubled. */
export async function consume(uid: string, kind: Kind, log = true): Promise<boolean> {
  const { data, error } = await admin!.rpc("consume_usage", { p_user: uid, p_kind: kind, p_free_limit: FREE[kind], p_paid_limit: PAID[kind] });
  if (error) throw error;
  // «🧾 سجل الرصيد»: every charge of a credit-bearing service is written next to the student's activity.
  if (data === true && log && LEDGER.has(kind)) logActivity(uid, `credit_used:${kind}`, { kind });
  return data === true;
}

/**
 * Give one unit back. Supabase returns RPC failures instead of throwing, so this used to fail silently
 * (the student kept the charge for a failed analysis). Now: one retry, then a loud log + an activity row
 * the admin sees, and `false` so callers can leave the job for the sweep to refund.
 */
export async function refund(uid: string, kind: Kind = "analysis"): Promise<boolean> {
  let why = "";
  for (let i = 0; i < 2; i++) {
    try {
      const { error } = await admin!.rpc("refund_usage", { p_user: uid, p_kind: kind });
      if (!error) { if (LEDGER.has(kind)) logActivity(uid, `credit_refunded:${kind}`, { kind }); return true; }
      why = error.message;
    } catch (e) {
      why = (e as Error)?.message ?? String(e);
    }
  }
  console.error("refund failed", kind, why);
  logActivity(uid, "refund_failed", { kind, error: why.slice(0, 200) });
  return false;
}

/** A gift analysis (e.g. a shared exam approved): one off THIS period's usage — only if some was used. */
export async function giftAnalysis(uid: string): Promise<boolean> {
  const p = await profileOf(uid);
  const period = p?.paid_until && new Date(p.paid_until).getTime() > Date.now() ? paidPeriod("analysis") : "trial";
  const { data } = await admin!.from("usage_counters").select("used").eq("user_id", uid).eq("kind", "analysis").eq("period", period).maybeSingle();
  if (!data || (data as { used: number }).used <= 0) return false;
  return refund(uid, "analysis");
}

/* ───────── analysis jobs (migration 0025): a charge is never lost, even if the function is killed ───────── */

export type JobStart = "started" | "running" | "untracked";
/**
 * Marker in analysis_jobs.error while a running job has NOT been charged yet (downloads, bank search…).
 * A cancel or a sweep of such a job must not refund (nothing was taken); a null error on a running job
 * means "charged" (also every job created before this marker existed).
 */
export const UNCHARGED = "uncharged";
/** Record the job BEFORE charging. "untracked" = table missing (0025 not run) → behave as before. */
export async function startJob(uid: string, id: string): Promise<JobStart> {
  const { error } = await admin!.from("analysis_jobs").insert({ id, user_id: uid, error: UNCHARGED });
  if (!error) return "started";
  if (/duplicate key/i.test(error.message)) {
    const { data } = await admin!.from("analysis_jobs").select("status,user_id").eq("id", id).maybeSingle();
    if (!data || data.user_id !== uid) return "running"; // someone else's id → refuse quietly
    if (data.status === "running") return "running";
    // failed / refunded / deleted-after-done → this retry runs (and is charged) again — but only ONE of two
    // retries arriving together (the restart is a claim), or both would be charged.
    return (await restartJob(id)) ? "started" : "running";
  }
  return "untracked";
}
/** Moves a running job to its final state. true = this call did it (a cancelled or swept job keeps its state). */
export async function finishJob(id: string, status: "done" | "failed" | "refunded", error?: string): Promise<boolean> {
  try {
    const { data, error: e } = await admin!.from("analysis_jobs").update({ status, error: error?.slice(0, 200) ?? null, updated_at: new Date().toISOString() }).eq("id", id).eq("status", "running").select("id");
    return !e && !!data?.length;
  } catch {
    return false;
  }
}
/** Right after the charge: the job is now charged (so a cancel refunds it). false = the student cancelled first. */
export async function markCharged(id: string): Promise<boolean> {
  try {
    const { data, error } = await admin!.from("analysis_jobs").update({ error: null, updated_at: new Date().toISOString() }).eq("id", id).eq("status", "running").eq("error", UNCHARGED).select("id");
    if (error || data?.length) return true; // can't tell → behave as before
  } catch {
    return true;
  }
  return !(await jobCancelled(id).catch(() => false));
}
/**
 * Before saving the result («saving») or refunding a failure («refunding»): takes the charged job away from
 * «إلغاء», so a cancel landing at that moment can't refund an analysis that is being saved (a free analysis)
 * or refund a failure a second time. false = it was cancelled (and refunded) first.
 */
export async function claimJob(id: string, marker: "saving" | "refunding"): Promise<boolean> {
  try {
    const { data, error } = await admin!.from("analysis_jobs").update({ error: marker, updated_at: new Date().toISOString() }).eq("id", id).eq("status", "running").is("error", null).select("id");
    if (error || data?.length) return true;
  } catch {
    return true;
  }
  return !(await jobCancelled(id).catch(() => false));
}
/** «إلغاء» from the student: stop the job and give the credit back — once, and only if it was charged. */
export async function cancelJob(uid: string, id: string): Promise<"cancelled" | "done" | "not_found"> {
  const patch = { status: "failed", error: "cancelled", updated_at: new Date().toISOString() };
  // Not charged yet (still downloading): stop it, nothing to give back — the analysis won't charge.
  const { data: early } = await admin!.from("analysis_jobs").update(patch).eq("id", id).eq("user_id", uid).eq("status", "running").eq("error", UNCHARGED).select("id");
  if (early?.length) {
    logActivity(uid, "analysis_cancelled", { job: id, charged: false });
    return "cancelled";
  }
  // Charged and still working (not saving/refunding right now) → stop it and refund.
  const { data } = await admin!.from("analysis_jobs").update(patch).eq("id", id).eq("user_id", uid).eq("status", "running").is("error", null).select("id");
  if (data?.length) {
    await refund(uid, "analysis");
    logActivity(uid, "analysis_cancelled", { job: id });
    return "cancelled";
  }
  const { data: row } = await admin!.from("analysis_jobs").select("status").eq("id", id).eq("user_id", uid).maybeSingle();
  return row ? "done" : "not_found";
}
export async function jobCancelled(id: string): Promise<boolean> {
  const { data } = await admin!.from("analysis_jobs").select("status,error").eq("id", id).maybeSingle();
  return (data as { status: string; error: string | null } | null)?.error === "cancelled";
}
/** Retried request whose job failed earlier → let it run again. true = this call restarted it (a claim). */
export async function restartJob(id: string): Promise<boolean> {
  const now = new Date().toISOString();
  try {
    const { data, error } = await admin!.from("analysis_jobs").update({ status: "running", error: UNCHARGED, created_at: now, updated_at: now }).eq("id", id).neq("status", "running").select("id");
    return !!error || !!data?.length; // a database hiccup → behave as before (run)
  } catch {
    return true;
  }
}

/** Cron: jobs stuck in «running» (function killed) → saved? mark done : refund once and mark refunded. */
export async function sweepStuckJobs(olderThanMs = 6 * 60_000, uid?: string): Promise<{ refunded: number; done: number; users: string[] }> {
  const out = { refunded: 0, done: 0, users: [] as string[] };
  let q = admin!.from("analysis_jobs").select("id,user_id,error").eq("status", "running").lt("created_at", new Date(Date.now() - olderThanMs).toISOString());
  if (uid) q = q.eq("user_id", uid);
  const { data, error } = await q.limit(100);
  if (error || !data) return out;
  for (const j of data as { id: string; user_id: string; error: string | null }[]) {
    const { data: saved } = await admin!.from("analyses").select("id").eq("id", j.id).maybeSingle();
    // Killed before it was charged: nothing to give back.
    const uncharged = !saved && j.error === UNCHARGED;
    // Claim the row first so two cron runs can never refund twice.
    const { data: claimed } = await admin!.from("analysis_jobs")
      .update({ status: saved ? "done" : uncharged ? "failed" : "refunded", error: saved ? null : uncharged ? "killed_uncharged" : "killed_refunded", updated_at: new Date().toISOString() })
      .eq("id", j.id).eq("status", "running").select("id");
    if (!claimed?.length) continue;
    if (saved) out.done++;
    else if (!uncharged) {
      await refund(j.user_id, "analysis");
      logActivity(j.user_id, "analysis_auto_refunded", { job: j.id });
      out.refunded++;
      out.users.push(j.user_id);
    }
  }
  return out;
}

/**
 * Paymob: the payment id in a callback (merchant_order_id / special_reference) is NOT covered by the HMAC,
 * so one real transaction must never approve a second payment. Migration 0036 adds a unique index for this;
 * until it runs, this check is the guard. true = the transaction already approved ANOTHER payment.
 */
export async function paymobTxnUsed(txn: string, paymentId: string): Promise<boolean> {
  const { data, error } = await admin!.from("payments").select("id").eq("method", "paymob").eq("reference", txn).neq("id", paymentId).limit(1);
  if (error) throw new Error(`paymob txn check: ${error.message}`);
  return !!data?.length;
}

/** Postgres-backed rate limit (survives cold starts). Fails open if 0025 isn't applied. */
export async function rateHit(key: string, windowS: number, max: number): Promise<boolean> {
  const { data, error } = await admin!.rpc("rate_hit", { p_key: key, p_window_s: windowS, p_max: max });
  if (error) return true;
  return data !== false;
}

/** «جرّب درس» shared cache (migration 0038). Best effort: any error = a miss, never a failure. */
// Short until worked examples get a math check: a wrong answer must not stick for a month.
export const TRY_CACHE_DAYS = 3;
export async function tryCacheGet(key: string): Promise<string | null> {
  try {
    const since = new Date(Date.now() - TRY_CACHE_DAYS * 86_400_000).toISOString();
    const { data, error } = await admin!.from("try_cache").select("text").eq("key", key).gte("created_at", since).maybeSingle();
    if (error || !data) return null;
    return (data as { text: string }).text;
  } catch { return null; }
}
export async function tryCachePut(key: string, text: string): Promise<void> {
  try { await admin!.from("try_cache").upsert({ key, text, created_at: new Date().toISOString() }); } catch { /* the in-memory cache still has it */ }
}

/** Admin-edited settings (migration 0025); null when missing. */
export async function setting<T>(key: string): Promise<T | null> {
  const { data, error } = await admin!.from("app_settings").select("value").eq("key", key).maybeSingle();
  if (error || !data) return null;
  return data.value as T;
}

const ALLOWED = /^(application\/pdf|image\/(jpeg|png|webp)|text\/plain)$/;
export interface StoredFileRef {
  path: string;
  mimetype: string;
  name: string;
}

/** Download the user's uploads. Paths must live under "<uid>/" (enforced here and by Storage RLS). */
export async function fetchUploads(uid: string, refs: StoredFileRef[], maxTotalBytes: number, allowed: RegExp = ALLOWED): Promise<UploadedFile[]> {
  for (const ref of refs) {
    if (!ref.path.startsWith(`${uid}/`) || ref.path.includes("..")) throw new Error("forbidden_path");
    if (!allowed.test(ref.mimetype.split(";")[0])) throw new Error("unsupported_type");
  }
  // 4 downloads at a time (they were sequential), order kept.
  const out: UploadedFile[] = new Array(refs.length);
  let total = 0;
  for (let i = 0; i < refs.length; i += 4) {
    await Promise.all(refs.slice(i, i + 4).map(async (ref, k) => {
      const { data, error } = await admin!.storage.from("uploads").download(ref.path);
      if (error || !data) throw new Error("missing_file");
      const buffer = Buffer.from(await data.arrayBuffer());
      total += buffer.length;
      if (total > maxTotalBytes) throw new Error("too_large");
      out[i + k] = { buffer, mimetype: ref.mimetype, originalname: ref.name.slice(0, 120) };
    }));
  }
  return out;
}

/** Deletes the student's own uploads only — a forged path can never reach someone else's files. */
export async function removeUploads(uid: string, refs: StoredFileRef[]) {
  const own = refs.map((r) => r.path).filter((p) => p.startsWith(`${uid}/`) && !p.includes(".."));
  if (own.length) await admin!.storage.from("uploads").remove(own);
}

export async function saveAnalysis(uid: string, result: AnalysisResult, examDate: string) {
  const { error } = await admin!.from("analyses").insert({
    id: result.id,
    user_id: uid,
    subject: result.meta.subject,
    result,
    exam_date: /^\d{4}-\d{2}-\d{2}$/.test(examDate) ? examDate : null,
  });
  if (error) throw error;
  await addExamFromAnalysis(uid, result.id, result.meta.subject, examDate).catch((e) => console.error("exam add failed", e));
}

export async function loadAnalysis(uid: string, id: string): Promise<AnalysisResult | null> {
  const { data } = await admin!.from("analyses").select("result").eq("id", id).eq("user_id", uid).maybeSingle();
  return (data?.result as AnalysisResult) ?? null;
}

/** Rewrites a saved analysis's result (e.g. once missing past-paper answers are solved). */
export async function updateResult(uid: string, id: string, result: AnalysisResult) {
  const { error } = await admin!.from("analyses").update({ result, updated_at: new Date().toISOString() }).eq("id", id).eq("user_id", uid);
  if (error) throw error;
}

/** «⭐ الدكتور قال مهم» saved on the subject (by the app after each lecture), for the tutor's context. */
export async function doctorSaidFor(uid: string, id: string): Promise<{ topicId: string | null; point: string; count: number; quotes?: { quote: string }[] }[]> {
  const { data } = await admin!.from("analyses").select("doctorSaid:extras->doctorSaid").eq("id", id).eq("user_id", uid).maybeSingle();
  const list = (data as { doctorSaid?: unknown } | null)?.doctorSaid;
  return Array.isArray(list) ? (list as { topicId: string | null; point: string; count: number }[]).filter((d) => d && typeof d.point === "string") : [];
}

export async function insertTicket(uid: string, category: string, message: string, context: Record<string, unknown>): Promise<string | null> {
  const { data, error } = await admin!.from("tickets").insert({ user_id: uid, category, message, context }).select("id").maybeSingle();
  if (error) throw error;
  return (data as { id: string } | null)?.id ?? null;
}

function cairoMonth() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit" }).format(new Date()).slice(0, 7);
}

/* ───────── reminders (cron) ───────── */
import type { ExamRow, FocusTopic, LectureRow, ProfileRow, StartCandidate } from "./reminders.js";

/**
 * Everything the reminder cron needs. Read page by page (PostgREST returns at most 1000 rows, so the old
 * single queries silently dropped every student after the first 1000 — and, worse, «already sent» keys after
 * the first 1000, so reminders went out twice). Analyses are read as their topic list only (never the whole
 * result JSON) and only for students who can get an email that uses them.
 */
export async function reminderData(now: Date) {
  const since = new Date(now.getTime() - 3 * 86_400_000).toISOString();
  const must = <T,>(name: string, r: { data: T[]; error: unknown }) => {
    if (r.error) throw new Error(`reminders ${name}: ${(r.error as { message?: string }).message ?? r.error}`);
    return r.data;
  };
  const [profiles, lectures, exams, sent] = await Promise.all([
    allRows<ProfileRow>((a, b) => admin!.from("profiles").select("id,email,full_name,lang,email_lectures,email_exams,email_daily,email_weekly").not("email", "is", null).order("id").range(a, b), 200_000).then((r) => must("profiles", r)),
    allRows<LectureRow>((a, b) => admin!.from("lectures").select("id,user_id,subject,weekday,start_time,place,remind_min").order("id").range(a, b), 200_000).then((r) => must("lectures", r)),
    allRows<ExamRow>((a, b) => admin!.from("exams").select("id,user_id,subject,exam_at,place").gte("exam_at", now.toISOString()).order("id").range(a, b), 200_000).then((r) => must("exams", r)),
    allRows<{ key: string }>((a, b) => admin!.from("reminders_sent").select("key").gte("sent_at", since).order("key").range(a, b), 500_000).then((r) => must("sent", r)),
  ]);
  // Topics (exam + daily emails) and «done this week» (Friday weekly report) — only for the students who
  // can receive those emails right now.
  const c = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", weekday: "short", hour: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const fridayMorning = c.find((p) => p.type === "weekday")?.value === "Fri" && (() => { const h = Number(c.find((p) => p.type === "hour")?.value); return h >= 6 && h <= 9; })();
  const wanted = new Set<string>([...exams.map((e) => e.user_id), ...lectures.map((l) => l.user_id), ...(fridayMorning ? profiles.map((p) => p.id) : [])]);
  const ids = [...wanted];
  type Row = { user_id: string; subject: string; topics: AnalysisResult["topics"] | null; mastery: Record<string, number> | null; done: Record<string, string | boolean> | null };
  const analyses: Row[] = [];
  // Small id chunks keep each request URL short. Topics only make the emails richer: if this read fails the
  // reminders still go out (without the «focus» lines) rather than nobody being reminded at all.
  try {
    for (let i = 0; i < ids.length; i += 50) {
      const chunk = ids.slice(i, i + 50);
      analyses.push(...must("analyses", await allRows<Row>((a, b) => admin!.from("analyses").select("id,user_id,subject,topics:result->topics,mastery,done").in("user_id", chunk).order("id").range(a, b), 100_000)));
    }
  } catch (e) {
    console.error("reminders: topics unavailable", (e as Error).message);
    analyses.length = 0;
  }
  const focus: FocusTopic[] = [];
  const doneLast7: Record<string, number> = {};
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString().slice(0, 10);
  for (const a of analyses) {
    for (const t of (Array.isArray(a.topics) ? a.topics : []).slice(0, 12))
      if (t && (a.mastery?.[t.id] ?? 0) < 2 && t.probability >= 0.5) focus.push({ user_id: a.user_id, subject: a.subject, topic: t.name, probability: t.probability });
    doneLast7[a.user_id] = (doneLast7[a.user_id] ?? 0) + Object.values(a.done ?? {}).filter((v) => typeof v === "string" && v >= weekAgo).length;
  }
  focus.sort((x, y) => y.probability - x.probability);
  return { profiles, lectures, exams, focus, doneLast7, sent: new Set(sent.map((r) => r.key)) };
}

/** Signups that never started an analysis (for the one-time activation nudge). */
export async function startData(now: Date) {
  const since = new Date(now.getTime() - 8 * 86_400_000).toISOString();
  const [profiles, analyses, jobs, sent] = await Promise.all([
    admin!.from("profiles").select("id,email,full_name,lang,email_lectures,email_exams,email_daily,email_weekly,created_at,role").not("email", "is", null).gte("created_at", since),
    admin!.from("analyses").select("user_id").gte("created_at", since),
    admin!.from("analysis_jobs").select("user_id").gte("created_at", since),
    admin!.from("reminders_sent").select("key").like("key", "start:%"),
  ]);
  if (profiles.error) throw new Error(profiles.error.message);
  const started = new Set([...((analyses.data as { user_id: string }[]) ?? []), ...((jobs.data as { user_id: string }[]) ?? [])].map((r) => r.user_id));
  return {
    profiles: (profiles.data as StartCandidate[]) ?? [],
    started,
    sent: new Set(((sent.data as { key: string }[]) ?? []).map((r) => r.key)),
  };
}

export async function markSent(rows: { key: string; user_id: string }[]) {
  if (rows.length) await admin!.from("reminders_sent").upsert(rows, { onConflict: "key", ignoreDuplicates: true });
}

/** When an analysis has an exam date, add it to the exam timetable (09:00 Cairo by default). */
export async function addExamFromAnalysis(uid: string, analysisId: string, subject: string, examDate: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(examDate)) return;
  const { fromCairo } = await import("./reminders.js");
  await admin!.from("exams").insert({ user_id: uid, subject, exam_at: fromCairo(examDate, "09:00").toISOString(), analysis_id: analysisId });
}

export async function emailProfile(uid: string): Promise<ProfileRow | null> {
  const { data } = await admin!.from("profiles").select("id,email,full_name,lang,email_lectures,email_exams,email_daily,email_weekly").eq("id", uid).maybeSingle();
  return (data as ProfileRow) ?? null;
}
export async function setEmailPrefs(uid: string, on: boolean) {
  await admin!.from("profiles").update({ email_lectures: on, email_exams: on, email_daily: on, email_weekly: on }).eq("id", uid);
}
/** Insert a once-only key; false if it already existed. */
export async function claimOnce(key: string, uid: string) {
  const { error } = await admin!.from("reminders_sent").insert({ key, user_id: uid });
  return !error;
}

/* Podcast audio cache in Storage (uploads/cache/podcast/<key>.mp3) — service role only. */
/**
 * Podcast audio lives in Storage and is handed to the browser as a signed URL — a 5-minute WAV
 * is ~14 MB, far above Vercel's ~4.5 MB response limit, so it must never stream through the function.
 */
export async function cachedPodcastUrl(key: string): Promise<string | null> {
  for (const ext of ["mp3", "wav"]) {
    const { data } = await admin!.storage.from("uploads").createSignedUrl(`cache/podcast/${key}.${ext}`, 7 * 86_400);
    if (data?.signedUrl) {
      const head = await fetch(data.signedUrl, { method: "HEAD" }).catch(() => null);
      if (head?.ok) return data.signedUrl;
    }
  }
  return null;
}
export async function storePodcast(key: string, audio: { buf: Buffer; mime: string; ext: string }): Promise<string> {
  const path = `cache/podcast/${key}.${audio.ext}`;
  const { error } = await admin!.storage.from("uploads").upload(path, audio.buf, { contentType: audio.mime, upsert: true });
  if (error) throw error;
  const { data } = await admin!.storage.from("uploads").createSignedUrl(path, 7 * 86_400);
  if (!data?.signedUrl) throw new Error("sign_failed");
  return data.signedUrl;
}

/** Recipients for an admin announcement. Students who turned off all emails are skipped. */
export async function announcementRecipients(audience: "all" | "paid" | "free") {
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += 1000) {
    let q = admin!.from("profiles").select("id,email,full_name,lang,email_lectures,email_exams,email_daily,email_weekly,paid_until,status").not("email", "is", null).eq("status", "active").range(from, from + 999);
    if (audience === "paid") q = q.gt("paid_until", new Date().toISOString());
    const { data, error } = await q;
    if (error) throw error;
    rows.push(...((data as Record<string, unknown>[]) ?? []));
    if (!data || data.length < 1000) break;
  }
  const now = Date.now();
  return rows.filter((r) => (r.email_lectures || r.email_exams || r.email_daily || r.email_weekly) && (audience !== "free" || !r.paid_until || Date.parse(r.paid_until as string) <= now));
}

/* ───────── «ارفع المادة كاملة» book jobs ───────── */
export interface BookJob {
  id: string;
  user_id: string;
  path: string;
  name: string;
  pages: number;
  parts: Part[];
  lang: string;
  topic_names: string[];
  analysis_id: string | null;
  status: "running" | "done" | "failed" | "cancelled";
  result: unknown;
  created_at: string;
}
export async function downloadOwn(uid: string, path: string, maxBytes: number): Promise<Buffer> {
  if (!path.startsWith(`${uid}/`) || path.includes("..")) throw new Error("forbidden_path");
  const { data, error } = await admin!.storage.from("uploads").download(path);
  if (error || !data) throw new Error("missing_file");
  const buf = Buffer.from(await data.arrayBuffer());
  if (buf.length > maxBytes) throw new Error("too_large");
  return buf;
}
export async function createBookJob(id: string, j: Omit<BookJob, "id" | "status" | "result" | "created_at">): Promise<BookJob | null> {
  const { data, error } = await admin!.rpc("start_book_job", {
    p_user: j.user_id, p_job: id, p_payload: j, p_free: FREE.book, p_paid: PAID.book,
  });
  if (error) throw error;
  return data as BookJob | null;
}
/** The same PDF (same bytes) this student already read or is reading: reuse it instead of a new job (no new credit, no new wait). */
export async function findSameBook(uid: string, sourceHash: string): Promise<BookJob | null> {
  const { data, error } = await admin!.from("book_jobs").select("*").eq("user_id", uid).in("status", ["running", "done"])
    .eq("parts->0->>sourceHash", sourceHash).order("updated_at", { ascending: false }).limit(5);
  if (error) return null;
  // A book finished before the «complete chapter notes» prompt is read again (the student asked for more detail).
  return ((data as BookJob[]) ?? []).find((j) => j.status === "running" || String(j.created_at ?? "") >= BOOK_NOTES_V2) ?? null;
}
/** Books read from this date on have the complete chapter notes; older ones are worth one fresh read. */
export const BOOK_NOTES_V2 = "2026-12-14T00:00:00Z";
export async function getBookJob(uid: string, id: string): Promise<BookJob | null> {
  const { data } = await admin!.from("book_jobs").select("*").eq("id", id).eq("user_id", uid).maybeSingle();
  return (data as BookJob) ?? null;
}
export async function saveBookJob(id: string, patch: Partial<BookJob>) {
  const { error } = await admin!.from("book_jobs").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw error;
}
/** Abandoned jobs (> 2 days): delete their source files so nothing outlives its purpose. */
export async function sweepBookJobs(uid?: string) {
  let q = admin!.from("book_jobs").select("id, user_id, path").eq("status", "running").lt("updated_at", new Date(Date.now() - 2 * 86_400_000).toISOString()).limit(200);
  if (uid) q = q.eq("user_id", uid);
  const { data } = await q;
  const rows = (data as { id: string; user_id: string; path: string }[]) ?? [];
  if (!rows.length) return 0;
  await admin!.storage.from("uploads").remove(rows.map((r) => r.path)).catch(() => {});
  // A book abandoned before ANY part was read gave the student nothing: fail it and give the «book» credit
  // back (atomic and once, in SQL). Jobs with finished parts are closed as before.
  for (const r of rows) {
    const { data: refunded, error } = await admin!.rpc("fail_unreadable_book", { p_user: r.user_id, p_job: r.id }).then((x) => x, (e: Error) => ({ data: null, error: e }));
    if (error) console.error("book sweep refund", (error as { message?: string }).message);
    else if (refunded) logActivity(r.user_id, "book_auto_refunded", { job: r.id });
  }
  await admin!.from("book_jobs").update({ status: "cancelled" }).in("id", rows.map((r) => r.id)).eq("status", "running");
  return rows.length;
}

/**
 * Every row a query matches, not just the first 1000: Supabase (PostgREST) caps each response at
 * 1000 rows whatever .limit() asks for, so read page by page up to `max`. The query must be ordered.
 */
export async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>, max = 20000): Promise<{ data: T[]; error: unknown }> {
  const out: T[] = [];
  for (let from = 0; from < max; from += 1000) {
    const { data, error } = await page(from, Math.min(from + 1000, max) - 1);
    if (error) return { data: out, error };
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) break;
  }
  return { data: out, error: null };
}
