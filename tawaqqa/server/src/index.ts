import express from "express";
import cors from "cors";
import multer from "multer";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { AnalyzeMeta, Generation } from "./schemas.js";
import { analyze, scanNotes, tutorAnswer, AnalysisError, isMockMode, type UploadedFile } from "./engine.js";
import * as quota from "./quota.js";
import * as guard from "./guard.js";
import * as cloud from "./cloud.js";
import * as challenges from "./challenges.js";
import * as suggestions from "./suggestions.js";
import { tutorContext } from "./tutor.js";
import { inExamBlackout } from "./limits.js";
import { computeDue, sendEmail, testEmail, unsubscribeUrl, verifyUnsubscribe, welcomeEmail, type ProfileRow } from "./reminders.js";

/**
 * One Express app, two modes:
 *  - local (no Supabase env): device-id quota, multipart uploads, JSON-file storage. Demo & tests.
 *  - cloud (SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY): Google user via Bearer token, per-user quota
 *    in Postgres, files uploaded by the browser to Supabase Storage. Runs as a Vercel function.
 */

const MAX_FILES = 20;
const MAX_FILE_MB = 10;
const MAX_TOTAL_MB = 22; // ×4/3 for base64 stays under the API's 32 MB request limit
const ALLOWED = /^(application\/pdf|image\/(jpeg|png|webp)|text\/plain)$/;
const SCANS_PER_HOUR = Number(process.env.SCANS_PER_HOUR || 6);

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", process.env.VERCEL || process.env.TRUST_PROXY === "1" ? 1 : false);
app.use(
  cors({
    // Web platform is same-origin; these are for the Android app (Capacitor) and local dev.
    origin: (process.env.CORS_ORIGINS || "https://localhost,capacitor://localhost").split(",").map((s) => s.trim()),
    allowedHeaders: ["content-type", "authorization", "x-device-id", "x-visitor-id"],
  }),
);

class UnsupportedType extends Error {}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_MB * 1024 * 1024, files: MAX_FILES, fields: 10, fieldSize: 64 * 1024 },
  fileFilter: (_req, file, cb) => (ALLOWED.test(file.mimetype) ? cb(null, true) : cb(new UnsupportedType(file.mimetype))),
});
const json = express.json({ limit: "200kb" });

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
    if (opts.needProfile) {
      const p = await cloud.profileOf(user.id);
      if (!p?.whatsapp) {
        res.status(403).json({ error: "need_profile" });
        return null;
      }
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

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, mock: isMockMode(), cloud: cloud.cloudMode });
});

