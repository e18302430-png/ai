import { createHash, randomInt, randomUUID } from "node:crypto";
import { isPhoneAlias, normalizeEgyptPhone, phoneAlias } from "./phoneLogin.js";
import { coalesce } from "./coalesce.js";
import { careReply } from "./agent/care.js";
import express from "express";
import cors from "cors";
import multer from "multer";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { AnalyzeMeta, Generation, type AnalysisResult, type BookMerge, type BookSummary } from "./schemas.js";
import { aiProvider, analyze, checkRecall, generalLabel, generalLearn, trialLesson, generalQuiz, freeAnswer, mergeBook, SHARIA_RE, gradeAnswer, generateQBank, generateLevel, lectureNotes, scanNotes, summarizeBook, tutorAnswer, solveQuestions, AnalysisError, isMockMode, memory, type UploadedFile } from "./engine.js";
import { plainStore, supabaseMemory } from "./agent/memory.js";
import * as progress from "./jobProgress.js";
import { jobMetrics, type JobRow, type QueueRow, type StageRow } from "./agent/jobMetrics.js";
import type { OnStage } from "./jobProgress.js";
import * as brain from "./agent/materialBrain.js";
import { askedOn, forgetPack, getPack, packToBoard, STUDY_TOPICS, studied, studyNext } from "./agent/brainStudy.js";
import { chapterRecall, editionParts, fingerprintPages, relocatedChapters, extractPages, pdfPageCount, planParts } from "./books.js";
import { geminiAudioMime, geminiConfigured, geminiHasQuota, geminiModel, geminiStrongLeft, geminiPing, lastAi, setAiListener, spentModels } from "./ai-gemini.js";
import { mockTranscript, sttConfigured, transcribe, SttError, type Transcript } from "./stt.js";
import type { Mode } from "./langmode.js";
import { podcastChars, podcastKey, synthesize, synthesizeTeacher, ttsConfigured, ttsProvider } from "./tts.js";
import * as bank from "./bank.js";
import { DRIVE_PAPERS_2026, driveFileId, fetchDrivePdf } from "./knowledge/drivePapers.js";
import { countToday, insights, PROBLEMS, recordEvent } from "./agent/insights.js";
import { fitHistory } from "./agent/fitHistory.js";
import type { Via } from "./agent/ladder.js";
import { online, touchPresence } from "./agent/presence.js";
import { placeKeys } from "./social.js";
import * as quota from "./quota.js";
import * as guard from "./guard.js";
import * as trial from "./tryLesson.js";
import * as cloud from "./cloud.js";
import * as challenges from "./challenges.js";
import * as parent from "./parent.js";
import { auditReferrals } from "./agent/referralAudit.js";
import * as proofs from "./proof.js";
import * as suggestions from "./suggestions.js";
import * as learning from "./learning.js";
import { tutorContext } from "./tutor.js";
import { claudeCreditStatus } from "./claudeCredit.js";
import { academicTurn, stageFromPlace } from "./agent/orchestrator.js";
import { polishArabic } from "./arabicGuard.js";
import { alias, moderate, roomKey } from "./room.js";
import * as roomDb from "./roomDb.js";
import * as ops from "./agent/ops.js";
import * as roomDaily from "./agent/roomDaily.js";
import { installAiShared, probeAi, probeChain, refreshAiShared } from "./aiShared.js";
import * as aiQueue from "./agent/aiQueue.js";
import { gateStatus, lineNote } from "./agent/aiGate.js";
import * as analysisQueue from "./agent/analysisQueue.js";
import { cacheable, cacheGet, cacheKey, cachePut, forgetBrain, normQ } from "./agent/aiCache.js";
import * as shared from "./agent/sharedAnalysis.js";

// «🧠 ذاكرة توقّع»: files already read and questions already solved are never paid for twice.
if (cloud.cloudMode) memory.store = supabaseMemory;
if (cloud.cloudMode) progress.progressStore.store = plainStore;
import { conversationFor, history as convHistory } from "./agent/store.js";
import { sendWeeklyDigests } from "./agent/weekly.js";
import { appealTicket } from "./agent/ticketSla.js";
import { studentStory } from "./agent/studentStory.js";
import { pushPublicKey, pushStudent, subscribePush, unsubscribePush, validSub } from "./agent/push.js";
import { countAi, setAiCountSink } from "./aiCount.js";
import { aiCapacity } from "./agent/aiUsage.js";
import * as reviews from "./agent/reviews.js";
import { accountChanged, adminIntent, adminOfChat, adminReply, analysisRefunded, answerTicket, broadcastTelegram, finishTicketReply, markTicketSeen, studentFollowUp, studentRead, studentResolve, paymentReceived, pendingTicketReply, startTicketReply, tellAdmins, tellStudentEverywhere, TICKET_BUTTON, TICKET_SOLVED, askTicketSolved, ticketAnswered, ticketReceived, messageStudent, askQuoteConsent, studentQuoteAnswer } from "./agent/notify.js";
import { staff } from "./agent/staffHealth.js";
import { adminChats, adminStats, alertNewPayment, automation, dailyAdminReport, expiryReminders, weeklyImprovement, handleAdminCallback, tellPaymentResult, tellStudent } from "./agent/automation.js";
import { hashCode, newLinkCode, parseWebhook, probeMeta, verifySignature, waConfigured, waPublicNumber } from "./agent/whatsapp.js";
import { handleInbound, tgDeps, waDeps } from "./agent/waHandler.js";
import { sendMornings } from "./agent/tgMorning.js";
import { answerCallback, botUsername, parseUpdate, sendTelegram, sendTyping, setupWebhook, tgConfigured, verifyTgSecret, webhookInfo } from "./agent/telegram.js";
import { probeWahaSession, resolveWahaWebhook, sendWahaWhatsApp, verifyWahaSignature, wahaConfigured, wahaPublicNumber } from "./agent/waha.js";
import * as team from "./agent/team.js";
import { cairoDay, cairoMidnight, inExamBlackout, type Kind } from "./limits.js";
import { chainStatus, testChain, visionConfigured } from "./ai-chain.js";
import { shrinkToFit } from "./shrink.js";
import { budgetLeft, safely, uploadErrorCode, withBudget } from "./budget.js";
import { createIntention, paymobConfigured, planPrice, readTransaction, verifyHmac, type PlanCode } from "./paymob.js";
import { announcementEmail, computeDue, emailToTelegram, lastBatchError, lastEmailError, noticeEmail, sendBatch, sendEmail, testEmail, unsubscribeUrl, verifyUnsubscribe, welcomeEmail, type NoticeKind, type ProfileRow } from "./reminders.js";

/**
 * One Express app, two modes:
 *  - local (no Supabase env): device-id quota, multipart uploads, JSON-file storage. Demo & tests.
 *  - cloud (SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY): Google user via Bearer token, per-user quota
 *    in Postgres, files uploaded by the browser to Supabase Storage. Runs as a Vercel function.
 */

const MAX_FILES = 20;
const MAX_FILE_MB = 10;
const MAX_TOTAL_MB = 22; // ×4/3 for base64 stays under the API's 32 MB request limit
const MAX_RAW_MB = 80; // what an analysis may download before heavy PDFs are shrunk to text
const ALLOWED = /^(application\/pdf|image\/(jpeg|png|webp)|text\/plain)$/;
const SCANS_PER_HOUR = Number(process.env.SCANS_PER_HOUR || 6);

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", process.env.VERCEL || process.env.TRUST_PROXY === "1" ? 1 : false);
app.use(
  cors({
    // Web platform is same-origin; these are for the Android app (Capacitor) and local dev.
    // Off Vercel (local dev), any http://localhost port is allowed too so `npm run dev` just works.
    origin: [
      ...(process.env.CORS_ORIGINS || "https://localhost,capacitor://localhost").split(",").map((s) => s.trim()),
      ...(process.env.VERCEL || process.env.NODE_ENV === "production" ? [] : [/^http:\/\/localhost:\d+$/]),
    ],
    allowedHeaders: ["content-type", "authorization", "x-device-id", "x-visitor-id"],
    exposedHeaders: ["x-file-name"],
  }),
);

// When the request arrived: every charged AI call is budgeted from here (see budget.ts).
app.use((_req, res, next) => {
  res.locals.t0 ??= Date.now();
  next();
});
/** Time left for this request's paid work before Vercel's 300 s kill. */
const left = (res: express.Response) => budgetLeft(res.locals.t0 as number | undefined);

// Before any AI call: which providers other instances found dead, and which chat model is fastest (throttled).
app.use("/api", (_req, _res, next) => { refreshAiShared().catch(() => {}).finally(() => next()); });

class UnsupportedType extends Error {}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_MB * 1024 * 1024, files: MAX_FILES, fields: 10, fieldSize: 64 * 1024 },
  fileFilter: (_req, file, cb) => (ALLOWED.test(file.mimetype) ? cb(null, true) : cb(new UnsupportedType(file.mimetype))),
});
const json = express.json({ limit: "200kb" });

/** Recorded lectures: WhatsApp voice notes (ogg/opus), browser recordings (webm), phone recorders (m4a/mp3/wav). */
const AUDIO = /^(audio\/(webm|ogg|opus|mpeg|mp3|mp4|m4a|x-m4a|aac|wav|x-wav|wave|flac|amr|3gpp)|video\/(webm|mp4))$/;
const MAX_AUDIO_MB = 25; // the STT providers' per-file limit — longer lectures are split on the device
const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_AUDIO_MB * 1024 * 1024, files: 1, fields: 4, fieldSize: 16 * 1024 },
  fileFilter: (_req, file, cb) => (AUDIO.test(file.mimetype.split(";")[0]) ? cb(null, true) : cb(new UnsupportedType(file.mimetype))),
});
/** Output language mode from a request field (Arabic by default). */
const modeOf = (v: unknown): Mode => (v === "en" || v === "mixed" ? v : "ar");

const deviceOf = (req: express.Request) => {
  const id = String(req.header("x-device-id") || "");
  return /^[A-Za-z0-9-]{8,64}$/.test(id) ? id : null;
};
const ipOf = (req: express.Request) => req.ip || req.socket.remoteAddress || "unknown";

/** Who is calling: Google user (cloud) or device (local). Sends the error response itself when null. */
async function identify(req: express.Request, res: express.Response, opts: { needProfile?: boolean } = {}) {
  if (cloud.cloudMode) {
    const user = await cloud.userFrom(req);
    if (!user) {
      res.status(401).json({ error: "unauthorized" });
      return null;
    }
    const p = await cloud.profileOf(user.id);
    if (p?.status === "suspended") {
      res.status(403).json({ error: "suspended", reason: p.suspended_reason ?? null });
      return null;
    }
    // Onboarding saves the track (the phone is optional now), so either one marks a finished profile.
    if (opts.needProfile && !p?.whatsapp && !p?.track) {
      res.status(403).json({ error: "need_profile" });
      return null;
    }
    // One account = one student: at most max_devices devices (admins are exempt).
    if (p?.role !== "admin" && (await cloud.touchDevice(user.id, deviceOf(req) || `nohdr:${createHash("sha256").update(String(req.header("user-agent") || "")).digest("hex").slice(0, 16)}`, ipOf(req), String(req.header("user-agent") || ""), p?.max_devices ?? 2)) === "limit") {
      res.status(403).json({ error: "device_limit" });
      return null;
    }
    return { id: user.id, kind: "user" as const };
  }
  const device = deviceOf(req);
  if (!device) {
    res.status(400).json({ error: "missing_device" });
    return null;
  }
  return { id: device, kind: "device" as const };
}

installAiShared();
// Persist the last real AI outcome (throttled) so /api/health shows it across serverless instances.
let aiWrittenAt = 0;
// «⚡ سعة الذكاء الاصطناعي»: every answer / failure, per provider per Cairo day (0035; silently off before it runs).
setAiCountSink((provider, ok) => {
  if (cloud.cloudMode) void cloud.admin!.rpc("ai_usage_bump", { p_provider: provider, p_ok: ok }).then(() => {}, () => {});
});
setAiListener((o) => {
  countAi("gemini", o.ok);
  if (!cloud.cloudMode || (o.ok && Date.now() - aiWrittenAt < 60_000)) return;
  aiWrittenAt = Date.now();
  void cloud.admin!.from("app_meta").upsert({ key: "last_ai", value: JSON.stringify(o), updated_at: o.at }).then(() => {}, () => {});
});
async function storedLastAi() {
  if (lastAi || !cloud.cloudMode) return lastAi;
  const { data } = await cloud.admin!.from("app_meta").select("value").eq("key", "last_ai").maybeSingle();
  try {
    return data ? JSON.parse((data as { value: string }).value) : null;
  } catch {
    return null;
  }
}
async function storedProbe() {
  if (!cloud.cloudMode) return null;
  const { data } = await cloud.admin!.from("app_meta").select("value").eq("key", "ai_probe").maybeSingle();
  try {
    return data ? JSON.parse((data as { value: string }).value) : null;
  } catch {
    return null;
  }
}
async function storedMeta(key: string) {
  if (!cloud.cloudMode) return null;
  const { data } = await cloud.admin!.from("app_meta").select("value").eq("key", key).maybeSingle();
  try { return data ? JSON.parse((data as { value: string }).value) : null; } catch { return null; }
}
let schemaCache: { v: string | null; at: number } = { v: null, at: 0 };
/** Highest migration applied (app_meta marker set by each SQL snippet from 0014 on). */
async function schemaVersion(): Promise<string | null> {
  if (!cloud.cloudMode) return null;
  if (Date.now() - schemaCache.at < 60_000) return schemaCache.v;
  const { data, error } = await cloud.admin!.from("app_meta").select("value").eq("key", "schema_version").maybeSingle();
  schemaCache = { v: error ? "<14" : ((data as { value: string } | null)?.value ?? "<14"), at: Date.now() };
  return schemaCache.v;
}
app.get("/api/health", async (_req, res) => {
  // Which services are connected — shown on the admin «حالة الربط» checklist. Booleans only, never values.
  // The three reads are independent: in parallel, not one after another.
  const [schema, last_ai, ai_probe, chain_probe] = await Promise.all([schemaVersion(), storedLastAi(), storedProbe(), storedMeta("chain_probe")]);
  res.json({
    ok: true,
    version: (process.env.VERCEL_GIT_COMMIT_SHA || process.env.BUILD_SHA || "dev").slice(0, 7),
    schema,
    last_ai,
    ai_probe,
    chain_probe, // hourly test of every free provider: names, ok and ms only (never keys)
    mock: isMockMode(),
    cloud: cloud.cloudMode,
    services: {
      supabase: cloud.cloudMode,
      claude: !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN),
      claude_credit: claudeCreditStatus(), // «💳 رصيد Claude خلص»: resting after «no credit» on this instance (no amounts)
      ai: aiProvider(),
      ai_models: geminiConfigured() ? { smart: geminiModel("smart"), fast: geminiModel("fast"), chat: geminiModel("chat") } : undefined,
      email: !!process.env.RESEND_API_KEY,
      cron: !!process.env.CRON_SECRET,
      stt: sttConfigured(),
      voice: ttsConfigured(),
      voice_provider: ttsProvider(),
      paymob: paymobConfigured(),
      // The backup AI chain: names and whether each is resting right now (never keys).
      gemini_spent_today: spentModels(), // models whose free daily quota is used up (reset 08:00 UTC ≈ 10:00 Cairo)
      free_vision: visionConfigured(),
      ai_chain: chainStatus().map((p) => ({ name: p.label, model: p.model, paid: p.paid, resting: p.resting, restSeconds: p.restSeconds, lastError: p.lastError, health: p.health })),
    },
  });
});

// ---- Instant payment (Paymob) -------------------------------------------------------------
const publicOrigin = (req: express.Request) => {
  const host = String(req.header("x-forwarded-host") || req.header("host") || "");
  const proto = String(req.header("x-forwarded-proto") || (host.startsWith("localhost") ? "http" : "https")).split(",")[0];
  return process.env.PUBLIC_API_URL?.replace(/\/+$/, "") || `${proto}://${host}`;
};
app.post("/api/pay/paymob", express.json({ limit: "4kb" }), async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    if (!cloud.cloudMode || !paymobConfigured()) return res.status(503).json({ error: "paymob_unavailable" });
    // In-memory limit is per serverless instance; the Postgres one holds across all of them (fails open before 0025).
    if (!guard.allow(`paymob:${who.id}`, 6) || !(await cloud.rateHit(`paymob:${who.id}`, 3600, 12))) return res.status(429).json({ error: "rate_limited" });
    const code = (["exam_pass", "monthly", "all"] as const).find((c) => c === req.body?.plan) as PlanCode | undefined;
    if (!code) return res.status(400).json({ error: "bad_plan" });
    const egp = planPrice(code);
    const prof = (await cloud.admin!.from("profiles").select("full_name,email,whatsapp").eq("id", who.id).maybeSingle()).data as { full_name: string | null; email: string | null; whatsapp: string | null } | null;
    const { data: pay, error } = await cloud.admin!.from("payments")
      .insert({ user_id: who.id, plan_code: code, amount_egp: egp, method: "paymob", sender_phone: prof?.whatsapp ?? null })
      .select("id").single();
    if (error || !pay) return res.status(503).json({ error: "paymob_unavailable" });
    // The web app is served from the same origin as the API (the Android shell has no public origin).
    const appOrigin = (process.env.APP_URL || publicOrigin(req)).replace(/\/+$/, "");
    try {
      const { url } = await createIntention({
        paymentId: (pay as { id: string }).id, code, egp, name: prof?.full_name ?? "", email: prof?.email ?? "", phone: prof?.whatsapp ?? null,
        notificationUrl: `${publicOrigin(req)}/api/pay/paymob/webhook`, redirectionUrl: `${appOrigin}/?paid=paymob`,
      });
      res.json({ url, amount: egp });
    } catch (e) {
      // Don't leave a pending row that blocks the manual form.
      await cloud.admin!.from("payments").delete().eq("id", (pay as { id: string }).id).eq("status", "pending");
      console.error("paymob intention failed", (e as Error).message);
      res.status(502).json({ error: "paymob_failed" });
    }
  } catch (e) {
    next(e);
  }
});
// Paymob's server-to-server result. Only a valid HMAC can activate anything.
app.post("/api/pay/paymob/webhook", express.json({ limit: "256kb" }), async (req, res) => {
  const obj = (req.body?.obj ?? null) as Record<string, unknown> | null;
  if (!obj || req.body?.type !== "TRANSACTION") return res.status(200).json({ ok: true, ignored: true });
  if (!verifyHmac(obj, req.query.hmac)) return res.status(401).json({ error: "bad_hmac" });
  const t = readTransaction(obj);
  if (!t.paid || !t.paymentId || !cloud.cloudMode) return res.json({ ok: true });
  // A signed transaction without its own id can't be tied to one payment: never approve with it.
  if (!t.txn.trim()) {
    console.error("paymob: PAID transaction without an id — NOT activated, review it by hand", t.paymentId);
    return res.json({ ok: true, ignored: true });
  }
  try {
    // The payment id isn't covered by the HMAC: a replayed (re-addressed) transaction must not approve a 2nd payment.
    if (await cloud.paymobTxnUsed(t.txn, t.paymentId)) {
      console.warn("paymob: transaction already used for another payment", t.txn);
      return res.json({ ok: true, ignored: true });
    }
    const { data: uid, error } = await cloud.admin!.rpc("paymob_approve", { p_id: t.paymentId, p_txn: t.txn, p_amount_cents: t.cents });
    if (error) {
      console.error("paymob approve failed", error.message);
      return res.status(500).json({ error: "retry" }); // Paymob retries.
    }
    if (uid) void tellPaymentResult(String(uid), true).catch(() => {});
    res.json({ ok: true });
  } catch (e) {
    console.error("paymob webhook", (e as Error).message);
    res.status(500).json({ error: "retry" }); // Paymob retries.
  }
});

app.get("/api/quota", async (req, res, next) => {
  try {
    const who = await identify(req, res);
    if (!who) return;
    // The student's own stuck job (killed function) is refunded the moment the app asks — no waiting for the cron.
    if (cloud.cloudMode) await cloud.sweepStuckJobs(6 * 60_000, who.id).catch(() => {});
    res.json(cloud.cloudMode ? await cloud.quotaStatus(who.id) : quota.status(who.id));
  } catch (e) {
    next(e);
  }
});

/* ───────────────────────── analyze ───────────────────────── */

const CloudAnalyzeBody = z.object({
  meta: AnalyzeMeta,
  files: z.array(z.object({ path: z.string().max(300), mimetype: z.string().max(60), name: z.string().max(200) })).max(MAX_FILES),
});

function errorStatus(err: AnalysisError) {
  return err.code === "rate_limited" ? 503 : err.code === "upstream" ? 502 : 422;
}

async function runAndRespond(
  res: express.Response,
  req: express.Request,
  ownerId: string,
  files: UploadedFile[],
  meta: AnalyzeMeta,
  hooks: {
    charge: () => Promise<boolean> | boolean;
    /** false = the refund itself failed (the job is then left for the sweep to refund). */
    refund: () => Promise<boolean | void> | boolean | void;
    save?: (r: Awaited<ReturnType<typeof analyze>>) => Promise<void>;
    quota: () => unknown;
    finish?: (status: "done" | "failed", error?: string) => Promise<unknown>;
    cancelled?: () => Promise<boolean>;
    /** Tracked jobs: closes a job that ended before any charge (no analyses left, server busy). */
    close?: (code: "quota_exceeded" | "busy" | "ip_limit" | "global_limit") => Promise<unknown>;
    /** Tracked jobs: the charge happened (false = cancelled first → give it back ourselves). */
    markCharged?: () => Promise<boolean>;
    /** Tracked jobs: take the job away from «إلغاء» before saving / refunding (false = cancelled first). */
    claim?: (marker: "saving" | "refunding") => Promise<boolean>;
    onFail?: (err: unknown) => Promise<string | null>;
    reuse?: () => Promise<Awaited<ReturnType<typeof analyze>> | null>;
    share?: (r: Awaited<ReturnType<typeof analyze>>) => Promise<void>;
    /** «⏳ مراحل التحليل الحقيقية»: tracked jobs write their real stage for the waiting app. */
    stage?: OnStage;
  },
  /** When the request arrived: the 280 s budget counts from here, not after sign-in + downloads. */
  startedAt = Date.now(),
) {
  // Signed-in (cloud) students already have per-account quotas in Postgres; the per-IP cap only guards
  // anonymous local mode (it would block a whole campus Wi-Fi or mobile-carrier NAT).
  const slot = guard.acquire(ipOf(req), cloud.cloudMode);
  if ("denied" in slot) {
    await Promise.resolve(hooks.close?.(slot.denied)).catch(() => {});
    return res.status(slot.denied === "busy" ? 503 : 429).json({ error: slot.denied });
  }
  let charged = false;
  const abort = new AbortController();
  // Signed-in students: the result is saved, so a phone that drops the connection (screen lock, network
  // blink) still gets it — keep working and let the app pick it up. Local mode has nowhere to keep it.
  // `res` «close» = the connection really ended (req «close» also fires as soon as the upload body is read
  // on Node ≥ 16, which used to abort every local-mode analysis right after the upload).
  res.on("close", () => {
    if (!res.writableEnded && !hooks.save) abort.abort();
  });
  // Vercel kills the function at 300 s — stop ourselves first so the refund + a clear error always happen.
  let timedOut = false;
  const deadline = setTimeout(() => {
    timedOut = true;
    abort.abort();
  }, Math.max(30_000, Number(process.env.ANALYSIS_BUDGET_MS || 280_000) - (Date.now() - startedAt)));
  // «إلغاء»: the student cancelled from the app → stop spending tokens right away (the cancel endpoint already refunded).
  let cancelled = false;
  const watch = hooks.cancelled ? setInterval(() => {
    void hooks.cancelled!().then((c) => { if (c && !cancelled) { cancelled = true; abort.abort(); } }, () => {});
  }, 4000) : null;
  try {
    // Cancelled while the files were downloading: stop before charging (the cancel gave nothing back).
    if (hooks.cancelled && (await hooks.cancelled().catch(() => false))) {
      cancelled = true;
      throw new Error("cancelled");
    }
    // Charge up-front (atomic in Postgres); refund only failures that happen before tokens are generated.
    charged = await hooks.charge();
    if (!charged) {
      // Close the job now: left «running» it blocked a retry of the same request for 6 minutes (and the old
      // sweep then «refunded» a charge that was never taken — a free analysis per retry).
      await Promise.resolve(hooks.close?.("quota_exceeded")).catch(() => {});
      return res.status(402).json({ error: "quota_exceeded", quota: await hooks.quota() });
    }
    // Cancelled between the check and the charge: the cancel found nothing charged → give it back here.
    if (hooks.markCharged && !(await hooks.markCharged())) {
      await hooks.refund();
      charged = false;
      cancelled = true;
      throw new Error("cancelled");
    }
    // «⚡ المحاضرة مرة واحدة للدفعة»: the same files + the same request were analysed already → reuse it.
    const reused = await hooks.reuse?.().catch(() => null) ?? null;
    const result = reused ?? await analyze(files, meta, abort.signal, { onStage: hooks.stage });
    if (meta.request_id) result.id = meta.request_id;
    if (reused) console.info("analyze: reused a batch-mate's identical analysis (no AI call)");
    if (hooks.cancelled && (cancelled || (await hooks.cancelled().catch(() => false)))) {
      cancelled = true;
      throw new Error("cancelled");
    }
    // A cancel landing right now would refund an analysis we are about to save: claim the job first.
    if (hooks.claim && !(await hooks.claim("saving"))) {
      cancelled = true;
      throw new Error("cancelled");
    }
    await hooks.save?.(result);
    // A partial reading (some photos couldn't be read today) is free and never shared as the batch's analysis.
    if (result.readNote && charged) { await Promise.resolve(hooks.refund()).catch(() => {}); charged = false; }
    if (!reused && !result.readNote) await hooks.share?.(result).catch(() => {});
    await Promise.resolve(hooks.finish?.("done")).catch((e) => console.error("analysis finish failed", (e as Error)?.message));
    hooks.stage?.({ stage: "done" });
    res.json({ result, quota: await hooks.quota() });
  } catch (err) {
    // The student got nothing back → never keep the charge (a free user would lose their only analysis).
    if (cancelled) {
      charged = false; // refunded once by /api/analyze/cancel
      if (!res.writableEnded) res.status(409).json({ error: "cancelled" });
      return;
    }
    let refundFailed = false;
    if (charged) {
      // A cancel that landed meanwhile already refunded it: never twice.
      if (hooks.claim && !(await hooks.claim("refunding").catch(() => true))) {
        charged = false;
        if (!res.writableEnded) res.status(409).json({ error: "cancelled" });
        return;
      }
      refundFailed = (await hooks.refund()) === false;
      charged = false;
    }
    // «⏳ طابور التحليل»: a busy-AI failure can be saved and retried later instead of lost.
    // A slow AI that ran out of time is queued too (a retry later usually works), not a dead-end «try again».
    // (Not when the refund failed: the job stays «running» so the sweep refunds it, and the queue would charge again.)
    const alt = hooks.onFail && !refundFailed ? await hooks.onFail(timedOut ? new AnalysisError("upstream", "timeout") : err).catch(() => null) : null;
    hooks.stage?.({ stage: alt === "queued" ? "queued" : "failed" });
    // Keep the real reason next to the code («internal: …») so the admin's «مشاكل الطلاب» says what broke.
    if (!refundFailed) await Promise.resolve(hooks.finish?.("failed", err instanceof AnalysisError ? `${err.code}: ${err.message}`.slice(0, 200) : timedOut ? "timeout" : `internal: ${(err as Error)?.message ?? err}`.slice(0, 200))).catch((e) => console.error("analysis finish failed", (e as Error)?.message));
    if (alt && !res.writableEnded) return res.status(503).json({ error: alt });
    if (timedOut && !res.writableEnded) return res.status(504).json({ error: "timeout" });
    if (res.writableEnded || abort.signal.aborted) return;
    if (err instanceof AnalysisError) return res.status(errorStatus(err)).json({ error: err.code });
    console.error(err);
    res.status(500).json({ error: "internal" });
  } finally {
    clearTimeout(deadline);
    if (watch) clearInterval(watch);
    slot.release(!charged);
  }
}

