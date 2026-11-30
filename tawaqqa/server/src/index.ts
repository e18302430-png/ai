import express from "express";
import cors from "cors";
import multer from "multer";
import fs from "node:fs";
import path from "node:path";
import { AnalyzeMeta } from "./schemas.js";
import { analyze, AnalysisError, isMockMode } from "./engine.js";
import * as quota from "./quota.js";
import * as guard from "./guard.js";

const MAX_FILES = 20;
const MAX_FILE_MB = 10;
const MAX_TOTAL_MB = 22; // ×4/3 for base64 stays under the API's 32 MB request limit
const ALLOWED = /^(application\/pdf|image\/(jpeg|png|webp)|text\/plain)$/;

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", process.env.TRUST_PROXY === "1" ? 1 : false); // set behind a load balancer
app.use(
  cors({
    // Capacitor Android serves the app from https://localhost.
    origin: (process.env.CORS_ORIGINS || "https://localhost,capacitor://localhost").split(",").map((s) => s.trim()),
  }),
);

class UnsupportedType extends Error {}

const upload = multer({
  storage: multer.memoryStorage(), // files never touch disk and are dropped after the request
  limits: { fileSize: MAX_FILE_MB * 1024 * 1024, files: MAX_FILES, fields: 10, fieldSize: 64 * 1024 },
  // Reject instead of silently dropping: metadata is matched to files by position.
  fileFilter: (_req, file, cb) => (ALLOWED.test(file.mimetype) ? cb(null, true) : cb(new UnsupportedType(file.mimetype))),
});

const deviceOf = (req: express.Request) => {
  const id = String(req.header("x-device-id") || "");
  return /^[A-Za-z0-9-]{8,64}$/.test(id) ? id : null;
};
const ipOf = (req: express.Request) => req.ip || req.socket.remoteAddress || "unknown";

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, mock: isMockMode() });
});

app.get("/api/quota", (req, res) => {
  const device = deviceOf(req);
  if (!device) return res.status(400).json({ error: "missing_device" });
  res.json(quota.status(device));
});

/** Pre-checks before reading the body into memory. */
function precheck(req: express.Request, res: express.Response, next: express.NextFunction) {
  const device = deviceOf(req);
  if (!device) return res.status(400).json({ error: "missing_device" });
  const len = Number(req.header("content-length") || 0);
  if (len > (MAX_TOTAL_MB + 1) * 1024 * 1024) return res.status(413).json({ error: "too_large" });
  if (!quota.canAnalyze(device)) return res.status(402).json({ error: "quota_exceeded", quota: quota.status(device) });
  const slot = guard.acquire(ipOf(req), quota.status(device).paid);
  if ("denied" in slot) {
    const status = slot.denied === "busy" ? 503 : 429;
    return res.status(status).json({ error: slot.denied });
  }
  res.locals.device = device;
  res.locals.slot = slot;
  // Free the slot if multer/validation fails before the handler takes over.
  res.on("close", () => slot.release(!res.locals.charged));
  next();
}

app.post("/api/analyze", precheck, upload.array("files", MAX_FILES), async (req, res) => {
  const device: string = res.locals.device;
  const slot: { release: (refund: boolean) => void } = res.locals.slot;

  let meta: AnalyzeMeta;
  try {
    meta = AnalyzeMeta.parse(JSON.parse(String(req.body.meta ?? "{}")));
  } catch {
    return res.status(400).json({ error: "bad_meta" });
  }

  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  if (meta.files.length !== files.length) return res.status(400).json({ error: "bad_meta" });
  if (files.length === 0 && meta.hints.trim().length < 40) return res.status(400).json({ error: "no_material" });
  const total = files.reduce((a, f) => a + f.size, 0);
  if (total > MAX_TOTAL_MB * 1024 * 1024) return res.status(413).json({ error: "too_large" });

  // Cancel the AI calls if the student leaves the screen.
  const abort = new AbortController();
  req.on("close", () => {
    if (!res.writableEnded) abort.abort();
  });

  // Charge up-front: a paid AI call that later fails is still a cost. Refund only
  // failures that happen before any tokens are generated.
  quota.consume(device);
  res.locals.charged = true;
  try {
    const result = await analyze(files, meta, abort.signal);
    res.json({ result, quota: quota.status(device) });
  } catch (err) {
    const cheap = err instanceof AnalysisError && (err.code === "rate_limited" || err.code === "unreadable" || err.code === "aborted");
    if (cheap || !(err instanceof AnalysisError)) {
      quota.refund(device);
      res.locals.charged = false;
    }
    if (res.writableEnded || abort.signal.aborted) return;
    if (err instanceof AnalysisError) {
      const status = err.code === "rate_limited" ? 503 : err.code === "upstream" ? 502 : 422;
      return res.status(status).json({ error: err.code });
    }
    console.error(err);
    res.status(500).json({ error: "internal" });
  } finally {
    slot.release(!res.locals.charged);
  }
});

/**
 * In-app "report content" (Google Play AI-generated content policy).
 * Reports include the reported text (the server keeps no results) and are
 * appended to a JSONL file for review.
 */
const REPORTS_FILE = process.env.REPORTS_FILE || path.resolve("data/reports.jsonl");
app.post("/api/report", express.json({ limit: "20kb" }), (req, res) => {
  if (!guard.allowReport(ipOf(req))) return res.status(429).json({ error: "rate_limited" });
  const { analysisId, itemRef, reason, content } = req.body ?? {};
  const entry = {
    at: new Date().toISOString(),
    analysisId: String(analysisId ?? "").slice(0, 64),
    itemRef: String(itemRef ?? "").slice(0, 200),
    reason: String(reason ?? "").slice(0, 1000),
    content: String(content ?? "").slice(0, 4000),
  };
  try {
    fs.mkdirSync(path.dirname(REPORTS_FILE), { recursive: true });
    fs.appendFileSync(REPORTS_FILE, JSON.stringify(entry) + "\n");
  } catch (e) {
    console.error("report write failed", e);
    return res.status(500).json({ error: "internal" });
  }
  res.json({ ok: true });
});

/**
 * Web platform: serve the built app (app/dist) from the same origin as the API.
 * APP_DIST overrides the location; skipped when the folder doesn't exist.
 */
const APP_DIST = process.env.APP_DIST || path.resolve("../app/dist");
if (fs.existsSync(path.join(APP_DIST, "index.html"))) {
  app.use(express.static(APP_DIST, { index: "index.html", maxAge: "1h", setHeaders: (res, file) => {
    if (/\/assets\//.test(file)) res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  } }));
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
if (process.env.NODE_ENV !== "test") {
  app.listen(port, () => console.log(`tawaqqa server on :${port}${isMockMode() ? " (DEMO MODE — no API key)" : ""}`));
}

export default app;
