import type { AnalysisResult, Lang, QuotaStatus } from "./types";
import { getDeviceId } from "./store";

// Web platform: the API is served from the same origin (""), so nothing to configure.
// Android build (Capacitor): set VITE_API_URL to the deployed server at build time.
// Dev: the local server on :8787.
const envUrl = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "");
export const API_URL = envUrl ?? (import.meta.env.DEV ? "http://localhost:8787" : "");

export type FileKind = "lecture" | "past_exam" | "notes";
export interface PendingFile {
  key: string;
  file: File;
  kind: FileKind;
  label: string;
  preview?: string;
}

export interface AnalyzeInput {
  level: "thanaweya" | "university";
  track: string;
  subject: string;
  teacher: string;
  examDate: string;
  lang: Lang;
  hints: string;
  files: PendingFile[];
}

export class ApiError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

async function headers() {
  return { "x-device-id": await getDeviceId() };
}

export async function health(): Promise<{ ok: boolean; mock: boolean } | null> {
  try {
    const r = await fetch(`${API_URL}/api/health`);
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

export async function getQuota(): Promise<QuotaStatus | null> {
  try {
    const r = await fetch(`${API_URL}/api/quota`, { headers: await headers() });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

/** Downscale photos to ≤1600px JPEG: ~10x smaller uploads, fewer tokens, same readability. */
export async function compressImage(file: File, maxSide = 1600, quality = 0.82): Promise<File> {
  if (!file.type.startsWith("image/") || file.size < 300_000) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", quality));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

export async function analyze(input: AnalyzeInput, signal?: AbortSignal): Promise<{ result: AnalysisResult; quota: QuotaStatus }> {
  const fd = new FormData();
  fd.append(
    "meta",
    JSON.stringify({
      level: input.level,
      track: input.track,
      subject: input.subject,
      teacher: input.teacher,
      examDate: input.examDate,
      lang: input.lang,
      hints: input.hints,
      files: input.files.map((f) => ({ kind: f.kind, label: f.label })),
    }),
  );
  for (const f of input.files) fd.append("files", f.file, f.file.name);

  let r: Response;
  try {
    r = await fetch(`${API_URL}/api/analyze`, { method: "POST", body: fd, headers: await headers(), signal });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiError("network");
  }
  if (!r.ok) {
    const body = await r.json().catch(() => ({}));
    throw new ApiError(body.error || "generic");
  }
  return r.json();
}

/** Returns true only if the server stored the report. */
export async function report(analysisId: string, itemRef: string, reason: string, content: string): Promise<boolean> {
  try {
    const r = await fetch(`${API_URL}/api/report`, {
      method: "POST",
      headers: { ...(await headers()), "content-type": "application/json" },
      body: JSON.stringify({ analysisId, itemRef, reason, content: content.slice(0, 4000) }),
    });
    return r.ok;
  } catch {
    return false;
  }
}