app.post("/api/analyze", async (req, res, next) => {
  const startedAt = Date.now();
  try {
    if (cloud.cloudMode) {
      json(req, res, safely(next, async (err?: unknown) => {
        if (err) return next(err);
        const who = await identify(req, res, { needProfile: true });
        if (!who) return;
        const parsed = CloudAnalyzeBody.safeParse(req.body);
        if (!parsed.success || parsed.data.meta.files.length !== parsed.data.files.length) return res.status(400).json({ error: "bad_meta" });
        const { files: refs } = parsed.data;
        let meta = parsed.data.meta;
        if (refs.length === 0 && meta.hints.trim().length < 40) return res.status(400).json({ error: "no_material" });
        // Idempotent: a retried request gets the saved result, or 409 while it's still running — never a 2nd charge.
        const jobId = meta.request_id;
        let tracked = false;
        if (jobId) {
          const saved = await cloud.loadAnalysis(who.id, jobId);
          if (saved) return res.json({ result: saved, quota: await cloud.quotaStatus(who.id) });
          const js = await cloud.startJob(who.id, jobId);
          if (js === "running") return res.status(409).json({ error: "running" });
          tracked = js === "started";
          if (tracked) progress.setStage(jobId, who.id, { stage: "received" });
        }
        let files: UploadedFile[];
        try {
          // Download up to 80 MB, then shrink heavy PDFs to their text so the set fits what the AI reads.
          const shrunk = await shrinkToFit(await cloud.fetchUploads(who.id, refs, MAX_RAW_MB * 1024 * 1024), MAX_TOTAL_MB * 1024 * 1024);
          files = shrunk.files;
          if (shrunk.converted) console.info(`analyze: ${shrunk.converted} heavy PDF(s) read as text to fit`);
        } catch (e) {
          await cloud.removeUploads(who.id, refs.filter((r) => r.path.startsWith(`${who.id}/`))).catch(() => {});
          const code = (e as Error).message;
          const known = ["too_large", "unsupported_type", "missing_file", "no_material", "unreadable"].includes(code);
          if (tracked) await cloud.finishJob(jobId!, "failed", known ? code : `upload_fetch: ${code}`.slice(0, 200));
          await ops.onProblem(who.id, known ? code : "upload_fetch", appUrlOf(req), "analysis_failed").catch((x) => console.error("onProblem", (x as Error)?.message));
          return res.status(code === "too_large" ? 413 : code === "unsupported_type" ? 415 : 400).json({ error: uploadErrorCode(e) });
        }
        // «📚 شارك مع دفعتك»: the student's own past exams go to the bank for admin review (in parallel).
        const own = files.map((f, i) => ({ f, info: meta.files[i] })).filter((x) => x.info?.kind === "past_exam");
        const shareP = meta.share_exams && own.length
          ? bank.shareFromAnalysis(who.id, meta, own.map((x) => ({ buffer: x.f.buffer, mimetype: x.f.mimetype, label: x.info.label })))
            .then(async (n) => {
              if (!n) return;
              const p = await cloud.emailProfile(who.id).catch(() => null);
              await tellAdmins({ subject: `📚 ${n} امتحان جديد لبنك الدفعة`, text: `📚 ${p?.full_name || "طالب"} شارك ${n} ${n === 1 ? "امتحان" : "امتحانات"} «${meta.subject}»${meta.teacher ? ` — ${meta.teacher}` : ""} مع الدفعة.\nراجعهم من لوحة الإدارة ← بنك الامتحانات: الموافقة بتفيد الدفعة كلها وبتدّي الطالب تحليل هدية.`, appUrl: "/" });
            })
            .catch((e: Error) => console.error("share exams", e.message))
          : Promise.resolve();
        // «🔎 بحث الدفعة»: the same subject's approved past exams from the batch bank join as evidence.
        const used = await bank.similarExams(
          { level: meta.level, university: meta.university_id, faculty: meta.faculty_id, subject: meta.subject, professor: meta.teacher, skipYears: meta.files.map((f) => /(?:19|20)\d\d/.exec(f.label)?.[0] ?? "").filter(Boolean) },
          { files: Math.min(3, MAX_FILES - files.length), bytes: MAX_TOTAL_MB * 1024 * 1024 - files.reduce((n, f) => n + f.buffer.length, 0) - 1024 * 1024 },
        ).catch((e: Error) => { console.error("bank search", e.message); return null; });
        if (used?.files.length) {
          files = [...files, ...used.files];
          meta = { ...meta, files: [...meta.files, ...used.metas] };
        }
        let queued = false;
        const sKey = shared.shareKey(files, meta);
        try {
          await runAndRespond(res, req, who.id, files, meta, {
            reuse: async () => { const saved = await shared.findShared(sKey); return saved ? shared.adopt(saved, files, meta) : null; },
            share: (r) => shared.shareResult(sKey, r, files),
            charge: () => cloud.consume(who.id, "analysis"),
            refund: () => cloud.refund(who.id, "analysis"),
            save: async (r) => {
              if (used?.used.length) r.bankUsed = used.used;
              await cloud.saveAnalysis(who.id, r, meta.examDate);
              // «🧠 مخ المادة»: keep the files' text as searchable passages (no AI; never fails the analysis).
              await brain.remember(who.id, r.id, files);
            },
            quota: () => cloud.quotaStatus(who.id),
            finish: tracked ? async (status, error) => {
              await cloud.finishJob(jobId!, status, error);
              // «🤖 موظف توقّع»: the student hears what happened and what to do, right now.
              if (status === "failed" && error && !queued) await ops.onProblem(who.id, error, appUrlOf(req), "analysis_failed");
            } : undefined,
            cancelled: tracked ? () => cloud.jobCancelled(jobId!) : undefined,
            markCharged: tracked ? () => cloud.markCharged(jobId!) : undefined,
            close: tracked ? (code) => cloud.finishJob(jobId!, "failed", code) : undefined,
            claim: tracked ? (m) => cloud.claimJob(jobId!, m) : undefined,
            stage: tracked ? progress.stageWriter(jobId, who.id) : undefined,
            onFail: async (err) => {
              if (!tracked || !(err instanceof AnalysisError) || !analysisQueue.QUEUEABLE.has(err.code)) return null;
              queued = await analysisQueue.enqueue(who.id, jobId!, refs, parsed.data.meta, appUrlOf(req), `${err.code}: ${err.message}`);
              return queued ? "queued" : null;
            },
          }, startedAt);
        } finally {
          await shareP;
          // Files are never kept — except while a queued analysis waits for its retry (deleted when it ends).
          if (!queued) await cloud.removeUploads(who.id, refs).catch((e) => console.error("cleanup failed", e));
        }
      }));
      return;
    }

    // Local mode: multipart upload.
    const who = await identify(req, res);
    if (!who) return;
    const len = Number(req.header("content-length") || 0);
    if (len > (MAX_TOTAL_MB + 1) * 1024 * 1024) return res.status(413).json({ error: "too_large" });
    if (!quota.canAnalyze(who.id)) return res.status(402).json({ error: "quota_exceeded", quota: quota.status(who.id) });
    upload.array("files", MAX_FILES)(req, res, safely(next, async (err?: unknown) => {
      if (err) return next(err);
      let meta: AnalyzeMeta;
      try {
        meta = AnalyzeMeta.parse(JSON.parse(String(req.body.meta ?? "{}")));
      } catch {
        return res.status(400).json({ error: "bad_meta" });
      }
      const files = (req.files as Express.Multer.File[] | undefined) ?? [];
      if (meta.files.length !== files.length) return res.status(400).json({ error: "bad_meta" });
      if (files.length === 0 && meta.hints.trim().length < 40) return res.status(400).json({ error: "no_material" });
      if (files.reduce((a, f) => a + f.size, 0) > MAX_TOTAL_MB * 1024 * 1024) return res.status(413).json({ error: "too_large" });
      await runAndRespond(res, req, who.id, files, meta, {
        charge: () => quota.consume(who.id, "analysis"),
        refund: () => quota.refund(who.id, "analysis"),
        quota: () => quota.status(who.id),
      });
    }));
  } catch (e) {
    next(e);
  }
});

/* ───────────────────────── «صوّرها وخلاص» scan ───────────────────────── */

app.post("/api/scan", async (req, res, next) => {
  const handle = async (who: { id: string }, files: UploadedFile[], lang: Mode, cleanup: () => Promise<void>) => {
    let charged = false;
    try {
      if (inExamBlackout()) return res.status(423).json({ error: "exam_blackout" });
      if (!guard.allow(`scan:${who.id}`, SCANS_PER_HOUR) || !guard.allow(`scanip:${ipOf(req)}`, SCANS_PER_HOUR * 2)) return res.status(429).json({ error: "rate_limited" });
      if (files.length === 0) return res.status(400).json({ error: "no_material" });
      charged = cloud.cloudMode ? await cloud.consume(who.id, "scan") : quota.consume(who.id, "scan");
      if (!charged) return res.status(402).json({ error: "quota_exceeded" });
      const notes = await withBudget(scanNotes(files, lang), left(res));
      res.json({ notes });
    } catch (err) {
      if (charged) await (cloud.cloudMode ? cloud.refund(who.id, "scan") : quota.refund(who.id, "scan"));
      if (err instanceof AnalysisError) return res.status(errorStatus(err)).json({ error: err.code });
      next(err);
    } finally {
      await cleanup().catch(() => {});
    }
  };
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    if (cloud.cloudMode) {
      json(req, res, safely(next, async (err?: unknown) => {
        if (err) return next(err);
        const body = CloudAnalyzeBody.shape.files.safeParse(req.body?.files);
        const lang = modeOf(req.body?.lang);
        if (!body.success || body.data.length > 10) return res.status(400).json({ error: "bad_meta" });
        let files: UploadedFile[];
        try {
          files = await cloud.fetchUploads(who.id, body.data, MAX_TOTAL_MB * 1024 * 1024);
        } catch (e) {
          await cloud.removeUploads(who.id, body.data.filter((r) => r.path.startsWith(`${who.id}/`))).catch(() => {});
          return res.status(400).json({ error: uploadErrorCode(e) });
        }
        await handle(who, files, lang, () => cloud.removeUploads(who.id, body.data));
      }));
      return;
    }
    upload.array("files", 10)(req, res, safely(next, async (err?: unknown) => {
      if (err) return next(err);
      const files = (req.files as Express.Multer.File[] | undefined) ?? [];
      await handle(who, files, modeOf(req.body?.lang), async () => {});
    }));
  } catch (e) {
    next(e);
  }
});

/* ───────────────────────── AI tutor («اسأل توقّع») ───────────────────────── */

const TutorBody = z.object({
  analysisId: z.string().max(64),
  context: z.string().max(20_000).optional(), // local mode only (device-stored analysis)
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) })).max(12),
  question: z.string().min(1).max(2000),
  lang: z.enum(["ar", "en", "mixed"]).default("ar"),
  style: z.enum(["explain", "socratic", "feynman", "drill", "podcast", "board"]).default("explain"),
});

app.post("/api/tutor", json, async (req, res, next) => {
  let charged = false;
  let who: { id: string } | null = null;
  try {
    who = await identify(req, res, { needProfile: true });
    if (!who) return;
    const body = TutorBody.safeParse(req.body);
    if (!body.success) return res.status(400).json({ error: "bad_meta" });
    const care = careReply(body.data.question, { followUp: (body.data.history?.length ?? 0) > 0 });
    if (care) {
      if (cloud.cloudMode) cloud.logActivity(who.id, care.kind === "safety" ? "care_safety" : "care_frustrated", {});
      return res.json({ answer: care.text, care: care.kind });
    }
    if (inExamBlackout()) return res.status(423).json({ error: "exam_blackout" });
    if (!guard.allow(`tutor:${who.id}`, 60)) return res.status(429).json({ error: "rate_limited" });
    if (cloud.cloudMode) {
      // «عقل واحد»: the same orchestrator WhatsApp uses — shared guards, quota and conversation history.
      const r = await academicTurn({ uid: who.id, channel: "website", text: body.data.question, analysisId: body.data.analysisId, lang: body.data.lang, style: body.data.style, history: body.data.history });
      if (!r.ok) {
        const st: Record<string, number> = { exam_blackout: 423, rate_limited: 429, quota_exceeded: 402, no_material: 400, choose_course: 400, not_found: 404, ai_error: 502 };
        return res.status(st[r.error] ?? 500).json({ error: r.error === "ai_error" ? (r.message ?? "upstream") : r.error });
      }
      return res.json({ answer: r.reply, conversationId: r.conversationId, quota: await cloud.quotaStatus(who.id), brain: r.brain, sources: r.sources, quiz: r.quiz });
    }
    const context = body.data.context ?? "";
    if (!context) return res.status(400).json({ error: "no_material" });
    let kind: "tutor" | "tutor_daily" = "tutor";
    charged = cloud.cloudMode ? await cloud.consume(who.id, "tutor") : quota.consume(who.id, "tutor");
    if (!charged) {
      // Free users: after the welcome questions, a few free questions per day (FREE.tutor_daily) (paid users have tutor_daily = 0).
      kind = "tutor_daily";
      charged = cloud.cloudMode ? await cloud.consume(who.id, "tutor_daily") : quota.consume(who.id, "tutor_daily");
    }
    if (!charged) return res.status(402).json({ error: "quota_exceeded" });
    res.locals.tutorKind = kind;
    const answer = await tutorAnswer(context, fitHistory(body.data.history), body.data.question, body.data.lang, body.data.style);
    res.json({ answer, quota: cloud.cloudMode ? await cloud.quotaStatus(who.id) : quota.status(who.id) });
  } catch (err) {
    const k = (res.locals.tutorKind as "tutor" | "tutor_daily" | undefined) ?? "tutor";
    if (charged && who) await (cloud.cloudMode ? cloud.refund(who.id, k) : quota.refund(who.id, k));
    if (err instanceof AnalysisError) return res.status(errorStatus(err)).json({ error: err.code });
    next(err);
  }
});

/** «🧠 مخ مادتك»: what the platform holds for one subject — passages of the student's files, and how many
 *  explanations it already remembers (answered again instantly, free). Counts only; nothing personal leaves. */
app.get("/api/brain", async (req, res, next) => {
  try {
    const who = await identify(req, res);
    if (!who) return;
    const id = String(req.query.analysisId ?? "").slice(0, 64);
    if (!cloud.cloudMode || !id) return res.json({ passages: 0, files: [], lessons: 0, answers: 0 });
    const own = await cloud.admin!.from("analyses").select("id").eq("id", id).eq("user_id", who.id).maybeSingle();
    if (!own.data) return res.status(404).json({ error: "not_found" });
    const [chunks, lessons, answers] = await Promise.all([
      cloud.admin!.from("material_chunks").select("file").eq("user_id", who.id).eq("analysis_id", id).limit(400),
      cloud.admin!.from("ai_cache").select("key", { count: "exact", head: true }).like("key", `bl|${normQ(id)}|%`),
      cloud.admin!.from("ai_cache").select("key", { count: "exact", head: true }).like("key", `bq|${normQ(id)}|%`),
    ]);
    const rows = (chunks.data as { file: string }[] | null) ?? [];
    // «🧠 المخ بيذاكر»: which important topics the brain has already studied (lesson + questions kept).
    const a = (await cloud.loadAnalysis(who.id, id).catch(() => null)) as AnalysisResult | null;
    const lang = ["ar", "en", "mixed"].includes(String(req.query.lang)) ? String(req.query.lang) : "ar";
    const max = (await cloud.isPaid(who.id).catch(() => false)) ? STUDY_TOPICS.paid : STUDY_TOPICS.free;
    const state = a ? await studied(a, lang, max).catch(() => []) : [];
    res.json({ passages: rows.length, files: [...new Set(rows.map((r) => r.file).filter(Boolean))].slice(0, 12), lessons: lessons.count ?? 0, answers: answers.count ?? 0, topics: state.map((x) => ({ id: x.topic.id, name: x.topic.name, ready: x.ready })) });
  } catch (e) {
    next(e);
  }
});

/** «🧠 المخ بيذاكر»: one call = the brain studies the next important topic of this material (one AI call, kept
 *  for every student with the same material). Not charged to the student: it is what makes everything after it
 *  free. Paid: the top 8 topics; free: the top 3. */
const BrainStudyBody = z.object({ analysisId: z.string().max(64), lang: z.enum(["ar", "en", "mixed"]).default("ar") });
app.post("/api/brain/study", json, async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    const body = BrainStudyBody.safeParse(req.body);
    if (!body.success) return res.status(400).json({ error: "bad_meta" });
    if (!cloud.cloudMode) return res.json({ studied: null, done: 0, total: 0, topics: [] });
    if (!guard.allow(`brainstudy:${who.id}`, 12)) return res.status(429).json({ error: "rate_limited" });
    const a = (await cloud.loadAnalysis(who.id, body.data.analysisId)) as AnalysisResult | null;
    if (!a) return res.status(404).json({ error: "not_found" });
    const max = (await cloud.isPaid(who.id).catch(() => false)) ? STUDY_TOPICS.paid : STUDY_TOPICS.free;
    const lang = body.data.lang;
    // Kill switch: BRAIN_STUDY=off stops new study calls (already-studied lessons keep working).
    if (process.env.BRAIN_STUDY === "off") {
      const state = await studied(a, lang, max);
      return res.json({ studied: null, done: state.filter((x) => x.ready).length, total: state.length, topics: state.map((x) => ({ id: x.topic.id, name: x.topic.name, ready: x.ready })), paused: true });
    }
    const context = tutorContext(a, await cloud.doctorSaidFor(who.id, a.id).catch(() => []));
    const r = await withBudget(
      studyNext(a, lang, max, (t) => generateLevel({ context, topic: t.name, keyPoints: t.key_points.slice(0, 6), level: a.meta.level, track: a.meta.track, lang, asked: askedOn(a, t) })),
      left(res),
    );
    const state = await studied(a, lang, max);
    res.json({ ...r, topics: state.map((x) => ({ id: x.topic.id, name: x.topic.name, ready: x.ready })) });
  } catch (e) {
    if (e instanceof AnalysisError) return res.status(errorStatus(e)).json({ error: e.code });
    next(e);
  }
});

/** A studied topic's lesson (smart board) + its checked questions, from the brain: zero AI, no quota. */
app.get("/api/brain/lesson", async (req, res, next) => {
  try {
    const who = await identify(req, res);
    if (!who) return;
    if (!cloud.cloudMode) return res.status(404).json({ error: "not_found" });
    const lang = ["ar", "en", "mixed"].includes(String(req.query.lang)) ? String(req.query.lang) : "ar";
    const a = (await cloud.loadAnalysis(who.id, String(req.query.analysisId ?? "").slice(0, 64))) as AnalysisResult | null;
    const t = a?.topics.find((x) => x.id === String(req.query.topicId ?? ""));
    if (!a || !t) return res.status(404).json({ error: "not_found" });
    const pack = await getPack(a, t, lang);
    if (!pack) return res.status(404).json({ error: "not_studied" });
    res.json({ topic: t.name, board: packToBoard(t, pack, lang, askedOn(a, t)), questions: pack.questions, visual: pack.visual });
  } catch (e) {
    next(e);
  }
});

/* ───────────────────────── one conversation, two channels (website + WhatsApp) ───────────────────────── */

/** The student's conversation for a course, from every channel (website + WhatsApp). */
app.get("/api/conversation", async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    if (!cloud.cloudMode) return res.json({ messages: [] });
    const analysisId = String(req.query.analysisId || "").slice(0, 80) || null;
    try {
      const conv = await conversationFor(who.id, analysisId);
      res.json({ conversationId: conv.id, messages: await convHistory(conv, 60) });
    } catch {
      res.json({ messages: [], unavailable: true }); // migration 0014 not run yet → web falls back to its local history
    }
  } catch (e) {
    next(e);
  }
});
app.delete("/api/conversation", async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who || !cloud.cloudMode) return res.json({ ok: true });
    const analysisId = String(req.query.analysisId || "").slice(0, 80);
    let q = cloud.admin!.from("academic_conversations").delete().eq("user_id", who.id);
    q = analysisId ? q.eq("analysis_id", analysisId) : q;
    await q;
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

/** Which WhatsApp transport is live: the official Cloud API (runs on Vercel alone) wins over WAHA when both are set. */
const waProvider = (): "meta" | "waha" => (waConfigured() ? "meta" : "waha");
const waAnyConfigured = () => waConfigured() || wahaConfigured();
const waNumber = () => (waProvider() === "meta" ? waPublicNumber() : wahaPublicNumber());
const siteUrlOf = (req: express.Request) => (process.env.APP_URL || `https://${req.header("host")}`).replace(/\/$/, "");

/** Meta webhook handshake (GET) — echoes hub.challenge only for our verify token. */
app.get("/api/whatsapp/webhook", (req, res) => {
  const ok = req.query["hub.mode"] === "subscribe" && !!process.env.WHATSAPP_VERIFY_TOKEN && req.query["hub.verify_token"] === process.env.WHATSAPP_VERIFY_TOKEN;
  if (!ok) return res.sendStatus(403);
  res.type("text/plain").send(String(req.query["hub.challenge"] ?? ""));
});

/** Meta webhook events (POST): raw body for the signature check; dedup by message id; ack after a short budget. */
app.post("/api/whatsapp/webhook", express.raw({ type: "*/*", limit: "2mb" }), async (req, res) => {
  const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from("");
  if (!verifySignature(raw, req.header("x-hub-signature-256"))) return res.sendStatus(401);
  if (!cloud.cloudMode || !waConfigured()) return res.sendStatus(200);
  let body: unknown;
  try {
    body = JSON.parse(raw.toString("utf8"));
  } catch {
    return res.sendStatus(400);
  }
  const { messages, statuses } = parseWebhook(body);
  const d = waDeps(siteUrlOf(req));
  for (const st of statuses) {
    await cloud.admin!.from("whatsapp_events").insert({ id: `st:${st.id}:${st.status}`, direction: "status", phone: st.recipient, kind: "status", status: st.status, error: st.error ?? null }).then(() => {}, () => {});
  }
  for (const m of messages) {
    try {
      await withBudget(handleInbound(d, m), 25_000);
    } catch (e) {
      console.error("whatsapp inbound failed", (e as Error).message);
    }
  }
  res.sendStatus(200); // Meta retries non-200s; duplicates are dropped by the event id.
});

/** WAHA webhook: HMAC-SHA512 verification, ignore self/group events, deduplicate and reuse the shared academic handler. */
app.post("/api/whatsapp/waha/webhook", express.raw({ type: "*/*", limit: "2mb" }), async (req, res) => {
  const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from("");
  if (!verifyWahaSignature(raw, req.header("x-webhook-hmac"))) return res.sendStatus(401);
  if (!cloud.cloudMode || !wahaConfigured()) return res.sendStatus(503);
  let body: unknown;
  try { body = JSON.parse(raw.toString("utf8")); } catch { return res.sendStatus(400); }
  const { messages, ignored } = await resolveWahaWebhook(body);
  if (ignored && ignored !== "self_message" && ignored !== "unsupported_event") {
    console.info("waha.message", { stage: "ignored", reason: ignored });
  }
  for (const message of messages) {
    // Random per delivery, with no phone, message ID, user ID, or content.
    const trace = globalThis.crypto.randomUUID();
    const started = Date.now();
    let accepted = 0;
    let failed = 0;
    const d = waDeps(siteUrlOf(req), async (to, reply) => {
      try {
        const id = await sendWahaWhatsApp(to, reply);
        accepted += 1;
        return id;
      } catch (error) {
        failed += 1;
        throw error;
      }
    });
    console.info("waha.message", { trace, stage: "received" });
    try {
      const outcome = await withBudget(handleInbound(d, message), 25_000);
      const elapsed = Date.now() - started;
      if (outcome !== "duplicate") await cloud.admin!.from("whatsapp_events").update({
        trace_id: trace, status: outcome, elapsed_ms: elapsed, accepted_count: accepted, failed_count: failed,
      }).eq("id", message.id).eq("direction", "in");
      console.info("waha.message", { trace, stage: "processed", outcome, accepted, failed, ms: elapsed });
    } catch {
      await cloud.admin!.from("whatsapp_events").update({ trace_id: trace, status: "handler_failed_or_timed_out",
        elapsed_ms: Date.now() - started, accepted_count: accepted, failed_count: failed }).eq("id", message.id).eq("direction", "in").is("trace_id", null);
      console.error("waha.message", { trace, stage: "handler_failed_or_timed_out", accepted, failed, ms: Date.now() - started });
    }
  }
  return res.sendStatus(200);
});

