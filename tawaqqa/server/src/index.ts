import express from "express";
import cors from "cors";
import multer from "multer";
import { AnalyzeMeta } from "./schemas.js";
import { analyze, AnalysisError, isMockMode } from "./engine.js";
import * as quota from "./quota.js";

const MAX_FILE_MB = 15;
const MAX_TOTAL_MB = 28; // stays under the 32 MB request limit after base64
const ALLOWED = /^(application\/pdf|image\/(jpeg|png|webp)|text\/plain)$/;

const app = express();
app.disable("x-powered-by");
app.use(
  cors({
    // Capacitor Android serves the app from https://localhost; Vite dev on :5173.
    origin: (process.env.CORS_ORIGINS || "https://localhost,capacitor://localhost,http://localhost:5173").split(","),
  }),
);

const upload = multer({
  storage: multer.memoryStorage(), // files never touch disk and are dropped after the request
  limits: { fileSize: MAX_FILE_MB * 1024 * 1024, files: 40 },
  fileFilter: (_req, file, cb) => cb(null, ALLOWED.test(file.mimetype)),
});

const deviceOf = (req: express.Request) => {
  const id = String(req.header("x-device-id") || "");
  return /^[A-Za-z0-9-]{8,64}$/.test(id) ? id : null;
};

// Basic per-device concurrency guard.
const inFlight = new Set<string>();

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, mock: isMockMode() });
});

app.get("/api/quota", (req, res) => {
  const device = deviceOf(req);
  if (!device) return res.status(400).json({ error: "missing_device" });
  res.json(quota.status(device));
});

app.post("/api/analyze", upload.array("files", 40), async (req, res) => {
  const device = deviceOf(req);
  if (!device) return res.status(400).json({ error: "missing_device" });

  let meta: AnalyzeMeta;
  try {
    meta = AnalyzeMeta.parse(JSON.parse(String(req.body.meta ?? "{}")));
  } catch {
    return res.status(400).json({ error: "bad_meta" });
  }

  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  if (files.length === 0 && meta.hints.trim().length < 40) return res.status(400).json({ error: "no_material" });
  const total = files.reduce((a, f) => a + f.size, 0);
  if (total > MAX_TOTAL_MB * 1024 * 1024) return res.status(413).json({ error: "too_large" });

  if (!quota.canAnalyze(device)) return res.status(402).json({ error: "quota_exceeded", quota: quota.status(device) });
  if (inFlight.has(device)) return res.status(429).json({ error: "busy" });

  inFlight.add(device);
  try {
    const result = await analyze(files, meta);
    quota.consume(device);
    res.json({ result, quota: quota.status(device) });
  } catch (err) {
    if (err instanceof AnalysisError) {
      const status = err.code === "rate_limited" ? 503 : err.code === "upstream" ? 502 : 422;
      return res.status(status).json({ error: err.code, message: err.message });
    }
    console.error(err);
    res.status(500).json({ error: "internal" });
  } finally {
    inFlight.delete(device);
  }
});

/** In-app "report content" (Google Play AI-generated content policy). */
app.post("/api/report", express.json({ limit: "20kb" }), (req, res) => {
  const device = deviceOf(req);
  const { analysisId, itemRef, reason } = req.body ?? {};
  console.warn(
    JSON.stringify({
      type: "content_report",
      device,
      analysisId: String(analysisId ?? "").slice(0, 64),
      itemRef: String(itemRef ?? "").slice(0, 200),
      reason: String(reason ?? "").slice(0, 1000),
      at: new Date().toISOString(),
    }),
  );
  res.json({ ok: true });
});

const port = Number(process.env.PORT || 8787);
if (process.env.NODE_ENV !== "test") {
  app.listen(port, () => console.log(`tawaqqa server on :${port}${isMockMode() ? " (DEMO MODE — no API key)" : ""}`));
}

export default app;