app.get("/api/quota", async (req, res, next) => {
  try {
    const who = await identify(req, res);
    if (!who) return;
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
  hooks: { charge: () => Promise<boolean> | boolean; refund: () => Promise<void> | void; save?: (r: Awaited<ReturnType<typeof analyze>>) => Promise<void>; quota: () => unknown },
) {
  const slot = guard.acquire(ipOf(req), false);
  if ("denied" in slot) return res.status(slot.denied === "busy" ? 503 : 429).json({ error: slot.denied });
  let charged = false;
  const abort = new AbortController();
  req.on("close", () => {
    if (!res.writableEnded) abort.abort();
  });
  try {
    // Charge up-front (atomic in Postgres); refund only failures that happen before tokens are generated.
    charged = await hooks.charge();
    if (!charged) return res.status(402).json({ error: "quota_exceeded", quota: await hooks.quota() });
    const result = await analyze(files, meta, abort.signal);
    await hooks.save?.(result);
    res.json({ result, quota: await hooks.quota() });
  } catch (err) {
    const cheap = err instanceof AnalysisError && (err.code === "rate_limited" || err.code === "unreadable" || err.code === "aborted");
    if (charged && (cheap || !(err instanceof AnalysisError))) {
      await hooks.refund();
      charged = false;
    }
    if (res.writableEnded || abort.signal.aborted) return;
    if (err instanceof AnalysisError) return res.status(errorStatus(err)).json({ error: err.code });
    console.error(err);
    res.status(500).json({ error: "internal" });
  } finally {
    slot.release(!charged);
  }
}

app.post("/api/analyze", async (req, res, next) => {
  try {
    if (cloud.cloudMode) {
      json(req, res, async (err) => {
        if (err) return next(err);
        const who = await identify(req, res, { needProfile: true });
        if (!who) return;
        const parsed = CloudAnalyzeBody.safeParse(req.body);
        if (!parsed.success || parsed.data.meta.files.length !== parsed.data.files.length) return res.status(400).json({ error: "bad_meta" });
        const { meta, files: refs } = parsed.data;
        if (refs.length === 0 && meta.hints.trim().length < 40) return res.status(400).json({ error: "no_material" });
        let files: UploadedFile[];
        try {
          files = await cloud.fetchUploads(who.id, refs, MAX_TOTAL_MB * 1024 * 1024);
        } catch (e) {
          await cloud.removeUploads(refs.filter((r) => r.path.startsWith(`${who.id}/`))).catch(() => {});
          const code = (e as Error).message;
          return res.status(code === "too_large" ? 413 : code === "unsupported_type" ? 415 : 400).json({ error: code });
        }
        try {
          await runAndRespond(res, req, who.id, files, meta, {
            charge: () => cloud.consume(who.id, "analysis"),
            refund: () => cloud.refund(who.id, "analysis"),
            save: (r) => cloud.saveAnalysis(who.id, r, meta.examDate),
            quota: () => cloud.quotaStatus(who.id),
          });
        } finally {
          await cloud.removeUploads(refs).catch((e) => console.error("cleanup failed", e)); // files never kept
        }
      });
      return;
    }

    // Local mode: multipart upload.
    const who = await identify(req, res);
    if (!who) return;
    const len = Number(req.header("content-length") || 0);
    if (len > (MAX_TOTAL_MB + 1) * 1024 * 1024) return res.status(413).json({ error: "too_large" });
    if (!quota.canAnalyze(who.id)) return res.status(402).json({ error: "quota_exceeded", quota: quota.status(who.id) });
    upload.array("files", MAX_FILES)(req, res, async (err) => {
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
    });
  } catch (e) {
    next(e);
  }
});

/* ───────────────────────── «صوّرها وخلاص» scan ───────────────────────── */

app.post("/api/scan", async (req, res, next) => {
  const handle = async (who: { id: string }, files: UploadedFile[], lang: "ar" | "en", cleanup: () => Promise<void>) => {
    let charged = false;
    try {
      if (inExamBlackout()) return res.status(423).json({ error: "exam_blackout" });
      if (!guard.allow(`scan:${who.id}`, SCANS_PER_HOUR) || !guard.allow(`scanip:${ipOf(req)}`, SCANS_PER_HOUR * 2)) return res.status(429).json({ error: "rate_limited" });
      if (files.length === 0) return res.status(400).json({ error: "no_material" });
      charged = cloud.cloudMode ? await cloud.consume(who.id, "scan") : quota.consume(who.id, "scan");
      if (!charged) return res.status(402).json({ error: "quota_exceeded" });
      const notes = await scanNotes(files, lang);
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
      json(req, res, async (err) => {
        if (err) return next(err);
        const body = CloudAnalyzeBody.shape.files.safeParse(req.body?.files);
        const lang = req.body?.lang === "en" ? "en" : "ar";
        if (!body.success || body.data.length > 10) return res.status(400).json({ error: "bad_meta" });
        let files: UploadedFile[];
        try {
          files = await cloud.fetchUploads(who.id, body.data, MAX_TOTAL_MB * 1024 * 1024);
        } catch (e) {
          await cloud.removeUploads(body.data.filter((r) => r.path.startsWith(`${who.id}/`))).catch(() => {});
          return res.status(400).json({ error: (e as Error).message });
        }
        await handle(who, files, lang, () => cloud.removeUploads(body.data));
      });
      return;
    }
    upload.array("files", 10)(req, res, async (err) => {
      if (err) return next(err);
      const files = (req.files as Express.Multer.File[] | undefined) ?? [];
      await handle(who, files, req.body?.lang === "en" ? "en" : "ar", async () => {});
    });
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
  lang: z.enum(["ar", "en"]).default("ar"),
});

app.post("/api/tutor", json, async (req, res, next) => {
  let charged = false;
  let who: { id: string } | null = null;
  try {
    who = await identify(req, res, { needProfile: true });
    if (!who) return;
    if (inExamBlackout()) return res.status(423).json({ error: "exam_blackout" });
    if (!guard.allow(`tutor:${who.id}`, 60)) return res.status(429).json({ error: "rate_limited" });
    const body = TutorBody.safeParse(req.body);
    if (!body.success) return res.status(400).json({ error: "bad_meta" });
    let context = body.data.context ?? "";
    if (cloud.cloudMode) {
      const a = await cloud.loadAnalysis(who.id, body.data.analysisId);
      if (!a) return res.status(404).json({ error: "not_found" });
      context = tutorContext(a);
    }
    if (!context) return res.status(400).json({ error: "no_material" });
    let kind: "tutor" | "tutor_daily" = "tutor";
    charged = cloud.cloudMode ? await cloud.consume(who.id, "tutor") : quota.consume(who.id, "tutor");
    if (!charged) {
      // Free users: after the welcome questions, one free question per day (paid users have tutor_daily = 0).
      kind = "tutor_daily";
      charged = cloud.cloudMode ? await cloud.consume(who.id, "tutor_daily") : quota.consume(who.id, "tutor_daily");
    }
    if (!charged) return res.status(402).json({ error: "quota_exceeded" });
    res.locals.tutorKind = kind;
    const answer = await tutorAnswer(context, body.data.history, body.data.question, body.data.lang);
    res.json({ answer, quota: cloud.cloudMode ? await cloud.quotaStatus(who.id) : quota.status(who.id) });
  } catch (err) {
    const k = (res.locals.tutorKind as "tutor" | "tutor_daily" | undefined) ?? "tutor";
    if (charged && who) await (cloud.cloudMode ? cloud.refund(who.id, k) : quota.refund(who.id, k));
    if (err instanceof AnalysisError) return res.status(errorStatus(err)).json({ error: err.code });
    next(err);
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

app.get("/api/cron/reminders", async (req, res, next) => {
  try {
    const secret = process.env.CRON_SECRET;
    if (!secret || req.header("authorization") !== `Bearer ${secret}`) return res.status(401).json({ error: "unauthorized" });
    if (!cloud.cloudMode) return res.json({ ok: true, skipped: "local mode" });
    const now = new Date();
    const data = await cloud.reminderData(now);
    const appUrl = (process.env.APP_URL || `https://${req.header("host")}`).replace(/\/$/, "");
    const due = computeDue({ now, appUrl, ...data });
    const emails = new Map(data.profiles.map((p) => [p.id, p.email!]));
    const sent: { key: string; user_id: string }[] = [];
    for (const d of due.slice(0, 400)) {
      const ok = await sendEmail(emails.get(d.user_id)!, d.subject, d.html, { unsubscribeUrl: unsubscribeUrl(appUrl, d.user_id) }).catch(() => false);
      if (ok) sent.push({ key: d.key, user_id: d.user_id });
    }
    await cloud.markSent(sent);
    res.json({ ok: true, due: due.length, sent: sent.length });
  } catch (e) {
    next(e);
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
    res.json({ ok, to: p.email, configured: !!process.env.RESEND_API_KEY });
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
      await cloud.insertTicket(who.id, "content_report", entry.reason || "—", entry);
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
  if (err instanceof UnsupportedType) return res.status(415).json({ error: "unsupported_type" });
  if (err instanceof multer.MulterError) {
    const tooBig = err.code === "LIMIT_FILE_SIZE" || err.code === "LIMIT_FILE_COUNT";
    return res.status(tooBig ? 413 : 400).json({ error: tooBig ? "too_large" : "bad_upload" });
  }
  if (err instanceof SyntaxError) return res.status(400).json({ error: "bad_json" });
  console.error(err);
  res.status(500).json({ error: "internal" });
});

const port = Number(process.env.PORT || 8787);
if (process.env.NODE_ENV !== "test" && !process.env.VERCEL) {
  app.listen(port, () =>
    console.log(`tawaqqa server on :${port}${isMockMode() ? " (DEMO MODE — no API key)" : ""}${cloud.cloudMode ? " [cloud]" : " [local]"}`),
  );
}

export default app;