/** Website: one-time code the student sends FROM their WhatsApp to link it (no template / no OTP SMS needed). */
app.post("/api/whatsapp/link-code", async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    if (!cloud.cloudMode) return res.status(400).json({ error: "local_mode" });
    if (!guard.allow(`walink:${who.id}`, 6)) return res.status(429).json({ error: "rate_limited" });
    const code = newLinkCode();
    const { error } = await cloud.admin!.from("whatsapp_link_codes").insert({ code_hash: hashCode(code), user_id: who.id, expires_at: new Date(Date.now() + 5 * 60_000).toISOString() });
    if (error) return res.status(503).json({ error: "whatsapp_unavailable" });
    const num = waNumber();
    res.json({ code, expiresInMin: 10, number: num || null, link: num ? `https://wa.me/${num}?text=${encodeURIComponent(code)}` : null, configured: waAnyConfigured(), provider: waProvider() });
  } catch (e) {
    next(e);
  }
});
app.get("/api/whatsapp/status", async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    const base = { configured: waAnyConfigured(), number: waNumber() || null, provider: waProvider() };
    if (!cloud.cloudMode) return res.json({ ...base, linked: false });
    const { data, error } = await cloud.admin!.from("whatsapp_links").select("phone, verified_at, opted_out_at").eq("user_id", who.id).maybeSingle();
    if (error) return res.json({ ...base, linked: false, unavailable: true });
    const l = data as { phone: string; verified_at: string; opted_out_at: string | null } | null;
    res.json({ ...base, linked: !!l, phone: l ? `…${l.phone.slice(-4)}` : null, since: l?.verified_at ?? null, optedOut: !!l?.opted_out_at });
  } catch (e) {
    next(e);
  }
});
app.post("/api/whatsapp/unlink", async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who || !cloud.cloudMode) return res.json({ ok: true });
    await cloud.admin!.from("whatsapp_links").delete().eq("user_id", who.id);
    cloud.logActivity(who.id, "whatsapp_unlinked");
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});
/* ───────── Telegram: free, official, runs on Vercel alone ───────── */
/** Telegram updates: the secret header (derived from the bot token) proves the call came from Telegram. */
app.post("/api/telegram/webhook", express.json({ limit: "1mb" }), async (req, res) => {
  if (!tgConfigured() || !verifyTgSecret(req.header("x-telegram-bot-api-secret-token"))) return res.sendStatus(401);
  if (!cloud.cloudMode) return res.sendStatus(200);
  const m = parseUpdate(req.body);
  if (!m) return res.sendStatus(200);
  if (m.callbackId) void answerCallback(m.callbackId);
  // «📩 تقرير الجمعة»: a parent opened the bot from their child's report page (deep link «P<token>»).
  const pStart = m.text ? parent.PARENT_START.exec(m.text.trim()) : null;
  const pStop = !m.replyId && m.text?.trim() === "وقف التقرير";
  if (pStart || pStop) {
    const fresh = await cloud.admin!.from("telegram_events").insert({ id: m.id, direction: "in", chat_id: m.from, kind: "parent" });
    if (!fresh.error) {
      if (pStop) {
        const n = await parent.unsubscribeParentChat(m.from).catch(() => 0);
        await sendTelegram(m.from, { kind: "text", body: n ? "تمام، وقفنا التقرير الأسبوعي ✅" : "مفيش تقرير مشترك فيه من الشات ده." }).catch(() => {});
      } else {
        const uid = parent.parentUid(pStart![1]);
        if (uid) {
          await parent.subscribeParent(uid, m.from).catch((e) => console.error("parent subscribe", e));
          const r = await parent.parentReport(uid).catch(() => null);
          const body = r ? `أهلًا بيك 👋 من النهارده هيوصلك تقرير ${r.name || "ابنك/بنتك"} كل يوم جمعة الصبح.\n\nودي صورة الأسبوع ده:\n\n${parent.parentWeeklyText(r, `${siteUrlOf(req)}/p/${pStart![1]}`)}` : "اللينك ده مش شغال.";
          await sendTelegram(m.from, { kind: "text", body }).catch(() => {});
        }
      }
    }
    return res.sendStatus(200);
  }
  // Admin one-tap payment review (✅/❌ under «دفع جديد»).
  if (m.replyId?.startsWith("pay:")) {
    const fresh = await cloud.admin!.from("telegram_events").insert({ id: m.id, direction: "in", chat_id: m.from, kind: "admin_pay" });
    if (!fresh.error) {
      const out = await handleAdminCallback(m.from, m.replyId, (uid, approve, adminId, note) =>
        accountChanged(uid, approve ? "activated" : "rejected", { appUrl: siteUrlOf(req), byAdmin: adminId, via: "telegram", note, skipChat: m.from }),
      ).catch((e: Error) => `⚠️ ${e.message.slice(0, 120)}`);
      if (out) await sendTelegram(m.from, { kind: "text", body: out }).catch(() => {});
    }
    return res.sendStatus(200);
  }
  // «إيه اللي وقفك؟» answers to the follow-up / subscriptions employees.
  if (m.replyId && team.WHY_BUTTON.test(m.replyId)) {
    const fresh = await cloud.admin!.from("telegram_events").insert({ id: m.id, direction: "in", chat_id: m.from, kind: "team_why" });
    if (!fresh.error) await team.onWhy(m.from, m.replyId, siteUrlOf(req)).catch(() => false);
    return res.sendStatus(200);
  }
  // «💬 رد على الطالب» under a support message: the admin's next message is the reply.
  const tk = m.replyId ? TICKET_BUTTON.exec(m.replyId) : null;
  if (tk) {
    const adminId = await adminOfChat(m.from).catch(() => null);
    if (adminId) {
      const fresh = await cloud.admin!.from("telegram_events").insert({ id: m.id, direction: "in", chat_id: m.from, user_id: adminId, kind: "admin_ticket" });
      if (!fresh.error) await sendTelegram(m.from, await startTicketReply(m.from, tk[1]).catch((e: Error) => ({ kind: "text" as const, body: `⚠️ ${e.message.slice(0, 120)}` }))).catch(() => {});
      return res.sendStatus(200);
    }
  }
  // «✅ اتحلت — اطلب تأكيد الطالب»: the student is asked to confirm; only they close it.
  const tks = m.replyId ? TICKET_SOLVED.exec(m.replyId) : null;
  if (tks) {
    const adminId = await adminOfChat(m.from).catch(() => null);
    if (adminId) {
      const fresh = await cloud.admin!.from("telegram_events").insert({ id: m.id, direction: "in", chat_id: m.from, user_id: adminId, kind: "admin_ticket" });
      if (!fresh.error) await sendTelegram(m.from, { kind: "text", body: await askTicketSolved(m.from, adminId, tks[1], siteUrlOf(req)).catch((e: Error) => `⚠️ ${e.message.slice(0, 120)}`) }).catch(() => {});
      return res.sendStatus(200);
    }
  }
  // An admin who tapped «💬 رد»: this message goes to the student (Telegram + «تم الرد» email), not to the AI.
  if (m.text?.trim() && !m.replyId && (await pendingTicketReply(m.from).catch(() => null))) {
    const adminId = await adminOfChat(m.from).catch(() => null);
    if (adminId) {
      const fresh = await cloud.admin!.from("telegram_events").insert({ id: m.id, direction: "in", chat_id: m.from, user_id: adminId, kind: "admin_ticket" });
      if (!fresh.error) await sendTelegram(m.from, await finishTicketReply(m.from, adminId, m.text, siteUrlOf(req)).catch((e: Error) => ({ kind: "text" as const, body: `⚠️ ${e.message.slice(0, 120)}` }))).catch(() => {});
      return res.sendStatus(200);
    }
  }
  // The admin talking to the bot: «ادمن» / «تقرير» / «مستني» / «تذاكر» (and their buttons) get admin answers.
  const wantsAdmin = adminIntent(m.text ?? "", m.replyId);
  const isStart = /^\/start$/i.test((m.text ?? "").trim());
  if (wantsAdmin || isStart) {
    const adminId = await adminOfChat(m.from).catch(() => null);
    if (adminId && (wantsAdmin || isStart)) {
      const fresh = await cloud.admin!.from("telegram_events").insert({ id: m.id, direction: "in", chat_id: m.from, user_id: adminId, kind: "admin_cmd" });
      if (!fresh.error) {
        for (const out of await adminReply(adminId, wantsAdmin ?? "menu").catch((e: Error) => [{ kind: "text" as const, body: `⚠️ ${e.message.slice(0, 120)}` }])) await sendTelegram(m.from, out).catch(() => {});
      }
      return res.sendStatus(200);
    }
  }
  void sendTyping(m.from);
  try {
    await withBudget(handleInbound(tgDeps(siteUrlOf(req), sendTelegram, m.username), m), m.file ? 240_000 : 55_000); // solving a photographed exam takes longer
  } catch (e) {
    console.error("telegram inbound failed", (e as Error).message);
    // Never leave the student hanging: the update is already claimed, so Telegram won't retry it.
    await sendTelegram(m.from, { kind: "text", body: /timeout/i.test((e as Error).message) ? "⏳ الرد أخد وقت أطول من العادي المرة دي. ابعت سؤالك تاني (لو طويل قسّمه)، أو جرّب «📝 اختبرني بسؤال» من القائمة." : "حصل عطل صغير عندنا 🙏 ابعت رسالتك تاني وهرد عليك على طول." }).catch(() => {});
  }
  res.sendStatus(200); // Telegram retries non-200s; duplicates are dropped by the update id.
});

/** Website: a one-time code inside a t.me deep link — the student taps Start and is linked. */
app.post("/api/telegram/link-code", async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    if (!cloud.cloudMode) return res.status(400).json({ error: "local_mode" });
    if (!tgConfigured()) return res.status(503).json({ error: "telegram_unavailable" });
    if (!guard.allow(`tglink:${who.id}`, 6)) return res.status(429).json({ error: "rate_limited" });
    const bot = await botUsername();
    if (!bot) return res.status(503).json({ error: "telegram_unavailable" });
    const code = newLinkCode();
    const { error } = await cloud.admin!.from("whatsapp_link_codes").insert({ code_hash: hashCode(code), user_id: who.id, expires_at: new Date(Date.now() + 5 * 60_000).toISOString() });
    if (error) return res.status(503).json({ error: "telegram_unavailable" });
    res.json({ code, expiresInMin: 5, bot, link: `https://t.me/${bot}?start=${code}` });
  } catch (e) {
    next(e);
  }
});
app.get("/api/telegram/status", async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    const configured = tgConfigured();
    const bot = configured ? await botUsername() : null;
    const base = { configured: configured && !!bot, bot };
    if (!cloud.cloudMode) return res.json({ ...base, linked: false });
    const { data, error } = await cloud.admin!.from("telegram_links").select("username, verified_at, opted_out_at").eq("user_id", who.id).maybeSingle();
    if (error) return res.json({ ...base, linked: false, unavailable: true });
    const l = data as { username: string | null; verified_at: string; opted_out_at: string | null } | null;
    res.json({ ...base, linked: !!l, username: l?.username ?? null, since: l?.verified_at ?? null, optedOut: !!l?.opted_out_at });
  } catch (e) {
    next(e);
  }
});
app.post("/api/telegram/unlink", async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who || !cloud.cloudMode) return res.json({ ok: true });
    await cloud.admin!.from("telegram_links").delete().eq("user_id", who.id);
    cloud.logActivity(who.id, "telegram_unlinked", {});
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});
/** Admin: really ask every chain provider a tiny question (never returns keys). */
app.post("/api/admin/ai-chain/test", async (req, res, next) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    res.json(await testChain());
  } catch (e) {
    next(e);
  }
});
/** Admin: Telegram health (never returns the token). */
app.get("/api/admin/telegram", async (req, res, next) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    const expected = `${siteUrlOf(req)}/api/telegram/webhook`;
    if (!tgConfigured()) return res.json({ configured: false, token: !!process.env.TELEGRAM_BOT_TOKEN, expected });
    const db = cloud.admin!;
    const since = new Date(Date.now() - 86_400_000).toISOString();
    const [bot, info, links, ins, fails] = await Promise.all([
      botUsername(),
      webhookInfo().catch((e: Error) => ({ error: e.message })),
      db.from("telegram_links").select("user_id", { count: "exact", head: true }),
      db.from("telegram_events").select("id", { count: "exact", head: true }).eq("direction", "in").gte("created_at", since),
      db.from("telegram_events").select("id", { count: "exact", head: true }).eq("status", "failed").gte("created_at", since),
    ]);
    const w = info as { url?: string; pending_update_count?: number; last_error_date?: number; last_error_message?: string; error?: string };
    res.json({
      configured: true, token: true, bot, expected,
      webhookSet: w.url === expected, webhookUrl: w.url ?? null, pending: w.pending_update_count ?? 0,
      lastError: w.last_error_message ? { message: w.last_error_message.slice(0, 200), at: w.last_error_date ? new Date(w.last_error_date * 1000).toISOString() : null } : null,
      apiError: w.error ? w.error.slice(0, 120) : null,
      tables: !links.error, linked: links.count ?? 0, last24h: { in: ins.count ?? 0, failed: fails.count ?? 0 },
    });
  } catch (e) {
    next(e);
  }
});
/** Admin: one click points the bot at this site (setWebhook + command menu). */
app.post("/api/admin/telegram/setup", async (req, res, next) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    if (!tgConfigured()) return res.status(400).json({ error: "not_configured" });
    try {
      const url = await setupWebhook(siteUrlOf(req));
      res.json({ ok: true, url, bot: await botUsername() });
    } catch (e) {
      res.status(502).json({ error: String((e as Error).message).slice(0, 160) });
    }
  } catch (e) {
    next(e);
  }
});

/** Admin: integration health (never returns secrets). */
app.get("/api/admin/whatsapp", async (req, res, next) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    const meta = waProvider() === "meta";
    const env = meta ? {
      active_provider: "meta (الرسمي)",
      whatsapp_access_token: !!process.env.WHATSAPP_ACCESS_TOKEN,
      whatsapp_phone_number_id: !!process.env.WHATSAPP_PHONE_NUMBER_ID,
      whatsapp_app_secret: !!process.env.WHATSAPP_APP_SECRET,
      whatsapp_verify_token: !!process.env.WHATSAPP_VERIFY_TOKEN,
      whatsapp_public_number: waPublicNumber() ? `…${waPublicNumber().slice(-4)}` : null,
    } : {
      active_provider: "waha",
      waha_base_url: !!process.env.WAHA_BASE_URL,
      waha_api_key: !!process.env.WAHA_API_KEY,
      waha_webhook_secret: !!process.env.WAHA_WEBHOOK_SECRET,
      waha_session: process.env.WAHA_SESSION || "default",
      waha_public_number: wahaPublicNumber() ? `…${wahaPublicNumber().slice(-4)}` : null,
    };
    const since = new Date(Date.now() - 86_400_000).toISOString();
    const db = cloud.admin!;
    const webhook = `${siteUrlOf(req)}/api/whatsapp/${meta ? "" : "waha/"}webhook`;
    const [links, ins, outs, fails, recent, connection, traces] = await Promise.all([
      db.from("whatsapp_links").select("user_id", { count: "exact", head: true }),
      db.from("whatsapp_events").select("id", { count: "exact", head: true }).eq("direction", "in").gte("created_at", since),
      db.from("whatsapp_events").select("id", { count: "exact", head: true }).eq("direction", "out").gte("created_at", since),
      db.from("whatsapp_events").select("id", { count: "exact", head: true }).in("status", ["failed"]).gte("created_at", since),
      db.from("whatsapp_events").select("direction,status,error,created_at").not("error", "is", null).order("created_at", { ascending: false }).limit(10),
      meta ? probeMeta() : probeWahaSession(webhook),
      db.from("whatsapp_events").select("trace_id,created_at,status,elapsed_ms,accepted_count,failed_count")
        .eq("direction", "in").not("trace_id", "is", null).order("created_at", { ascending: false }).limit(15),
    ]);
    res.json({ configured: waAnyConfigured(), provider: waProvider(), env, webhook, connection, tables: !links.error, linked: links.count ?? 0, last24h: { in: ins.count ?? 0, out: outs.count ?? 0, failed: fails.count ?? 0 }, traces: traces.data ?? [], errors: (recent.data ?? []).map((entry) => ({ ...entry, error: String(entry.error ?? "").match(/^(?:waha_send_\d{3}|waha_send_unreachable|\d{3,8})\b/)?.[0] ?? "provider_error" })) });
  } catch (e) {
    next(e);
  }
});

/* ───────────────────────── helpers for file-based AI tools (book, grade) ───────────────────────── */

type Who = { id: string; kind: "user" | "device" };
/** Accepts files the same way as /api/analyze: cloud → Storage refs in JSON; local → multipart. */
function withFiles(maxFiles: number, handler: (who: Who, files: UploadedFile[], body: Record<string, unknown>, req: express.Request, res: express.Response) => Promise<unknown>) {
  return async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    try {
      const who = await identify(req, res, { needProfile: true });
      if (!who) return;
      if (cloud.cloudMode) {
        json(req, res, safely(next, async (err?: unknown) => {
          if (err) return next(err);
          const refs = CloudAnalyzeBody.shape.files.safeParse(req.body?.files);
          if (!refs.success || refs.data.length > maxFiles) return res.status(400).json({ error: "bad_meta" });
          let files: UploadedFile[];
          try {
            files = await cloud.fetchUploads(who.id, refs.data, MAX_TOTAL_MB * 1024 * 1024);
          } catch (e) {
            await cloud.removeUploads(who.id, refs.data.filter((r) => r.path.startsWith(`${who.id}/`))).catch(() => {});
            return res.status(400).json({ error: uploadErrorCode(e) });
          }
          try {
            await handler(who, files, req.body ?? {}, req, res);
          } catch (e) {
            next(e);
          } finally {
            await cloud.removeUploads(who.id, refs.data).catch(() => {});
          }
        }));
        return;
      }
      upload.array("files", maxFiles)(req, res, async (err) => {
        if (err) return next(err);
        let body: Record<string, unknown> = {};
        try {
          body = JSON.parse(String(req.body?.meta ?? "{}"));
        } catch {
          return res.status(400).json({ error: "bad_meta" });
        }
        try {
          await handler(who, (req.files as Express.Multer.File[] | undefined) ?? [], body, req, res);
        } catch (e) {
          next(e);
        }
      });
    } catch (e) {
      next(e);
    }
  };
}

const charge = async (who: Who, kind: Kind) => {
  // The «use:<kind>» row (kept as before: reports read it) is this charge's ledger entry, so consume() doesn't add one.
  const ok = cloud.cloudMode ? await cloud.consume(who.id, kind, false) : quota.consume(who.id, kind);
  if (cloud.cloudMode) cloud.logActivity(who.id, ok ? `use:${kind}` : `quota_hit:${kind}`);
  return ok;
};
const refundKind = (who: Who, kind: Kind) => (cloud.cloudMode ? cloud.refund(who.id, kind) : Promise.resolve(quota.refund(who.id, kind)));

/**
 * Like runCharged, for callers that already charged (e.g. tutor → tutor_daily fallback).
 * The work races what is left of the request's time budget: a function Vercel kills at 300 s never
 * refunds, so a slow AI must end in our own refund + «timeout» first.
 */
async function runChargedAlready<T>(res: express.Response, who: Who, kind: Kind, work: () => Promise<T>) {
  try {
    return res.json(await withBudget(work(), left(res)));
  } catch (err) {
    await refundKind(who, kind);
    if (err instanceof AnalysisError) return res.status(errorStatus(err)).json({ error: err.code });
    throw err;
  }
}
async function runCharged<T>(res: express.Response, who: Who, kind: Kind, work: () => Promise<T>) {
  if (!(await charge(who, kind))) return res.status(402).json({ error: "quota_exceeded" });
  try {
    const out = await withBudget(work(), left(res));
    return res.json(out);
  } catch (err) {
    await refundKind(who, kind);
    if (err instanceof AnalysisError) return res.status(errorStatus(err)).json({ error: err.code });
    throw err;
  }
}

/* ───────────────────────── «بنك الأسئلة» — every faculty, faculty-aware ───────────────────────── */

const QBankBody = z.object({
  analysisId: z.string().max(64),
  context: z.string().max(20_000).optional(), // local mode only
  level: z.enum(["thanaweya", "university"]).optional(),
  track: z.string().max(200).optional(),
  count: z.number().int().min(5).max(30).default(15),
  topicIds: z.array(z.string().max(40)).max(30).optional(),
  lang: z.enum(["ar", "en", "mixed"]).default("ar"),
});
app.post("/api/qbank", json, async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    if (!guard.allow(`qbank:${who.id}`, 20)) return res.status(429).json({ error: "rate_limited" });
    const body = QBankBody.safeParse(req.body);
    if (!body.success) return res.status(400).json({ error: "bad_meta" });
    let { context = "", level = "university", track = "" } = body.data;
    if (cloud.cloudMode) {
      const a = await cloud.loadAnalysis(who.id, body.data.analysisId);
      if (!a) return res.status(404).json({ error: "not_found" });
      context = tutorContext(a, await cloud.doctorSaidFor(who.id, body.data.analysisId).catch(() => []));
      level = a.meta.level;
      track = a.meta.track;
    }
    if (!context) return res.status(400).json({ error: "no_material" });
    await runCharged(res, who, "qbank", async () => generateQBank({ context, level, track, count: body.data.count, topicIds: body.data.topicIds, lang: body.data.lang }));
  } catch (e) {
    next(e);
  }
});

/* ───────── «🎯 مراحل المهم»: one important topic → lesson, picture, 5 checked questions ───────── */
const LevelBody = z.object({
  analysisId: z.string().max(64),
  topicId: z.string().max(40),
  // local mode only (no database): the client sends what it has
  context: z.string().max(20_000).optional(),
  topic: z.string().max(200).optional(),
  keyPoints: z.array(z.string().max(300)).max(8).optional(),
  level: z.enum(["thanaweya", "university"]).optional(),
  track: z.string().max(200).optional(),
  lang: z.enum(["ar", "en", "mixed"]).default("ar"),
});
app.post("/api/level", json, async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    if (!guard.allow(`level:${who.id}`, 30)) return res.status(429).json({ error: "rate_limited" });
    const body = LevelBody.safeParse(req.body);
    if (!body.success) return res.status(400).json({ error: "bad_meta" });
    let { context = "", topic = "", keyPoints = [], level = "university", track = "" } = body.data;
    if (cloud.cloudMode) {
      const a = await cloud.loadAnalysis(who.id, body.data.analysisId);
      if (!a) return res.status(404).json({ error: "not_found" });
      const t = a.topics.find((x) => x.id === body.data.topicId);
      if (!t) return res.status(404).json({ error: "not_found" });
      context = tutorContext(a, await cloud.doctorSaidFor(who.id, body.data.analysisId).catch(() => []));
      topic = t.name;
      keyPoints = t.key_points.slice(0, 6);
      level = a.meta.level;
      track = a.meta.track;
    }
    if (!context || !topic) return res.status(400).json({ error: "no_material" });
    // Counted like a tutor question (a stage is one short lesson), never like a full analysis.
    let kind: Kind = "tutor";
    if (!(await charge(who, "tutor"))) {
      kind = "tutor_daily";
      if (!(await charge(who, "tutor_daily"))) return res.status(402).json({ error: "quota_exceeded" });
    }
    await runChargedAlready(res, who, kind, async () => {
      const stage = await withBudget(generateLevel({ context, topic, keyPoints, level, track, lang: body.data.lang }), 120_000);
      return { level: stage, quota: cloud.cloudMode ? await cloud.quotaStatus(who.id) : quota.status(who.id) };
    });
  } catch (e) {
    next(e);
  }
});

/* ───────── «📈 الزيارات ومشاكل الطلاب» ───────── */
const TrackBody = z.object({
  kind: z.enum(["visit", "problem", "ping", "exit"]),
  visitor: z.string().regex(/^[A-Za-z0-9_-]{4,64}$/),
  path: z.string().max(120).optional(),
  code: z.string().max(60).optional(),
  device: z.string().max(20).optional(),
  detail: z.record(z.string(), z.unknown()).optional(),
});
/** Last time each student's «آخر ظهور» was written from a visit (at most every 2 minutes). */
const seenAt = new Map<string, number>();
let lastSweepTry = 0;
app.post("/api/track", express.json({ limit: "8kb" }), async (req, res) => {
  // Never fails the app: analytics are best-effort.
  try {
    const body = TrackBody.safeParse(req.body);
    // Pings (1/min per open tab) get their own, wider allowance: a whole dorm can share one IP.
    if (!body.success || !(body.data.kind === "ping" ? guard.allow(`ping:${ipOf(req)}`, 3000) : guard.allow(`track:${ipOf(req)}`, 300))) return res.status(204).end();
    const user = cloud.cloudMode ? await cloud.userFrom(req).catch(() => null) : null;
    const b = body.data;
    // Server-only counters (the no-signup try budget) can't be written from the browser.
    if (b.path?.startsWith("try_served")) return res.status(204).end();
    // «🟢 أونلاين دلوقتي»: a ping only refreshes presence; visits are also logged as events.
    if (b.kind !== "problem" && b.kind !== "exit") await touchPresence(b.visitor, user?.id ?? null, b.path ?? "", b.device ?? "");
    // The events table only allows visit/problem (0026): an exit answer is stored as a visit to «checkout_exit».
    if (b.kind !== "ping") await recordEvent(b.kind === "exit" ? { ...b, kind: "visit", path: "checkout_exit" } : { ...b, kind: b.kind }, user?.id ?? null);
    // Only signed-in students with a known problem code can alert the admins (no anonymous spam).
    if (b.kind === "problem" && b.code && user && PROBLEMS[b.code]) await ops.onProblem(user.id, b.code, appUrlOf(req));
    // The app's own pings are the bot's heartbeat (claimed: ≤ once per 5 min across all servers).
    if (Date.now() - lastSweepTry > 60_000) {
      lastSweepTry = Date.now();
      const swept = await ops.sweep(appUrlOf(req)).catch(() => null);
      if (swept?.ran) await analysisQueue.kick(appUrlOf(req)).catch(() => false);
      // Every 3 h (self-throttled across instances): bench dead free AI providers before a student hits them.
      if (swept?.ran) await probeChain().catch(() => null);
    }
    // «آخر ظهور» follows the student while they browse, not only when they call the AI.
    if (user?.id && b.kind !== "problem" && Date.now() - (seenAt.get(user.id) ?? 0) > 120_000) {
      seenAt.set(user.id, Date.now());
      if (seenAt.size > 5000) seenAt.clear();
      await cloud.touchSeen(user.id).catch(() => {});
    }
  } catch (e) {
    console.error("track", (e as Error).message);
  }
  res.status(204).end();
});
/* ── «👥 دفعتك هنا»: real counts of students on the platform from the student's own batch (cached 10 min) ── */
const socialCache = new Map<string, { at: number; v: { batch: number; faculty: number; kind: "uni" | "school" | null; activeToday?: number } }>();
app.get("/api/social", async (req, res, next) => {
  try {
    const who = await identify(req, res);
    if (!who) return;
    if (!cloud.cloudMode) return res.json({ batch: 0, faculty: 0, kind: null });
    const keys = placeKeys((await cloud.profileOf(who.id))?.track);
    if (!keys) return res.json({ batch: 0, faculty: 0, kind: null });
    const hit = socialCache.get(keys.batch);
    if (hit && Date.now() - hit.at < 600_000) return res.json(hit.v);
    const count = async (pattern: string) => (await cloud.admin!.from("profiles").select("id", { count: "exact", head: true }).like("track", pattern)).count ?? 0;
    // «🔥 X من دفعتك فتحوا توقّع النهارده»: batch members seen today (presence, migration 0030; missing → 0).
    const activeToday = async () => {
      const { data: mates } = await cloud.admin!.from("profiles").select("id").like("track", keys.batch).limit(1000);
      const ids = ((mates ?? []) as { id: string }[]).map((m) => m.id);
      if (!ids.length) return 0;
      const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
      const { data: seen, error } = await cloud.admin!.from("presence").select("user_id").in("user_id", ids).gte("last_seen", cairoMidnight(day).toISOString()).limit(5000);
      return error ? 0 : new Set(((seen ?? []) as { user_id: string }[]).map((r) => r.user_id)).size; // people, not devices
    };
    const [batch, faculty, today] = await Promise.all([count(keys.batch), count(keys.faculty), activeToday().catch(() => 0)]);
    const v = { batch, faculty, kind: keys.kind, activeToday: today };
    socialCache.set(keys.batch, { at: Date.now(), v });
    if (socialCache.size > 2000) socialCache.clear();
    res.json(v);
  } catch (e) {
    next(e);
  }
});

app.get("/api/admin/online", async (req, res, next) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    res.json(await online());
  } catch (e) {
    next(e);
  }
});
app.get("/api/admin/insights", async (req, res, next) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    const days = Math.min(60, Math.max(1, Number(req.query.days) || 14));
    res.json(await insights(days, new Date(), appUrlOf(req)));
  } catch (e) {
    next(e);
  }
});

/**
 * «📈 صحة التحليلات»: success/failure, P50/P95/P99 durations, time to the first useful part, stuck jobs,
 * failure reasons and queue retries — computed from recorded rows only (see agent/jobMetrics.ts).
 */
app.get("/api/admin/analysis-metrics", async (req, res, next) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    const days = Math.min(30, Math.max(1, Number(req.query.days) || 7));
    const since = new Date(Date.now() - days * 86_400_000).toISOString();
    const db = cloud.admin!;
    const [jobs, queue, stages] = await Promise.all([
      cloud.allRows<JobRow>((a, b) => db.from("analysis_jobs").select("id,status,error,created_at,updated_at").gte("created_at", since).order("created_at").range(a, b), 20_000),
      db.from("analysis_queue").select("job_id,status,attempts,last_error").gte("created_at", since).limit(2000).then((r) => (r.data ?? []) as QueueRow[], () => [] as QueueRow[]),
      db.from("ai_cache").select("answer").like("key", "jp|%").gte("created_at", since).limit(5000).then(
        (r) => ((r.data ?? []) as { answer: string }[]).flatMap((x) => { try { return [JSON.parse(x.answer) as StageRow]; } catch { return []; } }),
        () => [] as StageRow[],
      ),
    ]);
    res.setHeader("Cache-Control", "no-store");
    const chain = chainStatus();
    // Cost: the money side is honest and simple — which connected AI sources bill per use (none = 0 EGP of AI per analysis).
    const paid = [...chain.filter((p) => p.paid).map((p) => p.label || p.name), ...(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN ? ["Claude"] : [])];
    res.json({ ...jobMetrics(jobs.data, queue, stages, days), providers: chain.map((p) => ({ name: p.label || p.name, resting: p.resting, restSeconds: p.restSeconds, lastError: p.lastError })), geminiOn: geminiConfigured(), geminiStrongLeft: geminiStrongLeft(), paidProviders: paid });
  } catch (e) {
    next(e);
  }
});

/**
 * «🛟 أنقذ الطابور»: every analysis waiting in «⏳ طابور التحليل» is retried now instead of at its backoff time
 * (e.g. right after a provider key is fixed). The files are still kept for these, so nobody uploads again; the
 * credit was given back when it was queued and is taken once when it finally works. Nothing is deleted.
 */
app.post("/api/admin/analysis-queue/retry-now", async (req, res, next) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    const { data, error } = await cloud.admin!.from("analysis_queue").update({ next_at: new Date().toISOString() }).eq("status", "pending").select("id");
    if (error) return res.status(503).json({ error: "migration_0034" });
    const woke = data?.length ? await analysisQueue.kick(appUrlOf(req)).catch(() => false) : false;
    res.json({ due: data?.length ?? 0, woke });
  } catch (e) {
    next(e);
  }
});

/** «⚡ سعة الذكاء الاصطناعي»: today's AI requests per provider vs the free daily capacity (0035). */
app.get("/api/admin/ai-usage", async (req, res, next) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    const now = new Date();
    const cairo = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
    const today = cairo(now);
    const hm = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now).split(":").map(Number);
    const since = cairo(new Date(now.getTime() - 13 * 86_400_000));
    const db = cloud.admin!;
    const [{ data, error }, students] = await Promise.all([
      db.from("ai_usage").select("day,provider,ok,fail").gte("day", since).order("day").limit(1000),
      // Students who used the platform today (signed in), to say «≈ N requests per student».
      cloud.allRows<{ user_id: string }>((a, b) => db.from("app_events").select("user_id").not("user_id", "is", null).gte("created_at", cairoMidnight(today).toISOString()).order("id").range(a, b), 20000),
    ]);
    if (error) return res.json({ ready: false });
    res.json(aiCapacity(data as never, chainStatus(), { today, geminiOn: geminiConfigured(), students: new Set(students.data.map((s) => s.user_id)).size, minutesIntoDay: hm[0] * 60 + hm[1] }));
  } catch (e) {
    next(e);
  }
});

/* ───────── «📚 بنك الدفعة»: an admin approved a student's shared exam → thank them + a gift analysis ───────── */
app.post("/api/admin/bank-approved", json, async (req, res, next) => {
  try {
    const me = await requireAdmin(req, res);
    if (!me) return;
    const body = z.object({ id: z.string().uuid() }).safeParse(req.body);
    if (!body.success) return res.status(400).json({ error: "bad_meta" });
    const { data: row } = await cloud.admin!.from("exam_bank").select("uploader_id,status,subject,year").eq("id", body.data.id).maybeSingle();
    const r = row as { uploader_id: string | null; status: string; subject: string; year: string } | null;
    if (!r || r.status !== "approved" || !r.uploader_id || r.uploader_id === me.id) return res.json({ rewarded: false });
    // Once per paper, however many times the button is pressed.
    const { error: dup } = await cloud.admin!.from("telegram_events").insert({ id: `bankreward:${body.data.id}`, direction: "out", user_id: r.uploader_id, kind: "bank_reward", status: "queued" });
    if (dup) return res.json({ rewarded: false, already: true });
    const gift = await cloud.giftAnalysis(r.uploader_id).catch(() => false);
    const text = `🎉 امتحان «${r.subject}» (${r.year}) اللي شاركته اتقبل في بنك الدفعة!\nدلوقتي بيساعد زمايلك في نفس المادة يتوقعوا الامتحان أدق.${gift ? "\n🎁 وهديتك: تحليل إضافي اتضاف لرصيدك." : "\n🙏 شكرًا ليك — كل امتحان بتشاركه بيعلّي دقة توقعاتك إنت كمان."}`;
    const sent = await tellStudentEverywhere(r.uploader_id, { subject: "🎉 امتحانك اتقبل في بنك الدفعة", text, appUrl: "/" });
    res.json({ rewarded: true, gift, sent });
  } catch (e) {
    next(e);
  }
});

/* ───────── Prompt 1 · 1b: admin imports a public Google Drive PDF (2026 sample papers) into the bank ───────── */
app.get("/api/admin/drive-papers", async (req, res, next) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    res.json({ papers: DRIVE_PAPERS_2026 });
  } catch (e) { next(e); }
});
app.post("/api/admin/bank-import-drive", json, async (req, res, next) => {
  try {
    const me = await requireAdmin(req, res);
    if (!me) return;
    const body = z.object({ link: z.string().min(10).max(400), subject: z.string().min(2).max(160), label: z.string().max(160).optional(), year: z.string().max(20).optional() }).safeParse(req.body);
    if (!body.success) return res.status(400).json({ error: "bad_meta" });
    const driveId = driveFileId(body.data.link);
    if (!driveId) return res.status(400).json({ error: "bad_link" });
    let buffer: Buffer;
    try { buffer = await fetchDrivePdf(driveId); } catch (e) { return res.status(422).json({ error: (e as Error).message }); }
    const out = await bank.importDrivePdf(me.id, { driveId, subject: body.data.subject.trim(), label: body.data.label?.trim() || "نموذج من Google Drive", year: body.data.year?.trim() || "2026", buffer });
    res.json({ ...out, bytes: buffer.length });
  } catch (e) { next(e); }
});

/* ───────── «🧠 حلّ الأسئلة الناقصة»: past-paper questions the analysis left without an answer ───────── */
app.post("/api/papers/solve", json, async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    if (!cloud.cloudMode) return res.status(400).json({ error: "cloud_only" });
    const body = z.object({ analysisId: z.string().min(1).max(100) }).safeParse(req.body);
    if (!body.success) return res.status(400).json({ error: "bad_meta" });
    if (!guard.allow(`solve:${who.id}`, 12)) return res.status(429).json({ error: "rate_limited" });
    const a = await cloud.loadAnalysis(who.id, body.data.analysisId);
    if (!a) return res.status(404).json({ error: "not_found" });
    const papers = a.examPapers ?? [];
    const missing = papers.flatMap((p, pi) => p.questions.map((q, qi) => ({ key: pi * 1000 + qi + 1, text: q.text || q.summary, type: q.type, marks: q.marks, has: !!q.answer?.trim() })))
      .filter((q) => !q.has && q.text.trim()).slice(0, 100);
    if (!missing.length) return res.json({ result: a, solved: 0 });
    const keyContext = JSON.stringify(a.topics.map((t) => ({ name: t.name, key_points: t.key_points })));
    const got = await solveQuestions(missing, keyContext, AbortSignal.timeout(110_000));
    if (!got.size) return res.status(502).json({ error: "busy" });
    const result = { ...a, examPapers: papers.map((p, pi) => ({ ...p, questions: p.questions.map((q, qi) => {
      const s = got.get(pi * 1000 + qi + 1);
      return s && !q.answer?.trim() ? { ...q, answer: s.text.slice(0, 3000), answer_source: "ai" as const, answer_sure: s.sure } : q;
    }) })) };
    await cloud.updateResult(who.id, a.id, result);
    res.json({ result, solved: got.size, left: missing.length - got.size });
  } catch (e) {
    next(e);
  }
});

/* ───────────────────────── «لخّص الكتاب» — the student's own textbook / chapters ───────────────────────── */

app.post(
  "/api/book",
  withFiles(20, async (who, files, body, _req, res) => {
    if (files.length === 0) return res.status(400).json({ error: "no_material" });
    if (!guard.allow(`book:${who.id}`, 10)) return res.status(429).json({ error: "rate_limited" });
    const lang = modeOf(body.lang);
    const topics = Array.isArray(body.topicNames) ? (body.topicNames as unknown[]).map(String).slice(0, 30) : [];
    await runCharged(res, who, "book", async () => ({ book: await summarizeBook(files, lang, topics) }));
  }),
);

/* ───────── «ذاكر من غير ما ترفع حاجة» — zero-upload learning (general knowledge, honestly labelled) ───────── */
const LearnBody = z.object({
  action: z.enum(["explain", "concepts", "quiz", "ask"]),
  system: z.enum(["thanaweya", "azhar", "bac", "university"]),
  track: z.string().max(200).default(""),
  curriculumKey: z.string().trim().max(240).optional(),
  subjectKey: z.string().trim().max(180).optional(),
  subject: z.string().min(1).max(160),
  lesson: z.string().max(200).default(""),
  focusConcept: z.string().max(120).optional(),
  sourceId: z.string().uuid().optional(),
  question: z.string().max(2000).default(""),
  lang: z.enum(["ar", "en", "mixed"]).default("ar"),
});
/* «✍️ اسأل أي حاجة»: the open box on Home — any academic task (essay, paragraph, problem, translation…). */
const FreeBody = z.object({
  question: z.string().trim().min(2).max(4000),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(12000) })).max(10).default([]),
  lang: z.enum(["ar", "en", "mixed"]).default("ar"),
});
app.post("/api/ask", json, async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    const b = FreeBody.safeParse(req.body);
    if (!b.success) return res.status(400).json({ error: "bad_meta" });
    // Ch.23: «أنا غبي / مش هلحق» → a short warm step, and words about self-harm → a safe answer. No AI, no quota.
    const care = careReply(b.data.question, { followUp: b.data.history.length > 0 });
    if (care) {
      if (cloud.cloudMode) cloud.logActivity(who.id, care.kind === "safety" ? "care_safety" : "care_frustrated", {});
      return res.json({ text: care.text, care: care.kind, via: "rules" satisfies Via, quota: cloud.cloudMode ? await cloud.quotaStatus(who.id) : quota.status(who.id) });
    }
    if (inExamBlackout()) return res.status(423).json({ error: "exam_blackout" });
    if (!guard.allow(`ask:${who.id}`, 40)) return res.status(429).json({ error: "rate_limited" });
    const prof = cloud.cloudMode ? ((await cloud.profileOf(who.id)) as { track?: string } | null) : null;
    if (cloud.cloudMode) cloud.logActivity(who.id, "ask", { len: b.data.question.length });
    const stage = stageFromPlace(prof?.track);
    // «⚡ إجابات جاهزة»: the same opening question at the same stage → instant and free.
    const ck = cloud.cloudMode && !b.data.history.length && cacheable(b.data.question) ? cacheKey("a", stage, b.data.lang, b.data.question) : null;
    const hit = ck ? await cacheGet(ck) : null;
    if (hit) return res.json({ text: polishArabic(hit), cached: true, via: "cache" satisfies Via, quota: await cloud.quotaStatus(who.id) });
    // Same question from the same student while the first is still running (double tap / retry): one call, one charge.
    const once = `ask|${who.id}|${b.data.lang}|${b.data.history.length}|${createHash("sha1").update(b.data.question).digest("hex")}`;
    const out = await coalesce(once, async (): Promise<{ status: number; body: Record<string, unknown> }> => {
      let kind: Kind = "tutor";
      if (!(await charge(who, "tutor"))) {
        kind = "tutor_daily";
        if (!(await charge(who, "tutor_daily"))) return { status: 402, body: { error: "quota_exceeded" } };
      }
      try {
        const text = await withBudget(freeAnswer({ stage, question: b.data.question, history: fitHistory(b.data.history), lang: b.data.lang }), left(res));
        if (ck) void cachePut(ck, text);
        return { status: 200, body: { text, via: "model" satisfies Via, quota: cloud.cloudMode ? await cloud.quotaStatus(who.id) : quota.status(who.id) } };
      } catch (err) {
        await refundKind(who, kind);
        const busy = !(err instanceof AnalysisError) || ["rate_limited", "upstream", "aborted", "bad_output", "internal"].includes(err.code);
        // «📬 مفيش سؤال يضيع»: saved, answered by «🤖 موظف توقّع» within minutes.
        if (cloud.cloudMode && busy && (await aiQueue.enqueue(who.id, "ask", b.data.question, { stage, lang: b.data.lang }).catch(() => false))) {
          return { status: 200, body: { text: await lineNote(who.id, b.data.lang), queued: true, via: "queued" satisfies Via, quota: await cloud.quotaStatus(who.id) } };
        }
        if (err instanceof AnalysisError) return { status: errorStatus(err), body: { error: err.code } };
        throw err;
      }
    });
    if (out.shared && cloud.cloudMode) cloud.logActivity(who.id, "ask_coalesced", {});
    if (cloud.cloudMode && typeof out.value.body.via === "string") cloud.logActivity(who.id, "ask_via", { via: out.shared ? "coalesce" : out.value.body.via });
    return res.status(out.value.status).json(out.value.body);
  } catch (e) {
    next(e);
  }
});

/**
 * «📬 صندوق توقّع»: everything the bot sent this student — fixes for problems they hit and answers to
 * questions that were delayed — inside the app, so it reaches students who never linked Telegram.
 */
/** «🚦 الدور»: is the AI open, and if not, roughly when it's back and how many are waiting (no personal data). */
let gateCache: { at: number; body: Awaited<ReturnType<typeof gateStatus>> } | null = null;
app.get("/api/ai-status", async (_req, res, next) => {
  try {
    if (!gateCache || Date.now() - gateCache.at > 30_000) {
      if (cloud.cloudMode) await refreshAiShared().catch(() => {});
      gateCache = { at: Date.now(), body: await gateStatus() };
    }
    res.set("cache-control", "no-store").json(gateCache.body);
  } catch (e) {
    next(e);
  }
});
app.get("/api/inbox", async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    if (!cloud.cloudMode) return res.json({ notices: [], answers: [], telegram: false });
    const [notices, answers, link] = await Promise.all([
      ops.inboxNotices(who.id).catch(() => []),
      aiQueue.mine(who.id).catch(() => []),
      cloud.admin!.from("telegram_links").select("user_id").eq("user_id", who.id).is("opted_out_at", null).maybeSingle().then((r) => !!r.data, () => false),
    ]);
    res.json({ notices, answers, telegram: link });
  } catch (e) {
    next(e);
  }
});
app.post("/api/inbox/seen", json, async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    const ids = z.array(z.string().uuid()).max(20).safeParse(req.body?.ids);
    if (!ids.success) return res.status(400).json({ error: "bad_meta" });
    await Promise.all([ops.dismissNotices(who.id, ids.data), aiQueue.markSeen(who.id, ids.data)]).catch(() => {});
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

app.post("/api/learn", json, async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    const b = LearnBody.safeParse(req.body);
    if (!b.success) return res.status(400).json({ error: "bad_meta" });
    const d = b.data;
    if ((d.action === "explain" && !d.lesson.trim()) || (d.action === "ask" && d.question.trim().length < 2)) return res.status(400).json({ error: "bad_meta" });
    if (d.sourceId && d.action !== "quiz") return res.status(400).json({ error: "source_only_for_quiz" });
    if (d.system === "azhar" && SHARIA_RE.test(d.subject)) return res.status(422).json({ error: "sharia_needs_book" });
    if (inExamBlackout()) return res.status(423).json({ error: "exam_blackout" });
    const stage = { thanaweya: "Egyptian Thanaweya Amma", azhar: "Al-Azhar secondary", bac: "Egyptian Baccalaureate", university: "Egyptian university" }[d.system] + (d.track ? ` — ${d.track}` : "");
    // Analytics + knowledge-gap signal: which subjects/lessons students study without files.
    if (cloud.cloudMode) cloud.logActivity(who.id, "learn", { action: d.action, system: d.system, track: d.track.slice(0, 80), subject: d.subject.slice(0, 80), lesson: d.lesson.slice(0, 120) });
    if (d.action === "ask") {
      const r = await academicTurn({ uid: who.id, channel: "website", text: d.question, subject: d.subject, lesson: d.lesson, curriculumKey: d.curriculumKey, subjectKey: d.subjectKey, lang: d.lang, analysisId: null });
      if (!r.ok) return res.status(r.error === "quota_exceeded" ? 402 : r.error === "rate_limited" ? 429 : r.error === "ai_error" ? 502 : 400).json({ error: r.message === "sharia_needs_book" ? "sharia_needs_book" : r.error });
      return res.json({ text: r.reply, general: true, quota: cloud.cloudMode ? await cloud.quotaStatus(who.id) : quota.status(who.id) });
    }
    if (!guard.allow(`learn:${who.id}`, 40)) return res.status(429).json({ error: "rate_limited" });
    let kind: "tutor" | "tutor_daily" = "tutor";
    if (!(await charge(who, "tutor"))) {
      kind = "tutor_daily";
      if (!(await charge(who, "tutor_daily"))) return res.status(402).json({ error: "quota_exceeded" });
    }
    try {
      if (d.action === "quiz") {
        let source: { file: UploadedFile; label: string; year: string; kind: string; official: boolean } | undefined;
        let sourceMeta: { id: string; label: string; year: string; kind: string; official: boolean } | undefined;
        if (d.sourceId) {
          const approved = await bank.fetchApprovedSource(d.sourceId);
          if (!approved) { await refundKind(who, kind); return res.status(404).json({ error: "source_not_found" }); }
          const expectedLevel = d.system === "university" ? "university" : "thanaweya";
          if (approved.item.level !== expectedLevel || bank.subjectKey(approved.item.subject) !== bank.subjectKey(d.subject) ||
              (d.system === "university" && approved.item.faculty_id !== d.track)) {
            await refundKind(who, kind);
            return res.status(422).json({ error: "source_mismatch" });
          }
          if (approved.item.mimetype !== "application/pdf") { await refundKind(who, kind); return res.status(422).json({ error: "source_pdf_only" }); }
          if (approved.buffer.length > 15 * 1024 * 1024) { await refundKind(who, kind); return res.status(413).json({ error: "source_too_large" }); }
          const pages = await pdfPageCount(approved.buffer);
          if (pages > 50) { await refundKind(who, kind); return res.status(413).json({ error: "source_too_large" }); }
          const label = [approved.item.subject, approved.item.track, approved.item.professor].filter(Boolean).join(" · ");
          const sourceKind = approved.item.kind ?? "exam";
          source = { file: { buffer: approved.buffer, mimetype: approved.item.mimetype, originalname: label + "-" + approved.item.year + ".pdf" }, label, year: approved.item.year, kind: sourceKind, official: approved.item.official };
          sourceMeta = { id: approved.item.id, label, year: approved.item.year, kind: sourceKind, official: approved.item.official };
        }
        const set = await withBudget(generalQuiz({ stage, subject: d.subject, lesson: d.lesson, count: 6, lang: d.lang, focusConcept: d.focusConcept, source }), 120_000);
        if (set.questions.length < 2) throw new AnalysisError("bad_output", "too few verified questions");
        const attemptId = await learning.createAttempt(who.id, { system: d.system, track: d.track, curriculumKey: d.curriculumKey, subjectKey: d.subjectKey, subject: d.subject, lesson: d.lesson, source: sourceMeta }, set.questions);
        return res.json({ quiz: { id: attemptId, coverage_note: set.coverage_note, questions: learning.publicQuestions(set.questions) }, label: generalLabel(d.lang), quota: cloud.cloudMode ? await cloud.quotaStatus(who.id) : quota.status(who.id) });
      }
      const text = await withBudget(generalLearn({ action: d.action, stage, subject: d.subject, lesson: d.lesson, question: "", history: [], lang: d.lang }), 90_000);
      res.json({ text: `${generalLabel(d.lang)}\n\n${text}`, general: true, quota: cloud.cloudMode ? await cloud.quotaStatus(who.id) : quota.status(who.id) });
    } catch (err) {
      await refundKind(who, kind);
      if (err instanceof AnalysisError) return res.status(errorStatus(err)).json({ error: err.code });
      throw err;
    }
  } catch (e) {
    next(e);
  }
});

/* ───────── «✨ جرّب من غير تسجيل»: one real explanation before sign-up ───────── */
const oneLine = (s: string) => s.replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim();
const TryBody = z.object({
  system: z.enum(["thanaweya", "azhar", "bac", "university"]),
  subject: z.string().transform(oneLine).pipe(z.string().min(2).max(120)),
  lesson: z.string().transform(oneLine).pipe(z.string().min(2).max(160)),
});
/**
 * «حساب بكلمة سر» — sign-up that sends NO email. Supabase's mail allows ~60 a day, and every code-login
 * spends one: once it ran out, new students saw the page but could not get in. The server creates the
 * account already confirmed; the app then signs in with the password. Off with PASSWORD_SIGNUP=0.
 * The code login stays for existing accounts and for a forgotten password.
 */
const SignupBody = z.union([
  z.object({ email: z.string().trim().toLowerCase().email().max(200), password: z.string().min(6).max(72) }),
  // «📱 برقم الموبايل»: the number becomes an internal sign-in address (no SMS, no mailbox).
  z.object({ phone: z.string().trim().max(30), password: z.string().min(6).max(72) }),
]);
app.post("/api/signup", express.json({ limit: "2kb" }), async (req, res, next) => {
  try {
    if (process.env.PASSWORD_SIGNUP === "0" || !cloud.cloudMode) return res.status(404).json({ error: "off" });
    const b = SignupBody.safeParse(req.body);
    if (!b.success) return res.status(400).json({ error: "bad_input" });
    const byPhone = "phone" in b.data;
    const email = "phone" in b.data ? phoneAlias(b.data.phone) : b.data.email;
    if (!email || (!byPhone && isPhoneAlias(email))) return res.status(400).json({ error: byPhone ? "bad_phone" : "bad_input" });
    // Accounts per network per hour (a school or a dorm shares one IP, so not too tight). Checked BEFORE the phone
    // lookup below, so nobody can test many numbers to learn which ones have an account.
    if (!(await cloud.rateHit(`signup:${ipOf(req)}`, 3600, Number(process.env.SIGNUP_PER_IP_HOUR || 15)))) return res.status(429).json({ error: "rate_limited" });
    // An older student who signed up by email and saved this number: never a 2nd, empty account — send them to email.
    if (byPhone) {
      const { data: owners } = await cloud.admin!.from("profiles").select("email").eq("whatsapp", normalizeEgyptPhone((b.data as { phone: string }).phone)!).limit(5);
      if ((owners as { email: string | null }[] | null)?.some((o) => o.email && !isPhoneAlias(o.email))) return res.status(409).json({ error: "phone_on_email" });
    }
    const { error } = await cloud.admin!.auth.admin.createUser({ email, password: b.data.password, email_confirm: true, user_metadata: { signup: byPhone ? "phone" : "password" } });
    if (error) {
      if (/already|exists|registered/i.test(error.message)) return res.status(409).json({ error: "exists" });
      console.error("signup", error.message);
      return res.status(502).json({ error: "signup_failed" });
    }
    res.json({ ok: true });
  } catch (e) { next(e); }
});

app.post("/api/try", express.json({ limit: "4kb" }), async (req, res, next) => {
  try {
    const b = TryBody.safeParse(req.body);
    if (!b.success) return res.status(400).json({ error: "bad_meta" });
    const d = b.data;
    if (d.system === "azhar" && SHARIA_RE.test(d.subject)) return res.status(422).json({ error: "sharia_needs_book" });
    if (inExamBlackout()) return res.status(423).json({ error: "exam_blackout" });
    const key = trial.tryKey(d.system, d.subject, d.lesson);
    const hit = trial.cached(key);
    if (hit) return res.json({ text: polishArabic(hit) }); // answers cached before the clean-up pass existed are cleaned too
    // Another server instance may have answered it already (zero tokens): the shared cache.
    const shared = cloud.cloudMode ? await cloud.tryCacheGet(key) : null;
    if (shared) { trial.remember(key, shared); return res.json({ text: polishArabic(shared) }); }
    const visitor = String(req.header("x-visitor-id") || "").slice(0, 64) || `ip:${ipOf(req)}`;
    const slot = trial.take(visitor, ipOf(req));
    if (slot !== "ok") return res.status(429).json({ error: slot === "off" ? "try_closed" : "try_used" });
    // Durable limits across server instances (the in-memory ones above are per instance): the whole site's
    // daily budget and this visitor's tries, counted from rows the server itself writes.
    const [siteToday, mineToday, ipOk] = await Promise.all([
      countToday("try_served"),
      countToday("try_served", visitor),
      // Per network per day, stored in Postgres (a changed visitor id doesn't reset it).
      cloud.cloudMode ? cloud.rateHit(`try:${ipOf(req)}`, 86_400, Number(process.env.TRY_PER_IP || 30)) : Promise.resolve(true),
    ]);
    if (!ipOk) {
      trial.giveBack(visitor, ipOf(req));
      return res.status(429).json({ error: "try_used" });
    }
    // The cloud is on but the count failed: closed rather than unlimited.
    if (cloud.cloudMode && siteToday === null) {
      trial.giveBack(visitor, ipOf(req));
      return res.status(429).json({ error: "try_closed" });
    }
    if ((siteToday ?? 0) >= trial.budget() || (mineToday ?? 0) >= trial.perVisitor()) {
      trial.giveBack(visitor, ipOf(req));
      return res.status(429).json({ error: (siteToday ?? 0) >= trial.budget() ? "try_closed" : "try_used" });
    }
    const stage = { thanaweya: "Egyptian Thanaweya Amma", azhar: "Al-Azhar secondary", bac: "Egyptian Baccalaureate", university: "Egyptian university" }[d.system];
    try {
      const text = await withBudget(trialLesson({ stage, subject: d.subject, lesson: d.lesson }), 65_000);
      const out = `${generalLabel("ar")}\n\n${text}`;
      trial.remember(key, out);
      if (cloud.cloudMode) await cloud.tryCachePut(key, out);
      await recordEvent({ kind: "visit", visitor, path: "try_served", device: "server" } as never, null).catch(() => false);
      res.json({ text: out });
    } catch (err) {
      trial.giveBack(visitor, ipOf(req));
      if (err instanceof AnalysisError) return res.status(errorStatus(err)).json({ error: err.code });
      throw err;
    }
  } catch (e) {
    next(e);
  }
});

/* ───────── Durable diagnostic quiz answers ───────── */
const LearnQuizAnswer = z.object({ index: z.number().int().min(0).max(9), choice: z.number().int().min(0).max(3) });
app.post("/api/learn/quiz/:id/answer", json, async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    if (!guard.allow(`learnquiz:${who.id}`, 60)) return res.status(429).json({ error: "rate_limited" });
    const body = LearnQuizAnswer.safeParse(req.body);
    if (!body.success) return res.status(400).json({ error: "bad_meta" });
    const result = await learning.recordAnswer(who.id, req.params.id, body.data.index, body.data.choice);
    if (result.status === "not_found") return res.status(404).json({ error: "not_found" });
    if (result.status === "invalid_index") return res.status(400).json({ error: "bad_meta" });
    if (result.status === "already_answered") return res.status(409).json({ error: "answer_exists" });
    return res.json(result);
  } catch (e) { next(e); }
});

/* ───────── Resume the student's latest unfinished diagnostic quiz ───────── */
app.get("/api/learn/quiz/active", async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    const id = z.string().uuid().optional().safeParse(req.query.id);
    if (!id.success) return res.status(400).json({ error: "bad_meta" });
    const attempt = await learning.getActiveAttempt(who.id, id.data);
    return res.json({ attempt });
  } catch (e) { next(e); }
});

/* ───────── Owner-only history of saved diagnostic quizzes ───────── */
app.get("/api/learn/quiz/history", async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    const history = await learning.listAttemptHistory(who.id, 20);
    return res.json({ history });
  } catch (e) { next(e); }
});

/* ───────── Evidence-based learning profile ───────── */
app.get("/api/learn/profile", async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    return res.json({ profile: await learning.getLearningProfile(who.id) });
  } catch (e) { next(e); }
});

/* ───────── «فرّغ دماغك» — free recall checked against the student's own material ───────── */
app.post("/api/recall", json, async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    if (inExamBlackout()) return res.status(423).json({ error: "exam_blackout" });
    const b = z.object({
      analysisId: z.string().max(80),
      topicId: z.string().max(40),
      text: z.string().min(20).max(4000),
      lang: z.enum(["ar", "en", "mixed"]).default("ar"),
      topic: z.object({ name: z.string().max(200), key_points: z.array(z.string().max(400)).max(12), why: z.string().max(800) }).optional(), // local mode only
    }).safeParse(req.body);
    if (!b.success) return res.status(400).json({ error: "bad_meta" });
    if (!guard.allow(`recall:${who.id}`, 30)) return res.status(429).json({ error: "rate_limited" });
    let topic = b.data.topic;
    if (cloud.cloudMode) {
      const a = await cloud.loadAnalysis(who.id, b.data.analysisId);
      const t = a?.topics.find((x) => x.id === b.data.topicId);
      if (!t) return res.status(404).json({ error: "not_found" });
      topic = { name: t.name, key_points: t.key_points, why: t.why };
    }
    if (!topic || !topic.key_points.length) return res.status(400).json({ error: "no_material" });
    const t = topic;
    // Same allowance as the tutor (one recall check = one tutor question).
    let kind: "tutor" | "tutor_daily" = "tutor";
    if (!(await charge(who, "tutor"))) {
      kind = "tutor_daily";
      if (!(await charge(who, "tutor_daily"))) return res.status(402).json({ error: "quota_exceeded" });
    }
    await runChargedAlready(res, who, kind, async () => ({ check: await checkRecall({ topic: t.name, keyPoints: t.key_points, why: t.why, text: b.data.text, lang: b.data.lang }) }));
  } catch (e) {
    next(e);
  }
});

/* ───────── «ارفع المادة كاملة»: whole book → parts → merge (cloud only; progress lives in book_jobs) ───────── */
const BOOK_MAX_BYTES = 50 * 1024 * 1024;

app.post("/api/book/start", json, async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    if (!cloud.cloudMode) return res.status(400).json({ error: "local_mode" });
    const b = z.object({
      operationId: z.string().uuid().optional(),
      parentId: z.string().uuid().optional(),
      file: z.object({ path: z.string().max(300), mimetype: z.literal("application/pdf"), name: z.string().max(200) }),
      lang: z.enum(["ar", "en", "mixed"]).default("ar"),
      topicNames: z.array(z.string().max(200)).max(30).default([]),
      analysisId: z.string().max(64).optional(),
    }).safeParse(req.body);
    if (!b.success) return res.status(400).json({ error: "bad_meta" });
    if (!guard.allow(`bookstart:${who.id}`, 20)) return res.status(429).json({ error: "rate_limited" });
    void cloud.sweepBookJobs(who.id).catch(() => {});
    let buf: Buffer;
    try {
      buf = await cloud.downloadOwn(who.id, b.data.file.path, BOOK_MAX_BYTES);
    } catch (e) {
      return res.status(400).json({ error: uploadErrorCode(e) });
    }
    let pages: number;
    try {
      pages = await pdfPageCount(buf);
    } catch {
      await cloud.removeUploads(who.id, [b.data.file]).catch(() => {});
      return res.status(400).json({ error: "unreadable" });
    }
    const parent = b.data.parentId ? await cloud.getBookJob(who.id, b.data.parentId) : undefined;
    if (b.data.parentId && (!parent || parent.status !== "done")) {
      await cloud.removeUploads(who.id, [b.data.file]).catch(() => {});
      return res.status(404).json({ error: "parent_unavailable" });
    }
    if (!pages) return res.status(400).json({ error: "unreadable" });
    const hashes = await fingerprintPages(buf).catch(() => undefined);
    const parts = editionParts(planParts(pages, buf.length), hashes, parent ?? undefined);
    parts[0].sourceHash = createHash("sha256").update(buf).digest("hex");
    let job: Awaited<ReturnType<typeof cloud.createBookJob>>;
    try {
      // Same file uploaded again (a mis-tap, a reload): open the book already read / being read.
      const same = parent ? null : await cloud.findSameBook(who.id, parts[0].sourceHash).catch(() => null);
      if (same) cloud.logActivity(who.id, "book_same_file", { job: same.id, status: same.status });
      job = same ?? await cloud.createBookJob(b.data.operationId ?? randomUUID(), { user_id: who.id, path: b.data.file.path,
        name: b.data.file.name.replace(/\.pdf$/i, ""), pages, parts, lang: parent?.lang ?? b.data.lang,
        topic_names: parent?.topic_names ?? b.data.topicNames, analysis_id: parent ? parent.analysis_id : b.data.analysisId ?? null });
    } catch (e) {
      console.error("book job create failed", (e as Error).message);
      return res.status(503).json({ error: "book_unavailable" });
    }
    if (!job || job.path !== b.data.file.path) await cloud.removeUploads(who.id, [b.data.file]).catch(() => {});
    if (!job) return res.status(402).json({ error: "quota_exceeded" });
    res.json({ job: { id: job.id, pages: job.pages, status: job.status, parts: job.parts.map(({ from, to, status, reused, result }) => ({ from, to, status, reused, result })) } });
  } catch (e) {
    next(e);
  }
});

/** One part = one AI call. Idempotent: a finished part just returns its saved result. */
app.post("/api/book/part", json, async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    const b = z.object({ jobId: z.string().uuid(), index: z.number().int().min(0).max(200) }).safeParse(req.body);
    if (!b.success) return res.status(400).json({ error: "bad_meta" });
    const job = await cloud.getBookJob(who.id, b.data.jobId);
    if (!job || job.status !== "running") return res.status(404).json({ error: "not_found" });
    const part = job.parts[b.data.index];
    if (!part) return res.status(400).json({ error: "bad_meta" });
    if (part.status === "done") return res.json({ index: b.data.index, result: part.result });
    if (!guard.allow(`bookpart:${who.id}`, 60)) return res.status(429).json({ error: "rate_limited" });
    const t0 = Date.now();
    try {
      const buf = await cloud.downloadOwn(who.id, job.path, BOOK_MAX_BYTES);
      const slice = await extractPages(buf, part.from, part.to);
      const out = await withBudget(summarizeBook([{ buffer: slice, mimetype: "application/pdf", originalname: `${job.name} p${part.from}-${part.to}.pdf` }], modeOf(job.lang), job.topic_names, { from: part.from, to: part.to, total: job.pages }));
      const { data: saved, error } = await cloud.admin!.rpc("save_book_part", {
        p_user: who.id, p_job: job.id, p_index: b.data.index, p_result: { chapters: out.chapters, unclear: out.unclear },
      });
      if (error) throw error;
      if (!saved) return res.status(409).json({ error: "book_closed" });
      cloud.logActivity(who.id, "ai:book_part", { ms: Date.now() - t0, pages: part.to - part.from + 1, mb: Math.round(slice.length / 1e5) / 10 });
      res.json({ index: b.data.index, result: saved });
    } catch (err) {
      cloud.logActivity(who.id, "ai:book_part_failed", { ms: Date.now() - t0, error: String((err as Error).message).slice(0, 200) });
      if (err instanceof AnalysisError) return res.status(errorStatus(err)).json({ error: err.code });
      throw err;
    }
  } catch (e) {
    next(e);
  }
});

/** Merge every finished part into one whole-book guide, delete the source file, close the job. */
app.post("/api/book/finish", json, async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    const b = z.object({ jobId: z.string().uuid() }).safeParse(req.body);
    if (!b.success) return res.status(400).json({ error: "bad_meta" });
    const job = await cloud.getBookJob(who.id, b.data.jobId);
    if (!job) return res.status(404).json({ error: "not_found" });
    if (job.status === "done") return res.json({ book: job.result });
    if (job.status !== "running") return res.status(409).json({ error: "book_closed" });
    const done = job.parts.filter((p) => p.status === "done").map((p) => p.result as { chapters: BookSummary["chapters"]; unclear: string[] });
    if (done.length === 0) {
      const { data: failed, error } = await cloud.admin!.rpc("fail_unreadable_book", { p_user: who.id, p_job: job.id });
      if (error) throw error;
      if (!failed) return res.status(409).json({ error: "book_changed" });
      await cloud.removeUploads(who.id, [{ path: job.path, mimetype: "application/pdf", name: job.name }]).catch(() => {});
      return res.status(422).json({ error: "unreadable" });
    }
    const chapters = done.flatMap((d) => d.chapters);
    const missing = job.parts.filter((p) => p.status !== "done").map((p) => `${p.from}–${p.to}`);
    let merged: BookMerge;
    try {
      merged = await withBudget(mergeBook(chapters, modeOf(job.lang), job.topic_names, job.name), 120_000);
    } catch {
      merged = { title: job.name, overview: "", study_order: chapters.map((c) => c.title), highest_yield: [] };
    }
    const parentId = job.parts[0]?.parentId;
    const parent = parentId ? await cloud.getBookJob(who.id, parentId) : null;
    const previous = parent?.result as BookSummary | null;
    const book = {
      relocated: previous?.chapters ? relocatedChapters(previous.chapters, chapters) : [],
      sourceHash: job.parts[0]?.sourceHash,
      parentId: job.parts[0]?.parentId, changes: job.parts[0]?.changes,
      title: merged.title || job.name,
      overview: merged.overview,
      highest_yield: merged.highest_yield,
      chapters,
      study_order: merged.study_order,
      unclear: [...done.flatMap((d) => d.unclear), ...missing.map((r) => (job.lang === "en" ? `Pages ${r} could not be read` : `الصفحات ${r} مقدرناش نقراها`))],
      pages: job.pages,
    };
    await cloud.saveBookJob(job.id, { status: "done", result: book });
    await cloud.removeUploads(who.id, [{ path: job.path, mimetype: "application/pdf", name: job.name }]).catch(() => {});
    res.json({ book });
  } catch (e) {
    next(e);
  }
});

app.post("/api/book/chapter-quiz", json, async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    if (!cloud.cloudMode) return res.status(400).json({ error: "local_mode" });
    if (inExamBlackout()) return res.status(423).json({ error: "exam_blackout" });
    const b = z.object({ bookId: z.string().uuid(), index: z.number().int().nonnegative(),
      system: z.enum(["university", "thanaweya", "azhar", "bac"]) }).safeParse(req.body);
    if (!b.success) return res.status(400).json({ error: "bad_meta" });
    if (!guard.allow(`chapterquiz:${who.id}`, 25)) return res.status(429).json({ error: "rate_limited" });
    const job = await cloud.getBookJob(who.id, b.data.bookId);
    const guide = job?.status === "done" ? job.result as BookSummary : null;
    const chapter = guide?.chapters[b.data.index];
    if (!job || !guide || !chapter) return res.status(404).json({ error: "not_found" });
    const questions = chapterRecall(guide.chapters, b.data.index, job.lang === "en");
    if (!questions.length) return res.status(422).json({ error: "insufficient_terms" });
    const course = job.analysis_id ? await cloud.loadAnalysis(who.id, job.analysis_id) : null;
    const id = await learning.createAttempt(who.id, { system: b.data.system, track: course?.meta.track ?? "",
      subject: (course?.meta.subject || job.name).slice(0,160), lesson: chapter.title.slice(0,200) }, questions);
    res.json({ id });
  } catch (error) { next(error); }
});

app.get("/api/book/job/:id", async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    const job = /^[0-9a-f-]{36}$/i.test(req.params.id) ? await cloud.getBookJob(who.id, req.params.id) : null;
    if (!job) return res.status(404).json({ error: "not_found" });
    res.json({ job: { id: job.id, name: job.name, pages: job.pages, status: job.status, parts: job.parts.map(({ from, to, status, reused, result }) => ({ from, to, status, reused, result: job.status === "running" && status === "done" ? result : undefined })), book: job.status === "done" ? job.result : undefined } });
  } catch (e) {
    next(e);
  }
});

/* ───────────────────────── «صحّحلي» — handwritten answer from a photo ───────────────────────── */

app.post(
  "/api/grade",
  withFiles(4, async (who, files, body, _req, res) => {
    if (inExamBlackout()) return res.status(423).json({ error: "exam_blackout" });
    if (files.length === 0) return res.status(400).json({ error: "no_material" });
    if (!guard.allow(`grade:${who.id}`, 30)) return res.status(429).json({ error: "rate_limited" });
    const question = String(body.question ?? "").slice(0, 2000);
    if (question.length < 3) return res.status(400).json({ error: "bad_meta" });
    const marks = Math.max(1, Math.min(100, Number(body.marks) || 5));
    await runCharged(res, who, "grade", async () => ({
      grade: await gradeAnswer({ files, question, modelAnswer: String(body.modelAnswer ?? "").slice(0, 4000), marks, lang: modeOf(body.lang) }),
    }));
  }),
);

/* ───────────────────────── «سجّل المحاضرة» — recorded lecture → transcript → notes ───────────────────────── */

const LectureMeta = z.object({
  subject: z.string().max(160).optional().default(""),
  level: z.enum(["thanaweya", "university"]).optional().default("university"),
  track: z.string().max(200).optional().default(""),
  lang: z.enum(["ar", "en", "mixed"]).optional().default("ar"),
  /** The subject's ranked topics, so every «مهم» moment can be tied to a topic on the map. */
  topics: z.array(z.object({ id: z.string().max(80), name: z.string().max(200) })).max(40).optional(),
  /** The student confirmed the lecturer allows recording. */
  consent: z.literal(true),
});
async function lectureFlow(res: express.Response, who: Who, audio: UploadedFile, meta: z.infer<typeof LectureMeta>) {
  if (!guard.allow(`audio:${who.id}`, 12)) return res.status(429).json({ error: "rate_limited" });
  // Gemini listens to the recording itself (no speech-to-text step); otherwise use the STT provider.
  const direct = geminiConfigured() && geminiHasQuota() && !!geminiAudioMime(audio.mimetype);
  if (!direct && !sttConfigured() && !isMockMode()) return res.status(503).json({ error: "stt_unconfigured" });
  if (direct) return runCharged(res, who, "audio", async () => ({ notes: await lectureNotes({ audio }, meta), source: "audio" }));
  await runCharged(res, who, "audio", async () => {
    let transcript: Transcript;
    try {
      transcript = sttConfigured() ? await transcribe(audio.buffer, audio.mimetype.split(";")[0], audio.originalname || "lecture.webm", { subject: meta.subject }) : mockTranscript(meta.lang === "en" ? "en" : "ar");
    } catch (e) {
      if (e instanceof SttError) throw new AnalysisError(e.code === "stt_empty" ? "unreadable" : "upstream", e.message);
      throw e;
    }
    const notes = await lectureNotes({ transcript }, meta);
    return { transcript: { text: transcript.text, language: transcript.language, duration: transcript.duration, segments: transcript.segments.slice(0, 2000) }, notes };
  });
}
app.post("/api/lecture", async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    // Cost firewall: a recording → transcript → notes is the heaviest call we make; 10 an hour per student is plenty.
    if (!guard.allow(`lecture:${who.id}`, 10)) return res.status(429).json({ error: "rate_limited" });
    if (cloud.cloudMode) {
      json(req, res, async (err) => {
        if (err) return next(err);
        const ref = z.object({ path: z.string().max(300), mimetype: z.string().max(80), name: z.string().max(200) }).safeParse(req.body?.file);
        const meta = LectureMeta.safeParse(req.body?.meta);
        if (!ref.success || !meta.success || !AUDIO.test(ref.data.mimetype.split(";")[0])) return res.status(400).json({ error: "bad_meta" });
        try {
          const [audio] = await cloud.fetchUploads(who.id, [ref.data], MAX_AUDIO_MB * 1024 * 1024, AUDIO);
          await lectureFlow(res, who, audio, meta.data);
        } catch (e) {
          if (e instanceof Error && /forbidden_path|unsupported_type|missing_file|too_large/.test(e.message)) return res.status(400).json({ error: e.message });
          next(e);
        } finally {
          await cloud.removeUploads(who.id, [ref.data]).catch(() => {});
        }
      });
      return;
    }
    audioUpload.single("audio")(req, res, async (err) => {
      if (err) return next(err);
      let meta;
      try {
        meta = LectureMeta.safeParse(JSON.parse(String(req.body?.meta ?? "{}")));
      } catch {
        return res.status(400).json({ error: "bad_meta" });
      }
      if (!meta.success) return res.status(400).json({ error: meta.error.issues.some((i) => i.path[0] === "consent") ? "consent_required" : "bad_meta" });
      const f = req.file;
      if (!f) return res.status(400).json({ error: "no_material" });
      try {
        await lectureFlow(res, who, f, meta.data);
      } catch (e) {
        next(e);
      }
    });
  } catch (e) {
    next(e);
  }
});

/* «استوديو المحاضرة» from a PDF / slides / photos of the sheet or board. */
app.post(
  "/api/lecture-doc",
  withFiles(20, async (who, files, body, _req, res) => {
    if (files.length === 0) return res.status(400).json({ error: "no_material" });
    if (!guard.allow(`lecdoc:${who.id}`, 20)) return res.status(429).json({ error: "rate_limited" });
    const meta = LectureMeta.omit({ consent: true }).safeParse(body);
    if (!meta.success) return res.status(400).json({ error: "bad_meta" });
    await runCharged(res, who, "scan", async () => ({ notes: await lectureNotes({ files }, meta.data) }));
  }),
);

/* 🎧 Human-voice podcast (Azure Egyptian neural voices). Cached so a replay never costs twice. */
const PodcastBody = z.object({
  lines: z.array(z.object({ speaker: z.enum(["A", "B"]), line: z.string().min(1).max(600) })).min(1).max(60),
  rate: z.number().min(0.7).max(1.5).default(1),
});
const podcastCache = new Map<string, { buf: Buffer; mime: string }>(); // warm-instance cache (local + Vercel)
app.post("/api/podcast-audio", express.json({ limit: "64kb" }), async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    const body = PodcastBody.safeParse(req.body);
    if (!body.success || podcastChars(body.data.lines) > 12_000) return res.status(400).json({ error: "bad_meta" });
    if (!ttsConfigured()) return res.status(503).json({ error: "tts_unconfigured" });
    if (!guard.allow(`voice:${who.id}`, 10)) return res.status(429).json({ error: "rate_limited" });
    const key = podcastKey(body.data.lines, body.data.rate);
    const sendBytes = (a: { buf: Buffer; mime: string }) => res.type(a.mime).setHeader("cache-control", "private, max-age=31536000, immutable").send(a.buf);
    if (cloud.cloudMode) {
      const url = await cloud.cachedPodcastUrl(key);
      if (url) return res.json({ url });
    } else {
      const hit = podcastCache.get(key);
      if (hit) return sendBytes(hit);
    }
    if (!(await charge(who, "voice"))) return res.status(402).json({ error: "quota_exceeded" });
    try {
      const audio = await withBudget(synthesize(body.data.lines, body.data.rate), left(res));
      if (cloud.cloudMode) return res.json({ url: await cloud.storePodcast(key, audio) });
      if (podcastCache.size > 20) podcastCache.delete(podcastCache.keys().next().value!);
      podcastCache.set(key, audio);
      sendBytes(audio);
    } catch (e) {
      await refundKind(who, "voice");
      // Provider messages (URLs, keys' names, raw API text) stay in the logs, never in the response.
      if ((e as Error).message !== "tts_quota") console.error("podcast audio", (e as Error).message);
      return res.status((e as Error).message === "tts_quota" ? 429 : 502).json({ error: (e as Error).message === "tts_quota" ? "tts_quota" : "tts_failed" });
    }
  } catch (e) {
    next(e);
  }
});

/* «🎙️ مدرّس بودكاست»: the tutor's answer, spoken by a natural human-like voice (Gemini / Azure).
   Not counted from the 30 lecture podcasts: the answer itself was already a tutor question.
   Any failure → the app quietly falls back to the device voice. */
const TeacherVoiceBody = z.object({ text: z.string().trim().min(1).max(1200), rate: z.number().min(0.7).max(1.5).default(1) });
const teacherCache = new Map<string, { buf: Buffer; mime: string }>();
app.post("/api/teacher-voice", express.json({ limit: "16kb" }), async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    const body = TeacherVoiceBody.safeParse(req.body);
    if (!body.success) return res.status(400).json({ error: "bad_meta" });
    if (!ttsConfigured()) return res.status(503).json({ error: "tts_unconfigured" });
    if (!guard.allow(`tvoice:${who.id}`, 150)) return res.status(429).json({ error: "rate_limited" });
    const key = podcastKey([{ speaker: "A", line: `teacher:${body.data.text}` }], body.data.rate);
    const send = (a: { buf: Buffer; mime: string }) => res.type(a.mime).setHeader("cache-control", "private, max-age=86400").send(a.buf);
    const hit = teacherCache.get(key);
    if (hit) return send(hit);
    try {
      const audio = await synthesizeTeacher(body.data.text, body.data.rate);
      if (teacherCache.size > 60) teacherCache.delete(teacherCache.keys().next().value!);
      teacherCache.set(key, audio);
      send(audio);
    } catch (e) {
      if ((e as Error).message !== "tts_quota") console.error("teacher voice", (e as Error).message);
      return res.status((e as Error).message === "tts_quota" ? 429 : 502).json({ error: (e as Error).message === "tts_quota" ? "tts_quota" : "tts_failed" });
    }
  } catch (e) {
    next(e);
  }
});

/* ───────────────────────── «مركز التحكم» — admin student management ───────────────────────── */

async function requireAdmin(req: express.Request, res: express.Response) {
  if (!cloud.cloudMode) {
    res.status(400).json({ error: "local_mode" });
    return null;
  }
  const user = await cloud.userFrom(req);
  if (!user) {
    res.status(401).json({ error: "unauthorized" });
    return null;
  }
  const p = await cloud.profileOf(user.id);
  if (p?.role !== "admin") {
    res.status(403).json({ error: "forbidden" });
    return null;
  }
  return user;
}
const uuidOk = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

const KnowledgeSourceCreate = z.object({
  bank_item_id: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(2).max(240),
  source_url: z.string().url().refine((v) => v.startsWith("https://"), "https_required").nullable().optional(),
  publisher: z.string().trim().max(160).nullable().optional(),
  owner_name: z.string().trim().max(160).nullable().optional(),
  source_type: z.enum(["ministry", "azhar", "university", "teacher", "student_contributed", "publisher", "other"]).default("other"),
  system: z.enum(["thanaweya", "azhar", "bac", "university", "general"]).default("general"),
  track: z.string().trim().max(160).nullable().optional(),
  university_id: z.string().max(80).nullable().optional(),
  faculty_id: z.string().max(80).nullable().optional(),
  subject: z.string().trim().max(160).nullable().optional(),
  subject_key: z.string().trim().max(180).nullable().optional(),
  lesson: z.string().trim().max(200).nullable().optional(),
  source_year: z.string().trim().max(30).nullable().optional(),
  rights_status: z.enum(["unknown", "link_only", "open_license_verified", "permission_granted", "public_domain_verified", "restricted"]).default("unknown"),
  license_name: z.string().trim().max(160).nullable().optional(),
  license_url: z.string().url().refine((v) => v.startsWith("https://"), "https_required").nullable().optional(),
  permission_evidence: z.string().trim().max(3000).nullable().optional(),
}).superRefine((value, ctx) => {
  if (["open_license_verified", "permission_granted", "public_domain_verified"].includes(value.rights_status) && !value.permission_evidence?.trim()) {
    ctx.addIssue({ code: "custom", path: ["permission_evidence"], message: "rights_evidence_required" });
  }
});
const KnowledgeSourceReview = z.object({
  verification_status: z.enum(["pending", "verified", "rejected"]).optional(),
  rights_status: z.enum(["unknown", "link_only", "open_license_verified", "permission_granted", "public_domain_verified", "restricted"]).optional(),
  official: z.boolean().optional(),
  permission_evidence: z.string().trim().max(3000).nullable().optional(),
  admin_notes: z.string().trim().max(2000).nullable().optional(),
});
app.get("/api/admin/knowledge/sources", async (req, res, next) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    const status = typeof req.query.status === "string" ? req.query.status : "";
    if (status && !["pending", "verified", "rejected"].includes(status)) return res.status(400).json({ error: "bad_status" });
    let query = cloud.admin!.from("knowledge_sources").select("*").order("created_at", { ascending: false }).limit(100);
    if (status) query = query.eq("verification_status", status);
    const { data, error } = await query;
    if (error) throw error;
    res.json({ items: data ?? [] });
  } catch (e) { next(e); }
});
app.post("/api/admin/knowledge/sources", json, async (req, res, next) => {
  try {
    const me = await requireAdmin(req, res);
    if (!me) return;
    const parsed = KnowledgeSourceCreate.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "bad_source", details: parsed.error.flatten() });
    const { data, error } = await cloud.admin!.from("knowledge_sources").insert({
      ...parsed.data,
      verification_status: "pending",
      official: false,
      verified_by: null,
      verified_at: null,
      created_by: me.id,
    }).select("*").single();
    if (error) throw error;
    cloud.logActivity(me.id, "knowledge_source_created", { source_id: data.id, source_type: data.source_type });
    res.status(201).json({ item: data });
  } catch (e) { next(e); }
});
app.patch("/api/admin/knowledge/sources/:id", json, async (req, res, next) => {
  try {
    const me = await requireAdmin(req, res);
    if (!me) return;
    if (!uuidOk(req.params.id)) return res.status(400).json({ error: "bad_id" });
    const parsed = KnowledgeSourceReview.safeParse(req.body);
    if (!parsed.success || Object.keys(parsed.data ?? {}).length === 0) return res.status(400).json({ error: "bad_review" });
    const db = cloud.admin!;
    const { data: current, error: readError } = await db.from("knowledge_sources").select("id,verification_status,official,rights_status,permission_evidence").eq("id", req.params.id).maybeSingle();
    if (readError) throw readError;
    if (!current) return res.status(404).json({ error: "not_found" });
    const status = parsed.data.verification_status ?? current.verification_status;
    const official = parsed.data.official ?? current.official;
    const rights = parsed.data.rights_status ?? current.rights_status;
    const evidence = parsed.data.permission_evidence ?? current.permission_evidence;
    if (["open_license_verified", "permission_granted", "public_domain_verified"].includes(rights) && !evidence?.trim()) {
      return res.status(422).json({ error: "rights_evidence_required" });
    }
    if (official && status !== "verified") return res.status(422).json({ error: "official_requires_verification" });
    const update: Record<string, unknown> = { ...parsed.data, updated_at: new Date().toISOString() };
    if (parsed.data.verification_status === "verified") {
      update.verified_by = me.id;
      update.verified_at = new Date().toISOString();
    } else if (parsed.data.verification_status) {
      update.verified_by = null;
      update.verified_at = null;
      update.official = false;
    }
    const { data, error } = await db.from("knowledge_sources").update(update).eq("id", req.params.id).select("*").single();
    if (error) throw error;
    cloud.logActivity(me.id, "knowledge_source_reviewed", { source_id: data.id, verification_status: data.verification_status, official: data.official, rights_status: data.rights_status });
    res.json({ item: data });
  } catch (e) { next(e); }
});

app.get("/api/admin/students", async (req, res, next) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    const [items, totals] = await Promise.all([
      cloud.adminStudents({ search: String(req.query.q ?? "").slice(0, 80), status: String(req.query.status ?? "") }),
      cloud.adminStudentTotals().catch((e: Error) => { console.error("studentTotals", e.message); return null; }),
    ]);
    res.json({ items, totals });
  } catch (e) {
    next(e);
  }
});
app.get("/api/admin/students/:id", async (req, res, next) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    if (!uuidOk(req.params.id)) return res.status(400).json({ error: "bad_id" });
    const d = await cloud.adminStudent(req.params.id);
    if (!d) return res.status(404).json({ error: "not_found" });
    res.json({ ...d, story: studentStory(d.journey, d.tickets, d.ops) });
  } catch (e) {
    next(e);
  }
});
const AdminAction = z.object({
  action: z.enum(["suspend", "unsuspend", "activate", "deactivate", "reset_devices", "max_devices", "delete", "temp_password"]),
  reason: z.string().max(300).optional(),
  days: z.number().int().min(1).max(400).optional(),
  n: z.number().int().min(1).max(5).optional(),
  confirm: z.string().max(200).optional(),
});
app.post("/api/admin/students/:id", json, async (req, res, next) => {
  try {
    const me = await requireAdmin(req, res);
    if (!me) return;
    const id = req.params.id;
    const body = AdminAction.safeParse(req.body);
    if (!uuidOk(id) || !body.success) return res.status(400).json({ error: "bad_meta" });
    const target = await cloud.profileOf(id);
    if (!target) return res.status(404).json({ error: "not_found" });
    const a = body.data;
    if (id === me.id && ["suspend", "delete", "deactivate"].includes(a.action)) return res.status(400).json({ error: "self" });
    if (target.role === "admin" && ["suspend", "delete"].includes(a.action)) return res.status(400).json({ error: "is_admin" });
    let out: Record<string, unknown> = { ok: true };
    if (a.action === "suspend") await cloud.adminSetStatus(id, "suspended", a.reason ?? null);
    else if (a.action === "unsuspend") await cloud.adminSetStatus(id, "active", null);
    else if (a.action === "activate") out = { ok: true, paid_until: await cloud.adminActivate(id, a.days) };
    else if (a.action === "deactivate") await cloud.adminDeactivate(id);
    else if (a.action === "temp_password") {
      // «📱 نسي كلمة السر»: a phone account has no email and no SMS — the admin gives a one-time password on
      // WhatsApp. Only for phone accounts (email accounts reset themselves with the email code). Shown once, never logged.
      const email = (target as { email?: string | null }).email;
      if (!isPhoneAlias(email)) return res.status(400).json({ error: "not_phone_account" });
      const password = String(randomInt(10_000_000, 100_000_000));
      const { error } = await cloud.admin!.auth.admin.updateUserById(id, { password });
      if (error) return res.status(502).json({ error: "reset_failed" });
      out = { ok: true, password };
    }
    else if (a.action === "reset_devices") await cloud.adminResetDevices(id);
    else if (a.action === "max_devices") await cloud.adminSetMaxDevices(id, a.n ?? 2);
    else if (a.action === "delete") {
      if (a.confirm !== "DELETE") return res.status(400).json({ error: "confirm_required" });
      await cloud.adminDelete(id);
    }
    if (a.action !== "delete") cloud.logActivity(id, `admin:${a.action}`, { by: me.email ?? me.id, reason: a.reason ?? null, days: a.days ?? null });
    // The student hears about it instantly by email.
    const notice: Partial<Record<string, NoticeKind>> = { activate: "activated", suspend: "suspended", unsuspend: "unsuspended", deactivate: "deactivated" };
    const kind = notice[a.action];
    // …and on Telegram; every admin gets a confirmation on Telegram + email.
    if (kind) out.notified = await accountChanged(id, kind, { appUrl: appUrlOf(req), byAdmin: me.id, via: "panel", note: a.reason ?? null }).catch((e) => { console.error("notice", e); return null; });
    res.json(out);
  } catch (e) {
    next(e);
  }
});
const appUrlOf = (req: express.Request) => (process.env.APP_URL || `https://${req.header("host")}`).replace(/\/$/, "");
/** «إلغاء التحليل»: stops the analysis on the server and refunds the credit (once). */
/**
 * «⏳ مراحل التحليل الحقيقية»: the waiting app (or a student who left and came back) asks where their analysis
 * really is. Only the student's own job; nothing known (old job, local mode) → { stage: null } and the app
 * keeps its own calm wording. Elapsed seconds are real (from when the server received it), never a fake %.
 */
app.get("/api/analyze/progress", async (req, res, next) => {
  try {
    // Light on purpose (polled every few seconds): only who is asking — the job is checked to be theirs below.
    if (!cloud.cloudMode) return res.json({ stage: null });
    const user = await cloud.userFrom(req);
    if (!user) return res.status(401).json({ error: "unauthorized" });
    const id = String(req.query.id ?? "").slice(0, 80);
    if (!id) return res.status(400).json({ error: "bad_meta" });
    const p = await progress.getStage(id, user.id);
    res.setHeader("Cache-Control", "no-store");
    if (!p) return res.json({ stage: null });
    res.json({ stage: p.stage, part: p.part ?? null, parts: p.parts ?? null, topics: p.topics ?? [], attempt: p.attempt ?? null, elapsed: Math.max(0, Math.round((Date.now() - p.startedAt) / 1000)) });
  } catch (e) {
    next(e);
  }
});
app.post("/api/analyze/cancel", json, async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    if (!cloud.cloudMode) return res.json({ status: "local" });
    const id = String(req.body?.id ?? "").slice(0, 80);
    if (!id) return res.status(400).json({ error: "bad_meta" });
    res.json({ status: await cloud.cancelJob(who.id, id), quota: await cloud.quotaStatus(who.id) });
  } catch (e) {
    next(e);
  }
});
/** The student just sent a receipt → admins get it on Telegram with one-tap ✅/❌ (automation). */
app.post("/api/payments/submitted", json, async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    if (!cloud.cloudMode) return res.json({ ok: false });
    const id = String(req.body?.id ?? "");
    if (!uuidOk(id)) return res.status(400).json({ error: "bad_meta" });
    if (!guard.allow(`paysubmit:${who.id}`, 10)) return res.status(429).json({ error: "rate_limited" });
    // Only the student's own payment, and the «استلمنا طلبك» emails once per payment: a retried or repeated
    // call used to email the admins (and the student) again each time, from the Resend quota sign-in codes need.
    const { data: mine } = await cloud.admin!.from("payments").select("id").eq("id", id).eq("user_id", who.id).maybeSingle();
    if (!mine) return res.status(404).json({ error: "not_found" });
    const firstTime = await cloud.claimOnce(`payrecv:${id}`, who.id);
    const [alerted] = await Promise.all([
      alertNewPayment(id, who.id).catch(() => 0), // claimed once inside
      firstTime ? paymentReceived(id, who.id, appUrlOf(req)).catch((e) => console.error("payment received", e)) : Promise.resolve(),
    ]);
    res.json({ ok: true, alerted });
  } catch (e) {
    next(e);
  }
});

/** The student just sent a support message (inserted from the browser) → admins on Telegram + email, «وصلتنا رسالتك» to the student. */
app.post("/api/support/submitted", json, async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    if (!cloud.cloudMode) return res.json({ ok: false });
    const id = String(req.body?.id ?? "");
    if (!uuidOk(id)) return res.status(400).json({ error: "bad_meta" });
    const { data } = await cloud.admin!.from("tickets").select("user_id").eq("id", id).maybeSingle();
    if ((data as { user_id: string } | null)?.user_id !== who.id) return res.status(404).json({ error: "not_found" });
    if (!guard.allow(`ticketnote:${who.id}`, 10)) return res.json({ ok: false });
    await ticketReceived(id, appUrlOf(req));
    await ops.onTicket(id, appUrlOf(req));
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});
/** The student writes again inside an existing ticket (a conversation, not a new ticket). */
const FollowUpBody = z.object({ id: z.string().uuid(), text: z.string().trim().min(2).max(4000) });
app.post("/api/support/message", json, async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    if (!cloud.cloudMode) return res.status(503).json({ error: "offline" });
    const b = FollowUpBody.safeParse(req.body);
    if (!b.success) return res.status(400).json({ error: "bad_meta" });
    if (!guard.allow(`ticketmsg:${who.id}`, 20)) return res.status(429).json({ error: "rate_limited" });
    const r = await studentFollowUp(b.data.id, who.id, b.data.text, appUrlOf(req));
    if (!r.ok) return res.status(r.error === "not_found" ? 404 : r.error === "expired" ? 409 : 500).json({ error: r.error ?? "failed" });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});
/* ── «⭐ آراء المشتركين»: real reviews for the landing + payment pages, written by paying students ── */
app.get("/api/testimonials", async (_req, res, next) => {
  try {
    if (!cloud.cloudMode) return res.json({ items: [] });
    res.set("cache-control", "public, max-age=120");
    res.json(await reviews.publicReviews().catch(() => ({ items: [], stats: { count: 0, avg: 0 } })));
  } catch (e) {
    next(e);
  }
});
app.get("/api/review", async (req, res, next) => {
  try {
    const who = await identify(req, res);
    if (!who) return;
    if (!cloud.cloudMode) return res.json({ eligible: false, done: false, subscriber: false });
    res.json(await reviews.reviewState(who.id));
  } catch (e) {
    next(e);
  }
});
const ReviewBody = z.object({ rating: z.number().int().min(1).max(5), comment: z.string().max(600).default(""), public_ok: z.boolean().default(false) });
app.post("/api/review", json, async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    if (!cloud.cloudMode) return res.status(503).json({ error: "offline" });
    const b = ReviewBody.safeParse(req.body);
    if (!b.success) return res.status(400).json({ error: "bad_meta" });
    if (!guard.allow(`review:${who.id}`, 5)) return res.status(429).json({ error: "rate_limited" });
    const r = await reviews.saveReview(who.id, b.data);
    if (!r.ok) return res.status(r.error === "not_eligible" ? 403 : 409).json({ error: r.error });
    const p = await cloud.emailProfile(who.id).catch(() => null);
    const name = (p as { full_name?: string | null } | null)?.full_name || "طالب";
    const stars = "★".repeat(b.data.rating) + "☆".repeat(5 - b.data.rating);
    await tellAdmins({
      appUrl: appUrlOf(req),
      subject: `${stars} تقييم جديد من ${name}`,
      text: `${stars} ${name} قيّم توقّع${b.data.comment.trim() ? `:\n«${b.data.comment.trim().slice(0, 400)}»` : "."}\n\n${r.published ? "✅ وافق ينتشر، وظهر دلوقتي في أول صفحة وصفحة الدفع. تقدر تخفيه من الإدارة ← الدعم ← آراء الطلاب." : b.data.rating <= 3 ? "⚠️ تقييم قليل: كلّمه وشوف إيه اللي مضايقه." : "🔒 مش عايز كلامه يتنشر — ده بينك وبينه بس."}`,
    }).catch(() => null);
    res.json(r);
  } catch (e) {
    next(e);
  }
});
/** «⭐ ننشر كلامك؟» — the student's own yes/no (+ optional stars). */
const QuoteBody = z.object({ id: z.string().uuid(), ok: z.boolean(), rating: z.number().int().min(1).max(5).optional() });
app.post("/api/support/quote", json, async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    if (!cloud.cloudMode) return res.status(503).json({ error: "offline" });
    const b = QuoteBody.safeParse(req.body);
    if (!b.success) return res.status(400).json({ error: "bad_meta" });
    const r = await studentQuoteAnswer(b.data.id, who.id, b.data, appUrlOf(req));
    if (!r.ok) return res.status(r.error === "not_found" ? 404 : 409).json({ error: r.error ?? "failed" });
    res.json(r);
  } catch (e) {
    next(e);
  }
});
/** «⭐ اطلب إذنه ننشر كلامه» from a support conversation (admin). */
app.post("/api/admin/tickets/:id/quote-ask", json, async (req, res, next) => {
  try {
    const me = await requireAdmin(req, res);
    if (!me) return;
    const id = req.params.id;
    const text = typeof req.body?.text === "string" ? req.body.text : "";
    if (!uuidOk(id) || text.trim().length < 5) return res.status(400).json({ error: "bad_meta" });
    res.json(await askQuoteConsent(id, text, { appUrl: appUrlOf(req), byAdmin: me.id }));
  } catch (e) {
    next(e);
  }
});
/** «📜 قدّم تظلم رسمي» on a request the 48-hour clock closed unsolved. */
const AppealBody = z.object({ id: z.string().uuid(), text: z.string().trim().min(5).max(3800) });
app.post("/api/support/appeal", json, async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    if (!cloud.cloudMode) return res.status(503).json({ error: "offline" });
    const b = AppealBody.safeParse(req.body);
    if (!b.success) return res.status(400).json({ error: "bad_meta" });
    if (!guard.allow(`appeal:${who.id}`, 5)) return res.status(429).json({ error: "rate_limited" });
    const r = await appealTicket(b.data.id, who.id, b.data.text, appUrlOf(req));
    if (!r.ok) return res.status(r.error === "not_found" ? 404 : 409).json({ error: r.error ?? "failed" });
    res.json(r);
  } catch (e) {
    next(e);
  }
});
/** The student opened the conversation (read receipt for the team). */
/* ───────── «🔔 إشعارات على الموبايل» (Web Push): replies and fixes reach students who aren't on Telegram ───────── */
app.get("/api/push/key", async (_req, res, next) => {
  try {
    res.json({ key: cloud.cloudMode ? await pushPublicKey() : null });
  } catch (e) {
    next(e);
  }
});
app.post("/api/push/subscribe", json, async (req, res, next) => {
  try {
    const who = await identify(req, res);
    if (!who) return;
    if (!validSub(req.body?.subscription)) return res.status(400).json({ error: "bad_meta" });
    if (!guard.allow(`push:${who.id}`, 20)) return res.status(429).json({ error: "rate_limited" });
    await subscribePush(who.id, req.body.subscription);
    // A first «it works» so the student sees exactly what a notification from توقّع looks like.
    const test = await pushStudent(who.id, { title: "🔔 الإشعارات اشتغلت", text: "أي رد من فريق توقّع أو حل لمشكلة هيوصلك هنا على طول، حتى لو الموقع مقفول.", tag: "tw-hello" }).catch(() => false);
    res.json({ ok: true, test });
  } catch (e) {
    next(e);
  }
});
app.post("/api/push/unsubscribe", json, async (req, res, next) => {
  try {
    const who = await identify(req, res);
    if (!who) return;
    if (typeof req.body?.endpoint === "string") await unsubscribePush(who.id, req.body.endpoint);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

app.post("/api/support/read", json, async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    const id = String(req.body?.id ?? "");
    if (!uuidOk(id) || !cloud.cloudMode) return res.status(400).json({ error: "bad_meta" });
    res.json({ ok: await studentRead(id, who.id) });
  } catch (e) {
    next(e);
  }
});
/** «مشكلتك اتحلت؟» — yes closes it (with a rating), no reopens it with what is still wrong. */
const ResolveBody = z.object({ id: z.string().uuid(), solved: z.boolean(), text: z.string().max(4000).optional(), rating: z.number().int().min(1).max(5).optional() });
app.post("/api/support/resolve", json, async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    if (!cloud.cloudMode) return res.status(503).json({ error: "offline" });
    const b = ResolveBody.safeParse(req.body);
    if (!b.success) return res.status(400).json({ error: "bad_meta" });
    if (!guard.allow(`ticketres:${who.id}`, 20)) return res.status(429).json({ error: "rate_limited" });
    const r = await studentResolve(b.data.id, who.id, b.data, appUrlOf(req));
    if (!r.ok) return res.status(r.error === "not_found" ? 404 : 400).json({ error: r.error ?? "failed" });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});
/** An admin opened a ticket → the student's tracker shows «👀 فريق الدعم شاف رسالتك». */
app.post("/api/admin/ticket-seen", json, async (req, res, next) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    const id = String(req.body?.id ?? "");
    if (!uuidOk(id)) return res.status(400).json({ error: "bad_meta" });
    await markTicketSeen(id);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});
/** The admin answers from the panel: saved with the service role, then Telegram + «تم الرد» email; the panel shows where it reached. */
const TicketReplyBody = z.object({ id: z.string().uuid(), reply: z.string().max(4000), status: z.enum(["answered", "resolve", "closed"]) });
app.post("/api/admin/ticket-reply", json, async (req, res, next) => {
  try {
    const me = await requireAdmin(req, res);
    if (!me) return;
    const b = TicketReplyBody.safeParse(req.body);
    if (!b.success) return res.status(400).json({ error: "bad_meta" });
    if (b.data.status === "answered" && b.data.reply.trim().length < 2) return res.status(400).json({ error: "empty_reply" });
    // «اتحلت» (and the old «اقفل») asks the student to confirm; only the student closes the conversation.
    const r = await answerTicket(b.data.id, b.data.reply, { appUrl: appUrlOf(req), byAdmin: me.id, resolve: b.data.status !== "answered" });
    if (!r.ok) return res.status(r.error === "not_found" ? 404 : 500).json({ error: r.error ?? "failed" });
    res.json(r);
  } catch (e) {
    next(e);
  }
});
/** «✉️ ابعتله رسالة»: the team writes first to ONE student (Telegram + email + their «الدعم»). */
app.post("/api/admin/students/:id/message", json, async (req, res, next) => {
  try {
    const me = await requireAdmin(req, res);
    if (!me) return;
    const id = req.params.id;
    const text = typeof req.body?.text === "string" ? req.body.text : "";
    if (!uuidOk(id) || text.trim().length < 3 || text.length > 4000) return res.status(400).json({ error: "bad_meta" });
    if (!(await cloud.profileOf(id))) return res.status(404).json({ error: "not_found" });
    if (!guard.allow(`adminmsg:${me.id}`, 60)) return res.status(429).json({ error: "rate_limited" });
    res.json(await messageStudent(id, text, { appUrl: appUrlOf(req), byAdmin: me.id }));
  } catch (e) {
    next(e);
  }
});
/** The admin answered a ticket from the panel → the student gets the reply on Telegram + email. */
app.post("/api/admin/ticket-replied", json, async (req, res, next) => {
  try {
    const me = await requireAdmin(req, res);
    if (!me) return;
    const id = String(req.body?.id ?? "");
    if (!uuidOk(id)) return res.status(400).json({ error: "bad_meta" });
    const r = await ticketAnswered(id, { appUrl: appUrlOf(req), byAdmin: me.id });
    res.json({ ok: !!r && (r.tg || r.push || r.email), ...(r ?? {}) });
  } catch (e) {
    next(e);
  }
});

/** «نظرة عامة» for the admin panel: live numbers + automation switches. */
app.get("/api/admin/overview", async (req, res, next) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    let statsError: string | null = null;
    // The raw database text stays in the server log; the panel gets a short code it explains in Arabic.
    const [stats, auto, chats] = await Promise.all([adminStats().catch((e: Error) => { statsError = "stats_failed"; console.error("adminStats", e.message); return null; }), automation(), adminChats().catch(() => [])]);
    const { data: jobs } = await cloud.admin!.from("analysis_jobs").select("id,user_id,status,error,created_at").in("status", ["failed", "refunded", "running"]).order("created_at", { ascending: false }).limit(15);
    res.json({ stats, statsError, automation: auto, adminTelegram: chats.length, jobs: jobs ?? [] });
  } catch (e) {
    next(e);
  }
});
const AutomationBody = z.object({ admin_payment_alerts: z.boolean(), daily_admin_report: z.boolean(), expiry_reminders: z.boolean(), auto_refund_stuck: z.boolean(), weekly_digest: z.boolean(), ops_bot: z.boolean(), room_daily: z.boolean() }).partial();
app.post("/api/admin/automation", json, async (req, res, next) => {
  try {
    const me = await requireAdmin(req, res);
    if (!me) return;
    const b = AutomationBody.safeParse(req.body);
    if (!b.success) return res.status(400).json({ error: "bad_meta" });
    const value = { ...(await automation()), ...b.data };
    const { error } = await cloud.admin!.from("app_settings").upsert({ key: "automation", value, updated_at: new Date().toISOString(), updated_by: me.id });
    if (error) return res.status(503).json({ error: "migration_0025" });
    res.json({ automation: value });
  } catch (e) {
    next(e);
  }
});
/** «شغّلها دلوقتي» — run an automation on demand from the panel. */
app.post("/api/admin/automation/run", json, async (req, res, next) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    const what = String(req.body?.what ?? "");
    if (what === "report") return res.json({ sent: await dailyAdminReport(new Date(), true) });
    if (what === "expiry") return res.json({ sent: await expiryReminders(new Date(), appUrlOf(req)) });
    if (what === "improve") return res.json({ sent: await weeklyImprovement(new Date(), appUrlOf(req), true) });
    if (what === "weekly") return res.json({ sent: await sendWeeklyDigests(new Date(), true) });
    if (what === "ops") return res.json(await ops.sweep(appUrlOf(req)));
    if (what === "team") return res.json(await team.runTeam(appUrlOf(req), new Date(), { force: true }));
    if (what === "room") return res.json({ sent: (await roomDaily.postDailyQuestions(new Date())) + (await roomDaily.weeklyRoomDigests(new Date(), true)) });
    if (what === "sweep") {
      const r = await cloud.sweepStuckJobs();
      await Promise.all(r.users.map((u) => analysisRefunded(u, appUrlOf(req))));
      return res.json({ refunded: r.refunded, done: r.done });
    }
    res.status(400).json({ error: "bad_meta" });
  } catch (e) {
    next(e);
  }
});

/** Called by the admin panel right after approving/rejecting a payment (those run as RPCs from the browser). */
app.post("/api/admin/notify", json, async (req, res, next) => {
  try {
    const me = await requireAdmin(req, res);
    if (!me) return;
    const id = String(req.body?.userId ?? "");
    const kind = req.body?.kind as NoticeKind;
    if (!uuidOk(id) || !["activated", "rejected"].includes(kind)) return res.status(400).json({ error: "bad_meta" });
    const note = typeof req.body?.note === "string" ? req.body.note.slice(0, 500) : null;
    const amount = typeof req.body?.amount === "number" ? req.body.amount : null;
    const r = await accountChanged(id, kind, { appUrl: appUrlOf(req), byAdmin: me.id, via: "panel", note, amount });
    res.json({ ok: r.student.email || r.student.tg || r.student.push, ...r });
  } catch (e) {
    next(e);
  }
});
const Broadcast = z.object({
  subject: z.string().trim().min(3).max(120),
  text: z.string().trim().min(10).max(5000),
  audience: z.enum(["all", "paid", "free"]).default("all"),
  test: z.boolean().default(false),
});
/** «إعلان لكل الطلاب» — email an update to every student at once (or a test copy to yourself). */
/** An announcement too big for one day's email quota: the rest go out a batch a day until everyone has it. */
const BC_KEY = "bc|pending";
interface PendingBroadcast { subject: string; text: string; audience: "all" | "paid" | "free"; appUrl: string; day: string; left: string[] }
async function continueBroadcast(): Promise<number> {
  const st = memory.store;
  if (!st) return 0;
  const p = (await st.getMany([BC_KEY])).get(BC_KEY) as PendingBroadcast | undefined;
  if (!p?.left?.length || p.day === cairoDay()) return 0; // once a day, never twice on the same day
  const cap = Number(process.env.BROADCAST_MAX || 60);
  const now = new Set(p.left.slice(0, cap));
  const list = (await cloud.announcementRecipients(p.audience)) as unknown as ProfileRow[];
  const msgs = list.filter((r) => r.email && !isPhoneAlias(r.email) && now.has(r.id)).map((r) => ({ to: r.email!, ...announcementEmail(r, p.subject, p.text, p.appUrl), unsubscribeUrl: unsubscribeUrl(p.appUrl, r.id) }));
  const sent = msgs.length ? await sendBatch(msgs) : 0;
  if (msgs.length && sent === 0) return 0; // email down: keep the batch for tomorrow
  await st.put(BC_KEY, { ...p, day: cairoDay(), left: p.left.slice(cap) });
  return sent;
}

app.post("/api/admin/broadcast", json, async (req, res, next) => {
  try {
    const me = await requireAdmin(req, res);
    if (!me) return;
    const b = Broadcast.safeParse(req.body);
    if (!b.success) return res.status(400).json({ error: "bad_meta" });
    const appUrl = appUrlOf(req);
    let list: ProfileRow[];
    if (b.data.test) {
      const p = await cloud.emailProfile(me.id);
      list = p ? [p] : [];
    } else list = (await cloud.announcementRecipients(b.data.audience)) as unknown as ProfileRow[];
    const msgs = list.filter((p) => p.email && !isPhoneAlias(p.email)).map((p) => ({ to: p.email!, ...announcementEmail(p, b.data.subject, b.data.text, appUrl), unsubscribeUrl: unsubscribeUrl(appUrl, p.id) }));
    // Login codes share the same Resend quota (free plan: 100/day). Never let an announcement starve sign-in.
    const cap = Number(process.env.BROADCAST_MAX || 60);
    // Over the daily cap: email the first `cap` students now (Telegram still reaches everyone) instead of refusing.
    const capped = !b.data.test && msgs.length > cap;
    const allEmails = msgs.length;
    if (capped) {
      // The rest are emailed automatically on the next days (cron → continueBroadcast), within the daily cap.
      const left = list.filter((p) => p.email && !isPhoneAlias(p.email)).slice(cap).map((p) => p.id);
      await memory.store?.put(BC_KEY, { subject: b.data.subject, text: b.data.text, audience: b.data.audience, appUrl, day: cairoDay(), left } satisfies PendingBroadcast).catch(() => {});
      msgs.splice(cap);
    }
    const [sent, tg] = await Promise.all([
      sendBatch(msgs),
      broadcastTelegram(b.data.test ? { onlyUser: me.id } : { audience: b.data.audience }, b.data.subject, b.data.text, appUrl).catch((e: Error) => { console.error("broadcast tg", e.message); return { sent: 0, total: 0 }; }),
    ]);
    if (!b.data.test) cloud.logActivity(me.id, "admin:broadcast", { subject: b.data.subject, audience: b.data.audience, sent, telegram: tg.sent });
    res.json({ ok: true, sent, total: allEmails, capped: capped ? cap : 0, telegram: tg.sent, telegramTotal: tg.total, configured: !!process.env.RESEND_API_KEY, telegramConfigured: tgConfigured(), emailError: sent < msgs.length ? lastBatchError : null });
  } catch (e) {
    next(e);
  }
});

/** Leak trace: paste leaked text → find the account whose invisible fingerprint it carries. */
app.post("/api/admin/trace", json, async (req, res, next) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    const prefix = String(req.body?.prefix ?? "").toLowerCase();
    res.json({ items: await cloud.adminTrace(prefix) });
  } catch (e) {
    next(e);
  }
});

/* ───────────────────────── «بنك امتحانات الدفعة» ───────────────────────── */

app.get("/api/bank", async (req, res, next) => {
  try {
    const q = req.query;
    const items = await bank.search({
      level: typeof q.level === "string" ? q.level : undefined,
      university: typeof q.university === "string" ? q.university : undefined,
      faculty: typeof q.faculty === "string" ? q.faculty : undefined,
      subject: typeof q.subject === "string" ? q.subject.slice(0, 160) : undefined,
      track: typeof q.track === "string" ? q.track.slice(0, 200) : undefined,
      kind: typeof q.kind === "string" ? q.kind.slice(0, 20) : undefined,
    });
    res.json({ items });
  } catch (e) {
    next(e);
  }
});

const BankMeta = z.object({
  kind: z.enum(["exam", "lecture", "syllabus", "notes"]).default("exam"),
  level: z.enum(["thanaweya", "university"]),
  university_id: z.string().max(60).nullable().default(null),
  faculty_id: z.string().max(60).nullable().default(null),
  track: z.string().max(200).nullable().default(null),
  subject: z.string().trim().min(1).max(160),
  professor: z.string().trim().max(120).nullable().default(null),
  year: z.string().trim().min(2).max(20),
  term: z.string().trim().max(60).nullable().default(null),
});

app.post("/api/bank", async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    if (!guard.allow(`bankup:${who.id}`, 30)) return res.status(429).json({ error: "rate_limited" });
    if (cloud.cloudMode) {
      json(req, res, async (err) => {
        if (err) return next(err);
        const meta = BankMeta.safeParse(req.body?.meta);
        const file = z.object({ path: z.string().max(300), mimetype: z.string().regex(ALLOWED), bytes: z.number().int().min(1).max(MAX_FILE_MB * 1024 * 1024) }).safeParse(req.body?.file);
        if (!meta.success || !file.success) return res.status(400).json({ error: "bad_meta" });
        try {
          res.json(await bank.contribute(who.id, meta.data, file.data));
        } catch (e) {
          next(e);
        }
      });
      return;
    }
    upload.single("file")(req, res, async (err) => {
      if (err) return next(err);
      let metaRaw: unknown;
      try {
        metaRaw = JSON.parse(String(req.body?.meta ?? "{}"));
      } catch {
        return res.status(400).json({ error: "bad_meta" });
      }
      const meta = BankMeta.safeParse(metaRaw);
      const f = req.file;
      if (!meta.success || !f) return res.status(400).json({ error: "bad_meta" });
      res.json(await bank.contribute(who.id, meta.data, { buffer: f.buffer, mimetype: f.mimetype, bytes: f.size }));
    });
  } catch (e) {
    next(e);
  }
});

app.get("/api/bank/:id/file", async (req, res, next) => {
  try {
    const who = await identify(req, res);
    if (!who) return;
    if (!guard.allow(`bankdl:${who.id}`, 80)) return res.status(429).json({ error: "rate_limited" });
    const link = await bank.bigFileLink(req.params.id);
    if (link) return res.redirect(302, link);
    const f = await bank.fetchFile(req.params.id);
    if (!f) return res.status(404).json({ error: "not_found" });
    res.setHeader("content-type", f.mimetype);
    res.setHeader("x-file-name", encodeURIComponent(f.name));
    res.send(f.buffer);
  } catch (e) {
    next(e);
  }
});

/* ───────────────────────── «تحدّي الدفعة» challenges ───────────────────────── */

const CreateChallenge = z.object({
  analysisId: z.string().max(64),
  subject: z.string().min(1).max(160),
  title: z.string().max(160).optional(),
  questions: Generation.shape.mock_exam.shape.questions.optional(), // local mode only
});

app.post("/api/challenges", json, async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    if (!guard.allow(`chcreate:${who.id}`, 20)) return res.status(429).json({ error: "rate_limited" });
    const body = CreateChallenge.safeParse(req.body);
    if (!body.success) return res.status(400).json({ error: "bad_meta" });
    let source = body.data.questions ?? [];
    if (cloud.cloudMode) {
      const a = await cloud.loadAnalysis(who.id, body.data.analysisId); // ownership enforced
      if (!a) return res.status(404).json({ error: "not_found" });
      source = a.mock_exam.questions;
    }
    const qs = challenges.pickQuestions(source);
    if (qs.length < 3) return res.status(422).json({ error: "not_enough_questions" });
    const id = await challenges.createChallenge(who.id, body.data.subject, body.data.title || body.data.subject, qs);
    res.json({ id });
  } catch (e) {
    next(e);
  }
});

/* ───────── «👨‍👩‍👦 ولي الأمر»: the student's private link → the parent sees the week and can pay for the child ───────── */
/** «✅ التوقعات اتحققت؟»: public, real numbers from students' post-exam logs (hidden until there's enough). */
app.get("/api/proof", async (_req, res, next) => {
  try {
    if (!cloud.cloudMode) return res.json({ ready: false, students: 0, questions: 0, hit: 0, subjects: [] });
    res.set("cache-control", "public, max-age=300");
    res.json(await proofs.proof());
  } catch (e) {
    next(e);
  }
});
/** «👨‍👩‍👧 خصم الإخوات»: a sibling's checkout checks that the brother/sister behind the family link is subscribed. */
app.get("/api/family/:token", async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    const t = String(req.params.token);
    const uid = parent.familyUid(t) ?? parent.parentUid(t); // links sent before the split still give the discount
    if (!uid || uid === who.id || !cloud.cloudMode) return res.json({ ok: false });
    const { data } = await cloud.admin!.from("profiles").select("full_name,paid_until").eq("id", uid).maybeSingle();
    const p = data as { full_name: string | null; paid_until: string | null } | null;
    // A real (approved) payment, not the 24 h provisional day: the sibling discount can't spread from nothing.
    const { count: approved } = await cloud.admin!.from("payments").select("id", { count: "exact", head: true }).eq("user_id", uid).eq("status", "approved");
    const ok = !!p?.paid_until && new Date(p.paid_until).getTime() > Date.now() && (approved ?? 0) > 0;
    res.json({ ok, name: ok ? (p!.full_name ?? "").trim().split(/\s+/)[0] ?? "" : "" });
  } catch (e) {
    next(e);
  }
});
app.get("/api/parent-link", async (req, res, next) => {
  try {
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    res.json({ token: parent.parentToken(who.id) });
  } catch (e) {
    next(e);
  }
});
app.get("/api/parent/:token", async (req, res, next) => {
  try {
    if (!cloud.cloudMode) return res.status(503).json({ error: "offline" });
    if (!guard.allow(`parentview:${ipOf(req)}`, 120)) return res.status(429).json({ error: "rate_limited" });
    const uid = parent.parentUid(String(req.params.token));
    if (!uid) return res.status(404).json({ error: "not_found" });
    res.json({ ...(await parent.parentReport(uid)), familyToken: parent.familyToken(uid), bot: await botUsername().catch(() => null) });
  } catch (e) {
    next(e);
  }
});
const ParentPayBody = z.object({
  plan_code: z.enum(["exam_pass", "monthly", "all"]),
  method: z.enum(["vodafone_cash", "instapay"]),
  sender: z.string().trim().min(3).max(80),
  receipt: z.string().max(2_400_000).regex(/^data:image\/(jpeg|png|webp);base64,/),
});
app.post("/api/parent/:token/pay", express.json({ limit: "2600kb" }), async (req, res, next) => {
  try {
    if (!cloud.cloudMode) return res.status(503).json({ error: "offline" });
    const uid = parent.parentUid(String(req.params.token));
    if (!uid) return res.status(404).json({ error: "not_found" });
    if (!guard.allow(`parentpay:${uid}`, 4) || !guard.allow(`parentpayip:${ipOf(req)}`, 8)) return res.status(429).json({ error: "rate_limited" });
    // Across serverless instances too: a leaked parent link must not flood the payments queue and the admins.
    if (!(await cloud.rateHit(`parentpay:${uid}`, 86_400, 6))) return res.status(429).json({ error: "rate_limited" });
    const b = ParentPayBody.safeParse(req.body);
    if (!b.success) return res.status(400).json({ error: "bad_meta" });
    const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(b.data.receipt)!;
    const receipt = Buffer.from(m[2], "base64");
    if (receipt.length < 2000) return res.status(400).json({ error: "bad_receipt" });
    const id = await parent.parentPayment(uid, { plan_code: b.data.plan_code, amount_egp: planPrice(b.data.plan_code as PlanCode), method: b.data.method, sender: b.data.sender, receipt, type: m[1] });
    await Promise.all([alertNewPayment(id, uid).catch(() => 0), paymentReceived(id, uid, appUrlOf(req)).catch((e) => console.error("parent payment received", e))]);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

app.get("/api/challenges/:id", async (req, res, next) => {
  try {
    const c = await challenges.getPublic(req.params.id);
    if (!c) return res.status(404).json({ error: "not_found" });
    res.json(c);
  } catch (e) {
    next(e);
  }
});

const Attempt = z.object({ name: z.string().min(1).max(40), answers: z.array(z.number().int().min(-1).max(9)).max(challenges.MAX_QUESTIONS), seconds: z.number().nullable().optional() });
app.post("/api/challenges/:id/attempt", json, async (req, res, next) => {
  try {
    if (!guard.allow(`attempt:${ipOf(req)}`, 40)) return res.status(429).json({ error: "rate_limited" });
    const body = Attempt.safeParse(req.body);
    if (!body.success) return res.status(400).json({ error: "bad_meta" });
    const r = await challenges.submit(req.params.id, body.data.name, body.data.answers, body.data.seconds ?? null);
    if (!r) return res.status(404).json({ error: "not_found" });
    res.json(r);
  } catch (e) {
    next(e);
  }
});

/* ───────────────────────── email reminders (Vercel cron, every 15 min) ───────────────────────── */

/**
 * One retry from «⏳ طابور التحليل»: the real work behind analysisQueue.processNext.
 * The retry runs as the student's analysis job (status «running», marked charged after the charge), so a
 * function killed mid-retry is refunded once by the sweep instead of keeping the charge while the queue
 * charges again on the next attempt. The time budget counts from the start of the call (downloads included).
 */
async function runQueuedAnalysis(row: analysisQueue.QueueRow, startedAt = Date.now()): Promise<analysisQueue.RunOutcome> {
  const parsed = AnalyzeMeta.safeParse(row.meta);
  if (!parsed.success) return { ok: false, code: "bad_meta", retry: false };
  if (await cloud.loadAnalysis(row.user_id, row.job_id).catch(() => null)) return { ok: true }; // already made
  // An earlier attempt killed with its function: refund it now (it is still «running» and charged).
  await cloud.sweepStuckJobs(6 * 60_000, row.user_id).catch(() => null);
  // Someone (the app's own retry, or a parallel worker) is running this very job right now: try later.
  if (!(await cloud.restartJob(row.job_id))) return { ok: false, code: "upstream: job_running", retry: true };
  const fail = async (out: analysisQueue.RunOutcome & { ok: false }) => {
    await cloud.finishJob(row.job_id, "failed", out.code);
    return out;
  };
  let files: UploadedFile[];
  try {
    files = (await shrinkToFit(await cloud.fetchUploads(row.user_id, row.refs, MAX_RAW_MB * 1024 * 1024), MAX_TOTAL_MB * 1024 * 1024)).files;
  } catch (e) {
    const code = (e as Error).message;
    return fail({ ok: false, code: code === "missing_file" ? code : `upload_fetch: ${code}`.slice(0, 200), retry: false });
  }
  let meta = parsed.data;
  const used = await bank.similarExams(
    { level: meta.level, university: meta.university_id, faculty: meta.faculty_id, subject: meta.subject, professor: meta.teacher, skipYears: meta.files.map((f) => /(?:19|20)\d\d/.exec(f.label)?.[0] ?? "").filter(Boolean) },
    { files: Math.min(3, MAX_FILES - files.length), bytes: MAX_TOTAL_MB * 1024 * 1024 - files.reduce((n, f) => n + f.buffer.length, 0) - 1024 * 1024 },
  ).catch(() => null);
  if (used?.files.length) {
    files = [...files, ...used.files];
    meta = { ...meta, files: [...meta.files, ...used.metas] };
  }
  if (!(await cloud.consume(row.user_id, "analysis"))) return fail({ ok: false, code: "quota_exceeded", retry: false });
  // Charged: from now on a killed function is refunded by the sweep. (Cancelled meanwhile → give it back.)
  if (!(await cloud.markCharged(row.job_id))) {
    await cloud.refund(row.user_id, "analysis");
    return { ok: false, code: "cancelled", retry: false };
  }
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), Math.max(30_000, budgetLeft(startedAt) - 15_000));
  try {
    const onStage = progress.stageWriter(row.job_id, row.user_id);
    onStage?.({ stage: "received", attempt: row.attempts + 1 });
    const result = await analyze(files, meta, abort.signal, { onStage });
    result.id = row.job_id;
    if (used?.used.length) result.bankUsed = used.used;
    if (!(await cloud.claimJob(row.job_id, "saving"))) return { ok: false, code: "cancelled", retry: false }; // the cancel refunded it
    await cloud.saveAnalysis(row.user_id, result, meta.examDate);
    await brain.remember(row.user_id, result.id, files);
    if (result.readNote) await cloud.refund(row.user_id, "analysis").catch(() => {}); // partial = free
    await cloud.finishJob(row.job_id, "done");
    onStage?.({ stage: "done" });
    return { ok: true };
  } catch (err) {
    // Our own time budget aborts with AnalysisError("aborted"): that is a timeout worth retrying, not a cancel.
    const code = abort.signal.aborted ? "timeout" : err instanceof AnalysisError ? err.code : "internal";
    const out = { ok: false as const, code: `${code}: ${(err as Error)?.message ?? ""}`.slice(0, 200), retry: analysisQueue.QUEUEABLE.has(code) || code === "timeout" };
    // Refund exactly once: not if a cancel already did; if the refund itself fails, the job stays «running»
    // (charged) for the sweep to refund, and the next attempt waits for that.
    progress.setStage(row.job_id, row.user_id, { stage: out.retry ? "queued" : "failed" });
    if (!(await cloud.claimJob(row.job_id, "refunding"))) return { ...out, retry: false };
    if (!(await cloud.refund(row.user_id, "analysis"))) return out;
    return fail(out);
  } finally {
    clearTimeout(timer);
  }
}
/** Worker for «⏳ طابور التحليل» (woken by the heartbeat and the daily cron; one analysis per call). */
app.post("/api/internal/analysis-queue", async (req, res, next) => {
  try {
    const secret = process.env.CRON_SECRET;
    if (!secret || req.header("authorization") !== `Bearer ${secret}`) return res.status(401).json({ error: "unauthorized" });
    if (!cloud.cloudMode) return res.json({ ran: false });
    const appUrl = (process.env.APP_URL || `https://${req.header("host")}`).replace(/\/$/, "");
    const out = await analysisQueue.processNext(appUrl, (row) => runQueuedAnalysis(row, res.locals.t0 as number | undefined));
    // More waiting? Wake the next worker (each gets its own time budget).
    if (out.ran) await analysisQueue.kick(appUrl).catch(() => false);
    res.json(out);
  } catch (e) {
    next(e);
  }
});
app.get("/api/cron/reminders", async (req, res, next) => {
  try {
    const secret = process.env.CRON_SECRET;
    if (!secret || req.header("authorization") !== `Bearer ${secret}`) return res.status(401).json({ error: "unauthorized" });
    if (!cloud.cloudMode) return res.json({ ok: true, skipped: "local mode" });
    // Safety first: a function killed mid-analysis never keeps the student's charge.
    const auto = await automation();
    const jobs = auto.auto_refund_stuck ? await cloud.sweepStuckJobs().catch(() => ({ refunded: 0, done: 0, users: [] as string[] })) : { refunded: 0, done: 0, users: [] as string[] };
    const cronUrl = (process.env.APP_URL || `https://${req.header("host")}`).replace(/\/$/, "");
    // One student's failed notice must not stop everyone else's reminders, reports and queue below.
    await Promise.all(jobs.users.map((u) => analysisRefunded(u, cronUrl).catch((e: Error) => console.error("refund notice", e?.message))));
    // Daily AI health probe: one tiny call per model tier → stored per tier in app_meta (admin + health read it).
    await probeAi().catch(() => null);
    await probeChain().catch(() => null);
    await analysisQueue.kick(cronUrl).catch(() => false);
    const now = new Date();
    const appUrl = (process.env.APP_URL || `https://${req.header("host")}`).replace(/\/$/, "");
    let due: ReturnType<typeof computeDue> = [];
    const sent: { key: string; user_id: string }[] = [];
    let remindersError: string | null = null;
    try {
      const data = await cloud.reminderData(now);
      due = computeDue({ now, appUrl, ...data });
      const emails = new Map(data.profiles.map((p) => [p.id, p.email!]));
      // Reminders share Resend's daily quota with login codes (free plan: 100/day) — cap each run.
      // Unsent ones stay unmarked and go out on the next run. Raise REMINDERS_PER_RUN after upgrading Resend.
      for (const d of due.slice(0, Number(process.env.REMINDERS_PER_RUN || 40))) {
        // Lecture & exam reminders go to Telegram too (daily/weekly have the Telegram «صباح الخير» instead).
        // A phone account has no mailbox: Telegram only, and it's marked done (never retried every run).
        const noMail = isPhoneAlias(emails.get(d.user_id));
        const [ok, tg] = await Promise.all([
          noMail ? Promise.resolve(false) : sendEmail(emails.get(d.user_id)!, d.subject, d.html, { unsubscribeUrl: unsubscribeUrl(appUrl, d.user_id) }).catch(() => false),
          d.kind === "lecture" || d.kind === "exam" ? tellStudent(d.user_id, { kind: "text", body: emailToTelegram(d.subject, d.html) }).catch(() => false) : Promise.resolve(false),
        ]);
        if (ok || tg || noMail) sent.push({ key: d.key, user_id: d.user_id });
      }
    } catch (e) {
      // Logged and reported, and the rest of the cron (mornings, reports, queue…) still runs.
      remindersError = (e as Error)?.message?.slice(0, 200) ?? "failed";
      console.error("reminders", remindersError);
    }
    await cloud.markSent(sent).catch((e: Error) => console.error("reminders markSent", e?.message));
    // Telegram «صباح الخير» — once a day (the cron also runs more often on Pro; the claim keeps it daily).
    const cairoHour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", hourCycle: "h23" }).format(now));
    const telegram = cairoHour >= 6 && cairoHour < 11 ? await sendMornings(now).catch((e: Error) => ({ sent: 0, error: e.message })) : { sent: 0 };
    // Automation: the admin's daily report (evening, Cairo) and renewal reminders.
    const report = await dailyAdminReport(now).catch(() => 0); // once a day per admin (claimed)
    const improve = await weeklyImprovement(now, appUrl).catch((e: Error) => { console.error("improve", e.message); return 0; }); // Saturdays
    const expiry = await expiryReminders(now, appUrl).catch(() => 0);
    const weekly = auto.weekly_digest ? await sendWeeklyDigests(now).catch((e: Error) => { console.error("weekly", e.message); return 0; }) : 0;
    const parentWeekly = tgConfigured() ? await parent.sendParentWeeklies((chat, text) => sendTelegram(chat, { kind: "text", body: text }), siteUrlOf(req), now).catch((e: Error) => { console.error("parent weekly", e.message); return 0; }) : 0;
    // «👥 فريق توقّع» (follow-up + subscriptions) replaced the one-time start nudge and checkout rescue;
    // it runs hourly from the heartbeat, and here as a fallback (it keeps its own hours and memory).
    const start = await team.runTeam(appUrl, now).catch((e: Error) => { console.error("team", e.message); return null; });
    // «💬 أوضة الدفعة» keeps itself alive: سؤال اليوم, Friday summary, one Telegram line per student.
    const room = {
      daily: await roomDaily.postDailyQuestions(now).catch((e: Error) => { console.error("room daily", e.message); return 0; }),
      digests: await roomDaily.weeklyRoomDigests(now).catch((e: Error) => { console.error("room digest", e.message); return 0; }),
      telegram: await roomDaily.telegramRoomDigest(now, appUrl).catch((e: Error) => { console.error("room tg", e.message); return 0; }),
    };
    const queued = await aiQueue.drain(appUrl, 10).catch(() => ({ answered: 0, failed: 0 }));
    const broadcastRest = await continueBroadcast().catch((e: Error) => { console.error("broadcast rest", e.message); return 0; });
    const referralRevoked = await auditReferrals(now).catch((e: Error) => { console.error("referral audit", e.message); return 0; });
    res.json({ ok: true, due: due.length, sent: sent.length, remindersError, telegram, jobs, report, improve, expiry, weekly, parentWeekly, start, room, queued, broadcastRest, referralRevoked });
  } catch (e) {
    next(e);
  }
});

/* ───────────────────────── «💬 أوضة الدفعة» anonymous batch rooms ───────────────────────── */

const ROOM_REFUSAL: Record<string, string> = {
  contact: "ممنوع أرقام تليفونات أو لينكات أو حسابات هنا — عشان محدش يتعرف ومحدش يتنصب عليه 🔒",
  leak: "مفيش امتحانات متسربة ولا بيع هنا. اسألوا بعض في المنهج وتوقّع يساعدكم 💪",
  rude: "خلّي الكلام محترم — الأوضة دي لكل الدفعة 🙏",
  short: "اكتب سؤالك بتفصيل أكتر شوية",
  long: "الرسالة طويلة قوي — اختصرها شوية",
};
const RoomScope = z.enum(["batch", "all"]);

/** The student's rooms: their batch (when the profile has one) and «الكل». */
async function roomsOf(req: express.Request, res: express.Response) {
  if (!cloud.cloudMode) { res.status(503).json({ error: "room_cloud_only" }); return null; }
  const who = await identify(req, res, { needProfile: true });
  if (!who) return null;
  const prof = (await cloud.profileOf(who.id)) as { track?: string | null } | null;
  const batch = roomKey(prof?.track, "batch");
  const pick = (scope: string) => (scope === "all" ? "all" : batch);
  return { who, batch, track: prof?.track ?? null, rooms: batch ? [batch, "all"] : ["all"], pick };
}

app.get("/api/room", async (req, res, next) => {
  try {
    const r = await roomsOf(req, res);
    if (!r) return;
    const scope = RoomScope.catch("batch").parse(req.query.scope);
    const room = r.pick(scope);
    if (!room) return res.json({ scope, room: null, posts: [], hot: [], week: { questions: 0, people: 0 }, hasBatch: false });
    const sort = req.query.sort === "open" ? "open" : "new";
    const subject = typeof req.query.subject === "string" ? req.query.subject.slice(0, 60) : undefined;
    const before = typeof req.query.before === "string" && !Number.isNaN(Date.parse(req.query.before)) ? req.query.before : undefined;
    const me = alias(room, r.who.id);
    res.json({ scope, room: scope, hasBatch: !!r.batch, me, ...(await roomDb.feed(room, r.who.id, { sort, subject, before })) });
  } catch (e) {
    // 0031_batch_room.sql not run yet: say so instead of a generic error.
    if (/room_posts|room_replies|room_marks|does not exist|schema cache/i.test((e as Error).message)) return res.status(503).json({ error: "room_not_ready" });
    next(e);
  }
});

app.get("/api/room/post/:id", async (req, res, next) => {
  try {
    const r = await roomsOf(req, res);
    if (!r) return;
    for (const room of r.rooms) {
      const t = await roomDb.thread(room, String(req.params.id), r.who.id);
      if (t) return res.json({ ...t, scope: room === "all" ? "all" : "batch" });
    }
    res.status(404).json({ error: "not_found" });
  } catch (e) {
    next(e);
  }
});

const RoomPost = z.object({ scope: RoomScope, subject: z.string().max(60).default(""), topic: z.string().max(200).default(""), body: z.string().max(4000) });
app.post("/api/room/post", json, async (req, res, next) => {
  try {
    const r = await roomsOf(req, res);
    if (!r) return;
    const b = RoomPost.safeParse(req.body);
    if (!b.success) return res.status(400).json({ error: "bad_meta" });
    const room = r.pick(b.data.scope);
    if (!room) return res.status(400).json({ error: "no_batch" });
    const m = moderate(b.data.body);
    if (!m.ok) return res.status(422).json({ error: `room_${m.why}`, message: ROOM_REFUSAL[m.why] });
    const subj = moderate(b.data.subject || "عام", 60);
    if (b.data.subject && !subj.ok && subj.why !== "short") return res.status(422).json({ error: `room_${subj.why}`, message: ROOM_REFUSAL[subj.why] });
    if (!guard.allow(`room-post:${r.who.id}`, 6) || (await roomDb.postsToday(r.who.id)) >= 20) return res.status(429).json({ error: "rate_limited" });
    const id = await roomDb.createPost(room, r.who.id, b.data.subject.trim(), m.text, b.data.topic);
    cloud.logActivity(r.who.id, "room_post", { scope: b.data.scope, subject: b.data.subject.slice(0, 60) });
    res.json({ id });
  } catch (e) {
    next(e);
  }
});

const RoomReply = z.object({ post: z.string().uuid(), body: z.string().max(4000) });
app.post("/api/room/reply", json, async (req, res, next) => {
  try {
    const r = await roomsOf(req, res);
    if (!r) return;
    const b = RoomReply.safeParse(req.body);
    if (!b.success) return res.status(400).json({ error: "bad_meta" });
    let post = null;
    for (const room of r.rooms) post = post ?? (await roomDb.postIn(room, b.data.post));
    if (!post) return res.status(404).json({ error: "not_found" });
    const m = moderate(b.data.body, 2000);
    if (!m.ok && m.why !== "short") return res.status(422).json({ error: `room_${m.why}`, message: ROOM_REFUSAL[m.why] });
    const text = m.ok ? m.text : b.data.body.trim();
    if (!text) return res.status(400).json({ error: "bad_meta" });
    if (!guard.allow(`room-reply:${r.who.id}`, 40)) return res.status(429).json({ error: "rate_limited" });
    const id = await roomDb.addReply(post.id, r.who.id, text);
    // «🔔 حد رد على سؤالك» on Telegram — at most once an hour per question, never for your own reply.
    if (post.user_id !== r.who.id && guard.allow(`room-tg:${post.id}`, 1)) {
      const appUrl = (process.env.APP_URL || `https://${req.header("host")}`).replace(/\/$/, "");
      void tellStudent(post.user_id, { kind: "text", body: `🔔 حد من ${post.room === "all" ? "طلاب توقّع" : "دفعتك"} رد على سؤالك${post.subject ? ` في ${post.subject}` : ""}:\n«${text.slice(0, 180)}»\n\nشوف الرد: ${appUrl}/?room=${post.id}` }).catch(() => false);
    }
    res.json({ id });
  } catch (e) {
    next(e);
  }
});

/** «🤖 خلّي توقّع يجاوب»: one AI answer per question, from the tutor quota of whoever asks for it. */
app.post("/api/room/ai", json, async (req, res, next) => {
  try {
    const r = await roomsOf(req, res);
    if (!r) return;
    const id = String((req.body as { post?: string })?.post ?? "");
    let post = null;
    for (const room of r.rooms) post = post ?? (await roomDb.postIn(room, id));
    if (!post) return res.status(404).json({ error: "not_found" });
    if (await roomDb.hasAiReply(post.id)) return res.status(409).json({ error: "already_answered" });
    if (inExamBlackout()) return res.status(423).json({ error: "exam_blackout" });
    if (!guard.allow(`room-ai:${r.who.id}`, 10) || !guard.allow(`room-ai-post:${post.id}`, 1)) return res.status(429).json({ error: "rate_limited" });
    let kind: Kind = "tutor";
    if (!(await charge(r.who, "tutor"))) {
      kind = "tutor_daily";
      if (!(await charge(r.who, "tutor_daily"))) return res.status(402).json({ error: "quota_exceeded" });
    }
    try {
      const q = `${post.subject ? `[المادة: ${post.subject}] ` : ""}${post.body}\n\n(السؤال ده من طالب في أوضة دفعته. جاوب باختصار ووضوح، وفي الآخر سطر واحد يشجّع زمايله يضيفوا لو حد عنده طريقة تانية.)`;
      const text = (await freeAnswer({ stage: stageFromPlace(r.track), question: q, history: [], lang: "ar" })).slice(0, 3900);
      const rid = await roomDb.addReply(post.id, null, text);
      res.json({ id: rid, quota: await cloud.quotaStatus(r.who.id) });
    } catch (e) {
      await refundKind(r.who, kind);
      throw e;
    }
  } catch (e) {
    next(e);
  }
});

const RoomMark = z.object({ id: z.string().uuid(), reason: z.string().max(200).default("") });
app.post("/api/room/vote", json, async (req, res, next) => {
  try {
    const r = await roomsOf(req, res);
    if (!r) return;
    const b = RoomMark.safeParse(req.body);
    if (!b.success) return res.status(400).json({ error: "bad_meta" });
    if (!guard.allow(`room-vote:${r.who.id}`, 200)) return res.status(429).json({ error: "rate_limited" });
    const out = await roomDb.toggleVote(r.rooms, r.who.id, b.data.id);
    if (!out) return res.status(404).json({ error: "not_found" });
    res.json(out);
  } catch (e) {
    next(e);
  }
});
app.post("/api/room/report", json, async (req, res, next) => {
  try {
    const r = await roomsOf(req, res);
    if (!r) return;
    const b = RoomMark.safeParse(req.body);
    if (!b.success) return res.status(400).json({ error: "bad_meta" });
    if (!guard.allow(`room-report:${r.who.id}`, 30)) return res.status(429).json({ error: "rate_limited" });
    if (!(await roomDb.report(r.rooms, r.who.id, b.data.id, b.data.reason))) return res.status(404).json({ error: "not_found" });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});
app.post("/api/room/solve", json, async (req, res, next) => {
  try {
    const r = await roomsOf(req, res);
    if (!r) return;
    const b = z.object({ post: z.string().uuid(), reply: z.string().uuid() }).safeParse(req.body);
    if (!b.success) return res.status(400).json({ error: "bad_meta" });
    for (const room of r.rooms) if (await roomDb.markSolved(room, r.who.id, b.data.post, b.data.reply)) return res.json({ ok: true });
    res.status(404).json({ error: "not_found" });
  } catch (e) {
    next(e);
  }
});
app.post("/api/room/delete", json, async (req, res, next) => {
  try {
    const r = await roomsOf(req, res);
    if (!r) return;
    const b = RoomMark.safeParse(req.body);
    if (!b.success) return res.status(400).json({ error: "bad_meta" });
    if (!(await roomDb.removeOwn(r.rooms, r.who.id, b.data.id))) return res.status(404).json({ error: "not_found" });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

/** Admin «📲 المربوطين بتيليجرام»: who linked the bot, since when, last message, and who stopped it. */
app.get("/api/admin/telegram/links", async (req, res, next) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    if (!cloud.cloudMode) return res.json({ rows: [] });
    const db = cloud.admin!;
    const { data: links, error } = await db.from("telegram_links").select("user_id,username,verified_at,opted_out_at,last_inbound_at").order("verified_at", { ascending: false }).limit(1000);
    if (error) throw new Error(error.message);
    const list = (links as { user_id: string; username: string | null; verified_at: string; opted_out_at: string | null; last_inbound_at: string | null }[]) ?? [];
    const ids = list.map((l) => l.user_id);
    const { data: profs } = ids.length ? await db.from("profiles").select("id,full_name,email,track,plan,paid_until").in("id", ids) : { data: [] };
    const by = new Map(((profs as { id: string; full_name: string | null; email: string | null; track: string | null; plan: string | null; paid_until: string | null }[]) ?? []).map((p) => [p.id, p]));
    res.json({
      rows: list.map((l) => {
        const p = by.get(l.user_id);
        return { user_id: l.user_id, name: p?.full_name ?? null, email: p?.email ?? null, track: p?.track ?? null, paid: !!p?.paid_until && new Date(p.paid_until) > new Date(), username: l.username, linked_at: l.verified_at, last_at: l.last_inbound_at, stopped_at: l.opted_out_at };
      }),
    });
  } catch (e) {
    next(e);
  }
});

/** Admin «🤖 موظف توقّع»: what the bot did in the last 24 h. */
app.get("/api/admin/ops", async (req, res, next) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    if (!cloud.cloudMode) return res.json({ ready: false, today: {}, recent: [], staff: [] });
    const [r, t, schema] = await Promise.all([ops.report(), team.teamReport().catch(() => null), schemaVersion().catch(() => null)]);
    // «🤖 الموظفين»: one ✅/⚠️ card per employee with what it did today (never fails the whole card).
    const cards = await staff(new Date(), { kinds: r.today as Record<string, number>, opsReady: r.ready, team: t, schema: Number(schema) || 0 }).catch((e: Error) => { console.error("staff", e.message); return []; });
    res.json({ ...r, team: t, staff: cards });
  } catch (e) {
    next(e);
  }
});

/** Admin: posts/replies hidden by reports (with the real author) and «رجّعها». */
app.get("/api/admin/room", async (req, res, next) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    res.json(await roomDb.flagged());
  } catch (e) {
    next(e);
  }
});
app.post("/api/admin/room/restore", json, async (req, res, next) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    const id = String((req.body as { id?: string })?.id ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: "bad_meta" });
    await roomDb.restore(id);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

/* «💬 أوضة الدفعة» in the admin panel: every room, every post (hidden too), real authors, moderation, posting. */
const roomFail = (e: unknown, res: express.Response, next: express.NextFunction) =>
  /room_posts|room_replies|does not exist|schema cache/i.test((e as Error).message) ? res.status(503).json({ error: "room_not_ready" }) : next(e);
app.get("/api/admin/room/overview", async (req, res, next) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    res.json(await roomDb.adminOverview((t) => roomKey(t, "batch")));
  } catch (e) {
    roomFail(e, res, next);
  }
});
const RoomKeyQ = z.string().min(1).max(120);
app.get("/api/admin/room/posts", async (req, res, next) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    const room = RoomKeyQ.safeParse(req.query.room);
    if (!room.success) return res.status(400).json({ error: "bad_meta" });
    const filter = z.enum(["all", "open", "hidden", "solved"]).catch("all").parse(req.query.filter);
    const before = typeof req.query.before === "string" && !Number.isNaN(Date.parse(req.query.before)) ? req.query.before : undefined;
    res.json({ posts: await roomDb.adminPosts(room.data, filter, before) });
  } catch (e) {
    roomFail(e, res, next);
  }
});
app.get("/api/admin/room/thread/:id", async (req, res, next) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    if (!uuidOk(String(req.params.id))) return res.status(400).json({ error: "bad_meta" });
    const t = await roomDb.adminThread(String(req.params.id));
    if (!t) return res.status(404).json({ error: "not_found" });
    res.json(t);
  } catch (e) {
    roomFail(e, res, next);
  }
});
app.post("/api/admin/room/hide", json, async (req, res, next) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    const b = z.object({ id: z.string().uuid(), hidden: z.boolean() }).safeParse(req.body);
    if (!b.success) return res.status(400).json({ error: "bad_meta" });
    res.json({ ok: await roomDb.adminSetHidden(b.data.id, b.data.hidden) });
  } catch (e) {
    roomFail(e, res, next);
  }
});
app.post("/api/admin/room/post", json, async (req, res, next) => {
  try {
    const me = await requireAdmin(req, res);
    if (!me) return;
    const b = z.object({ room: RoomKeyQ, body: z.string().trim().min(3).max(4000), subject: z.string().max(60).default("") }).safeParse(req.body);
    if (!b.success) return res.status(400).json({ error: "bad_meta" });
    res.json({ id: await roomDb.adminPost(b.data.room, me.id, b.data.body, b.data.subject) });
  } catch (e) {
    roomFail(e, res, next);
  }
});
app.post("/api/admin/room/reply", json, async (req, res, next) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    const b = z.object({ postId: z.string().uuid(), body: z.string().trim().min(1).max(4000) }).safeParse(req.body);
    if (!b.success) return res.status(400).json({ error: "bad_meta" });
    res.json({ id: await roomDb.addReply(b.data.postId, null, b.data.body) }); // shows as «🤖 توقّع»
  } catch (e) {
    roomFail(e, res, next);
  }
});

/* ───────────────────────── «صوتك بيفرق» suggestions (public, students & parents) ───────────────────────── */

async function voterOf(req: express.Request) {
  const user = cloud.cloudMode ? await cloud.userFrom(req) : null;
  if (user) return { voter: user.id, userId: user.id };
  const visitor = String(req.header("x-visitor-id") || req.header("x-device-id") || "anon").slice(0, 64);
  return { voter: suggestions.voterKey(visitor, ipOf(req)), userId: null };
}

app.get("/api/suggestions", async (req, res, next) => {
  try {
    const { voter } = await voterOf(req);
    res.json({ items: await suggestions.list(req.query.sort === "new" ? "new" : "top", voter) });
  } catch (e) {
    next(e);
  }
});

const NewSuggestion = z.object({
  author_name: z.string().trim().min(1).max(40),
  role: z.enum(["student", "parent", "teacher", "other"]),
  category: z.enum(["feature", "tool", "content", "bug", "other"]),
  title: z.string().trim().min(4).max(120),
  body: z.string().trim().max(1500).optional().default(""),
});
app.post("/api/suggestions", json, async (req, res, next) => {
  try {
    if (!guard.allow(`sugg:${ipOf(req)}`, 6)) return res.status(429).json({ error: "rate_limited" });
    const body = NewSuggestion.safeParse(req.body);
    if (!body.success) return res.status(400).json({ error: "bad_meta" });
    if (/https?:\/\/|www\./i.test(body.data.title + body.data.body)) return res.status(400).json({ error: "no_links" }); // spam guard
    const { voter, userId } = await voterOf(req);
    const item = await suggestions.create({ ...body.data, body: body.data.body || null, author_id: userId }, voter);
    res.json({ item });
  } catch (e) {
    next(e);
  }
});

app.post("/api/suggestions/:id/vote", async (req, res, next) => {
  try {
    if (!/^[0-9a-f-]{36}$/.test(req.params.id)) return res.status(404).json({ error: "not_found" });
    if (!guard.allow(`vote:${ipOf(req)}`, 120)) return res.status(429).json({ error: "rate_limited" });
    const { voter } = await voterOf(req);
    const r = await suggestions.vote(req.params.id, voter);
    if (!r) return res.status(404).json({ error: "not_found" });
    res.json(r);
  } catch (e) {
    next(e);
  }
});

/* One-click unsubscribe (GET from the email footer, POST from Gmail's button). */
const unsubscribe = async (req: express.Request, res: express.Response) => {
  const uid = String(req.query.u || "");
  const t = String(req.query.t || "");
  if (!/^[0-9a-f-]{36}$/.test(uid) || !verifyUnsubscribe(uid, t)) return res.status(400).send("Invalid link");
  if (cloud.cloudMode) await cloud.setEmailPrefs(uid, false);
  if (req.method === "POST") return res.json({ ok: true });
  res.type("html").send(`<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>توقّع</title><body style="font-family:Tahoma,Arial;background:#f1eefc;display:grid;place-items:center;min-height:100vh;margin:0"><div style="background:#fff;padding:28px;border-radius:20px;max-width:420px;text-align:center"><h2>اتوقفت الإيميلات ✓</h2><p>مش هيوصلك تذكيرات تاني. تقدر ترجّعها في أي وقت من «جدولي» جوه المنصة.</p><a href="/" style="color:#6a4ce2">ارجع لتوقّع</a></div></body></html>`);
};
app.get("/api/unsubscribe", unsubscribe);
app.post("/api/unsubscribe", unsubscribe);

/** Welcome email once, right after onboarding. */
app.post("/api/welcome", async (req, res, next) => {
  try {
    if (!cloud.cloudMode) return res.json({ ok: true, skipped: "local" });
    const who = await identify(req, res, { needProfile: true });
    if (!who) return;
    const p = await cloud.emailProfile(who.id);
    if (!p?.email || !(await cloud.claimOnce(`welcome:${who.id}`, who.id))) return res.json({ ok: true, skipped: "sent" });
    const appUrl = (process.env.APP_URL || `https://${req.header("host")}`).replace(/\/$/, "");
    const m = welcomeEmail(p, appUrl);
    await sendEmail(p.email, m.subject, m.html, { unsubscribeUrl: unsubscribeUrl(appUrl, who.id) });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

/** Admin: «🔔 جرّب الإشعارات» — one test on BOTH channels to yourself, with the exact result of each. */
app.post("/api/admin/test-notify", async (req, res, next) => {
  try {
    const me = await requireAdmin(req, res);
    if (!me) return;
    const p = await cloud.emailProfile(me.id);
    const appUrl = appUrlOf(req);
    const emailOk = p?.email ? await sendEmail(p.email, ...((m) => [m.subject, m.html] as const)(testEmail(p, appUrl))).catch(() => false) : false;
    const { data: link } = await cloud.admin!.from("telegram_links").select("chat_id").eq("user_id", me.id).is("opted_out_at", null).maybeSingle();
    let tg: "sent" | "not_linked" | "not_configured" | "failed" = "not_linked";
    let tgError: string | null = null;
    if (!tgConfigured()) tg = "not_configured";
    else if (link) {
      tg = await sendTelegram((link as { chat_id: string }).chat_id, { kind: "text", body: "🔔 تجربة إشعارات توقّع\n\nلو الرسالة دي وصلتك، يبقى كل إشعارات الأدمن (الدفع، التفعيل، الدعم، التقرير) هتوصلك هنا ✅" }).then(() => "sent" as const, (e: Error) => { tgError = e.message.slice(0, 200); return "failed" as const; });
    }
    res.json({
      email: { to: p?.email ?? null, ok: emailOk, configured: !!process.env.RESEND_API_KEY, from: process.env.EMAIL_FROM ?? null, error: emailOk ? null : lastEmailError },
      telegram: { status: tg, error: tgError },
    });
  } catch (e) {
    next(e);
  }
});
/** Admin: send a delivery test to yourself (checks SPF/DKIM/DMARC end to end). */
app.post("/api/admin/test-email", async (req, res, next) => {
  try {
    if (!cloud.cloudMode) return res.status(400).json({ error: "local_mode" });
    const who = await identify(req, res);
    if (!who) return;
    const prof = await cloud.profileOf(who.id);
    if (prof?.role !== "admin") return res.status(403).json({ error: "forbidden" });
    const p = await cloud.emailProfile(who.id);
    if (!p?.email) return res.status(400).json({ error: "no_email" });
    const appUrl = (process.env.APP_URL || `https://${req.header("host")}`).replace(/\/$/, "");
    const m = testEmail(p, appUrl);
    const ok = await sendEmail(p.email, m.subject, m.html);
    res.json({ ok, to: p.email, configured: !!process.env.RESEND_API_KEY, from: process.env.EMAIL_FROM ?? null, error: ok ? null : lastEmailError });
  } catch (e) {
    next(e);
  }
});

/** Admin: is the AI really answering? One tiny call per model tier + the podcast voice. */
app.post("/api/admin/ai-selftest", async (req, res, next) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    if (!geminiConfigured()) return res.json({ configured: false });
    const tiers = await Promise.all((["smart", "fast", "chat"] as const).map((t) => geminiPing(t)));
    let voice: { ok: boolean; ms: number; error: string | null; provider: string | null } = { ok: false, ms: 0, error: null, provider: ttsProvider() };
    if (ttsConfigured()) {
      const t0 = Date.now();
      try {
        const a = await synthesize([{ speaker: "A", line: "أهلًا" }, { speaker: "B", line: "أهلًا بيك" }], 1);
        voice = { ok: a.buf.length > 1000, ms: Date.now() - t0, error: null, provider: ttsProvider() };
      } catch (e) {
        voice = { ok: false, ms: Date.now() - t0, error: String((e as Error).message).slice(0, 300), provider: ttsProvider() };
      }
    }
    res.json({ configured: true, tier: process.env.GEMINI_TIER ?? "paid", tiers, voice });
  } catch (e) {
    next(e);
  }
});

/* ───────────────────────── content reports ───────────────────────── */

const REPORTS_FILE = process.env.REPORTS_FILE || path.resolve("data/reports.jsonl");
app.post("/api/report", json, async (req, res, next) => {
  try {
    if (!guard.allowReport(ipOf(req))) return res.status(429).json({ error: "rate_limited" });
    const { analysisId, itemRef, reason, content } = req.body ?? {};
    const entry = {
      analysisId: String(analysisId ?? "").slice(0, 64),
      itemRef: String(itemRef ?? "").slice(0, 200),
      reason: String(reason ?? "").slice(0, 1000),
      content: String(content ?? "").slice(0, 4000),
    };
    if (cloud.cloudMode) {
      const who = await identify(req, res);
      if (!who) return;
      const tid = await cloud.insertTicket(who.id, "content_report", entry.reason || "—", entry);
      if (entry.itemRef === "tutor_answer") {
        const ans = entry.content.split("\nA: ").slice(1).join("\nA: ");
        const an = (await cloud.loadAnalysis(who.id, entry.analysisId).catch(() => null)) as AnalysisResult | null;
        if (an) await forgetPack(an, ans).catch(() => false);
      }
      if (entry.itemRef === "tutor_answer") await forgetBrain(entry.analysisId, entry.content.split("\nA: ").slice(1).join("\nA: ")).catch(() => {});
      if (tid) await ticketReceived(tid, appUrlOf(req)).catch(() => {});
    } else {
      fs.mkdirSync(path.dirname(REPORTS_FILE), { recursive: true });
      fs.appendFileSync(REPORTS_FILE, JSON.stringify({ at: new Date().toISOString(), ...entry }) + "\n");
    }
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

/* ───────────────────────── static web app (self-hosted / Docker) ───────────────────────── */

const APP_DIST = process.env.APP_DIST || path.resolve("../app/dist");
if (!process.env.VERCEL && fs.existsSync(path.join(APP_DIST, "index.html"))) {
  app.use(
    express.static(APP_DIST, {
      index: "index.html",
      maxAge: "1h",
      setHeaders: (res, file) => {
        if (/\/assets\//.test(file)) res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      },
    }),
  );
  app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(APP_DIST, "index.html")));
}

// JSON errors only — never HTML stack traces.
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (res.headersSent) {
    console.error(err);
    return; // the answer already went out; writing again would throw
  }
  if (err instanceof UnsupportedType) return res.status(415).json({ error: "unsupported_type" });
  if (err instanceof multer.MulterError) {
    const tooBig = err.code === "LIMIT_FILE_SIZE" || err.code === "LIMIT_FILE_COUNT";
    return res.status(tooBig ? 413 : 400).json({ error: tooBig ? "too_large" : "bad_upload" });
  }
  if (err instanceof SyntaxError) return res.status(400).json({ error: "bad_json" });
  // Body-parser client errors (too large, bad encoding…) are the client's, not a 500 «internal».
  const st = (err as { status?: unknown; expose?: unknown } | null)?.status;
  if (typeof st === "number" && st >= 400 && st < 500 && (err as { expose?: unknown }).expose === true) {
    return res.status(st).json({ error: st === 413 ? "too_large" : "bad_request" });
  }
  console.error(err);
  res.status(500).json({ error: "internal" });
});

const port = Number(process.env.PORT || 8787);
if (process.env.NODE_ENV !== "test" && !process.env.VERCEL) {
  app.listen(port, () =>
    console.log(`tawaqqa server on :${port}${isMockMode() ? " (DEMO MODE — no API key)" : ""}${cloud.cloudMode ? " [cloud]" : " [local]"}`),
  );
}

/** For tests: the charged-analysis core and the queued retry. */
export { runAndRespond as _runAndRespond, runQueuedAnalysis as _runQueuedAnalysis };
export default app;
