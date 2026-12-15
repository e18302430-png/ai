import { trackProblem } from "./track";
import type { AnalysisResult, BookGuide, GradeResult, Lang, LectureResult, Mode, OutMode, QItem, QuotaStatus, RankedTopic, Stage } from "./types";
import { getDeviceId } from "./store";
import { accessToken, cloud, getSession, supabase } from "./supabase";
import type { ServerProgress } from "./jobStage";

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
  /** Output mode; "auto" lets the server follow the material's language. */
  out?: OutMode;
  universityId?: string;
  facultyId?: string;
  hints: string;
  files: PendingFile[];
  /** «رفعنا 3 من 7»: called as each file reaches storage. */
  onUpload?: (done: number, total: number) => void;
  /** Lets the app find the saved result later (page reload, app closed) — see fetchSaved. */
  requestId?: string;
  /** «📚 شارك امتحاناتك مع دفعتك» — the past exams go to the batch bank (after admin review). */
  shareExams?: boolean;
}

/** The output mode an analysis settled on — every follow-up tool (tutor, qbank, book, grade) reuses it. */
export const modeOf = (r: AnalysisResult | undefined, fallback: Lang): Mode => r?.meta.mode ?? r?.meta.lang ?? fallback;

/** The AI was busy, slow or briefly down: worth one more try in a minute (nothing was charged). */
export const AI_BUSY = new Set(["rate_limited", "upstream", "aborted", "internal", "ai_error", "busy", "timeout", "bad_output"]);
export function aiBusyText(code: string, ar: boolean): string | null {
  if (code === "network") return ar ? "📶 النت فصل وإحنا بنجيب الإجابة. اتأكد من النت ودوس «جرّب تاني»." : "📶 Connection lost. Check your internet and try again.";
  if (AI_BUSY.has(code)) return ar ? "😅 المدرّس عليه ضغط كبير دلوقتي. سؤالك ماتحسبش عليك — دوس «جرّب تاني» بعد دقيقة." : "😅 The tutor is very busy right now. This question wasn't counted — try again in a minute.";
  return null;
}

export class ApiError extends Error {
  code: string;
  /** true = the app gave up waiting (the server may still be working): never re-send it automatically. */
  client?: boolean;
  constructor(code: string) {
    super(code);
    this.name = "ApiError";
    this.code = code;
  }
}

async function headers(): Promise<Record<string, string>> {
  if (cloud) {
    const token = await accessToken();
    // The device id lets the server keep one account to one student (max 2 devices).
    const device = await getDeviceId();
    return token ? { authorization: `Bearer ${token}`, "x-device-id": device } : { "x-device-id": device };
  }
  return { "x-device-id": await getDeviceId() };
}

/** The type the server checks: phones often send PDFs with no type or "application/octet-stream". */
export function uploadMime(file: { name: string; type: string }): string {
  return documentFileType(file.name, file.type) || file.type;
}

/**
 * Cloud: upload straight to the private Storage bucket (Vercel caps request bodies at 4.5 MB).
 * Built for Egyptian mobile data: 3 files at a time (not all at once), each retried up to 4 times with
 * a growing pause, and the login refreshed if it expired mid-way. One blink no longer loses everything.
 * `onProgress(done, total)` lets the screen show «رفعنا 3 من 7».
 */
async function uploadToStorage(files: File[], onProgress?: (done: number, total: number) => void): Promise<{ path: string; mimetype: string; name: string }[]> {
  const s = await getSession();
  if (!supabase || !s) throw new ApiError("unauthorized");
  const batch = crypto.randomUUID();
  const out: { path: string; mimetype: string; name: string }[] = new Array(files.length);
  let done = 0;
  onProgress?.(0, files.length);
  const one = async (file: File, i: number) => {
    const mimetype = uploadMime(file);
    const safe = file.name.replace(/[^\w.-]+/g, "_").slice(-60) || "file";
    const path = `${s.user.id}/${batch}/${i}-${safe}`;
    for (let attempt = 0; ; attempt++) {
      const { error } = await supabase!.storage.from("uploads").upload(path, file, { contentType: mimetype, upsert: false });
      if (!error) break;
      const msg = String((error as { message?: string }).message ?? "");
      // The previous try did arrive (only its answer was lost): the file is there.
      if (attempt > 0 && /exists|duplicate/i.test(msg)) break;
      if (/exceeded|too large|payload/i.test(msg)) throw new ApiError("too_large");
      if (attempt >= 3) throw new ApiError(navigator.onLine === false ? "offline" : "upload_failed");
      if (/jwt|token|unauthori[sz]ed|403/i.test(msg)) await supabase!.auth.refreshSession().catch(() => {});
      await new Promise((r) => setTimeout(r, [1000, 3000, 7000][attempt]));
    }
    out[i] = { path, mimetype, name: file.name };
    onProgress?.(++done, files.length);
  };
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(3, files.length) }, async () => {
    while (next < files.length) { const i = next++; await one(files[i], i); }
  }));
  return out;
}

/** Polls for an analysis the server saved after the connection dropped (up to ~5 minutes). */
async function waitForSaved(id: string, signal?: AbortSignal): Promise<AnalysisResult | null> {
  if (!supabase) return null;
  const until = Date.now() + 5.5 * 60_000;
  let failedSeen = 0;
  while (Date.now() < until) {
    if (signal?.aborted) throw new DOMException("aborted", "AbortError");
    await new Promise((r) => setTimeout(r, 5000));
    try {
      const [{ data }, job] = await Promise.all([
        supabase.from("analyses").select("result").eq("id", id).maybeSingle(),
        supabase.from("analysis_jobs").select("status,error").eq("id", id).maybeSingle(),
      ]);
      if (data?.result) return data.result as AnalysisResult;
      // The server finished without a result: say what really happened instead of waiting 5 minutes.
      // (Seen twice in a row: a queued retry flips a failed job back to running.)
      const j = job.data as { status: string; error: string | null } | null;
      if (j && (j.status === "failed" || j.status === "refunded") && j.error !== "cancelled") {
        if (++failedSeen >= 2) {
          const code = (j.error ?? "internal").split(":")[0].trim();
          throw new ApiError(code === "rate_limited" || code === "upstream" ? "queued" : code || "internal");
        }
      } else failedSeen = 0;
    } catch (e) {
      if (e instanceof ApiError) throw e;
      /* still offline — keep waiting */
    }
  }
  return null;
}

/** «⏳ مراحل التحليل الحقيقية»: where the server really is with this analysis (null = unknown; never throws). */
export async function analysisProgress(id: string): Promise<ServerProgress | null> {
  if (!cloud) return null;
  try {
    const r = await fetch(`${API_URL}/api/analyze/progress?id=${encodeURIComponent(id)}`, { headers: await headers(), cache: "no-store" });
    if (!r.ok) return null;
    return (await r.json()) as ServerProgress;
  } catch {
    return null;
  }
}

/** One look for an analysis the server already saved (cloud only). */
export async function fetchSaved(id: string): Promise<AnalysisResult | null> {
  if (!supabase) return null;
  try {
    const { data } = await supabase.from("analyses").select("result").eq("id", id).maybeSingle();
    return (data?.result as AnalysisResult | undefined) ?? null;
  } catch {
    return null;
  }
}

/**
 * No request waits forever (a phone's connection can die silently): reads give up after 30 s, AI work after
 * 305 s (the server itself stops at 300 s and refunds). The student then sees «جرّب تاني», not an endless spinner.
 */
export const CALL_CEILING_MS = { read: 45_000, write: 305_000, chat: 150_000 };
function withCeiling(signal: AbortSignal | undefined, ms: number): { signal: AbortSignal; timedOut: () => boolean; done: () => void } {
  const ctl = new AbortController();
  let fired = false;
  const t = setTimeout(() => { fired = true; ctl.abort(); }, ms);
  const onAbort = () => ctl.abort();
  if (signal) { if (signal.aborted) ctl.abort(); else signal.addEventListener("abort", onAbort, { once: true }); }
  return { signal: ctl.signal, timedOut: () => fired, done: () => { clearTimeout(t); signal?.removeEventListener("abort", onAbort); } };
}

async function call<T>(path: string, init: RequestInit, signal?: AbortSignal, opts: { quietNetwork?: boolean; ceilingMs?: number } = {}): Promise<T> {
  let r: Response | null = null;
  // Reads are retried quietly (a weak connection or a deploy switching over is a few seconds).
  const safe = !init.method || init.method === "GET";
  for (let i = 0; ; i++) {
    const guard = withCeiling(signal, opts.ceilingMs ?? (safe ? CALL_CEILING_MS.read : CALL_CEILING_MS.write));
    try {
      r = await fetch(`${API_URL}${path}`, { ...init, signal: guard.signal });
      // 502/503/504 while a new version starts: try a read again before giving up.
      if (safe && i < 2 && (r.status === 502 || r.status === 503 || r.status === 504)) { await new Promise((ok) => setTimeout(ok, 1000 * (i + 1))); continue; }
      break;
    } catch (e) {
      const timedOut = guard.timedOut();
      if ((e as Error).name === "AbortError" && !timedOut) throw e;
      if (safe && i < 2) { await new Promise((ok) => setTimeout(ok, 800 * (i + 1))); continue; }
      if (timedOut) { trackProblem("timeout", path); const te = new ApiError("timeout"); te.client = true; throw te; }
      if (!opts.quietNetwork) trackProblem(navigator.onLine === false ? "offline" : "network", path);
      throw new ApiError("network");
    } finally {
      guard.done();
    }
  }
  if (!r) throw new ApiError("network");
  if (!r.ok) {
    const body = await r.json().catch(() => ({}));
    const code = body.error || (r.status >= 500 ? "internal" : "generic");
    // Admin dashboard «مشاكل الطلاب» (server-side analysis failures are counted from analysis_jobs instead).
    if (path !== "/api/analyze") trackProblem(code, path);
    throw new ApiError(code);
  }
  return r.json();
}

/** Instant payment: returns Paymob's hosted checkout page for this plan (the server sets the price). */
export async function payWithPaymob(plan: "exam_pass" | "monthly" | "all"): Promise<string> {
  const r = await fetch(`${API_URL}/api/pay/paymob`, { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ plan }) });
  const data = (await r.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!r.ok || !data.url) throw new ApiError(data.error || "paymob_failed");
  return data.url;
}

/** «حساب بكلمة سر»: the server makes the account already confirmed (no email sent). */
export async function passwordSignUp(email: string, password: string, phone?: string): Promise<"ok" | "exists" | "off" | "rate_limited" | "bad_phone" | "phone_on_email" | "error" | "network"> {
  try {
    const body = phone ? { phone, password } : { email: email.trim().toLowerCase(), password };
    const r = await fetch(`${API_URL}/api/signup`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (r.ok) return "ok";
    const e = ((await r.json().catch(() => ({}))) as { error?: string }).error;
    return e === "exists" ? "exists" : r.status === 404 ? "off" : e === "rate_limited" ? "rate_limited" : e === "bad_phone" ? "bad_phone" : e === "phone_on_email" ? "phone_on_email" : "error";
  } catch { return "network"; } // the request never reached us (weak signal): not a broken sign-up
}

export async function health(): Promise<{ ok: boolean; mock: boolean; schema?: string | null; services?: { paymob?: boolean } } | null> {
  try {
    const r = await fetch(`${API_URL}/api/health`);
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

/** «💬 أوضة الدفعة» exists only once 0031_batch_room.sql ran (schema ≥ 31). Asked once per session. */
let roomReadyP: Promise<boolean> | null = null;
export function roomReady(): Promise<boolean> {
  return (roomReadyP ??= health().then((h) => Number(h?.schema) >= 31).then((ok) => { if (!ok) roomReadyP = null; return ok; }));
}

export async function getQuota(): Promise<QuotaStatus | null> {
  try {
    const r = await fetch(`${API_URL}/api/quota`, { headers: await headers() });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

const commonDocumentTypes: Readonly<Record<string, string>> = {
  pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
  heic: "image/heic", heif: "image/heif", bmp: "image/bmp", gif: "image/gif", avif: "image/avif",
};
const acceptedDocument = /^(application\/pdf|image\/(jpeg|png|webp)|text\/plain)$/;
const convertiblePhoto = /^image\/(heic|heif|bmp|gif|avif)$/;

export function documentFileType(name: string, reportedType: string): string {
  const type = reportedType.trim().toLowerCase().split(";")[0];
  if (type === "image/jpg") return "image/jpeg";
  if (type && type !== "application/octet-stream") return type;
  return commonDocumentTypes[name.split(".").at(-1)?.toLowerCase() ?? ""] ?? type;
}

export async function prepareDocument(file: File, maxSide = 1600, quality = 0.82): Promise<File> {
  const type = documentFileType(file.name, file.type);
  const source = type === file.type ? file : new File([file], file.name, { type });
  if (acceptedDocument.test(type)) return compressImage(source, maxSide, quality);
  if (!convertiblePhoto.test(type)) throw new ApiError("unsupported_type");
  const jpeg = await compressImage(source, maxSide, quality, true);
  if (jpeg.type !== "image/jpeg") throw new ApiError("image_convert");
  return jpeg;
}

async function imageSource(file: File): Promise<{ image: CanvasImageSource; width: number; height: number; release: () => void }> {
  try {
    const bitmap = await createImageBitmap(file);
    return { image: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() };
  } catch {
    const url = URL.createObjectURL(file);
    const image = new Image();
    try {
      // Some phone browsers can display camera formats that createImageBitmap cannot decode.
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error("image_decode"));
        image.src = url;
      });
      return { image, width: image.naturalWidth, height: image.naturalHeight, release: () => URL.revokeObjectURL(url) };
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
  }
}

/** Downscale large photos before upload. Forced conversion also accepts small camera images. */
export async function compressImage(file: File, maxSide = 1600, quality = 0.82, force = false): Promise<File> {
  if (!file.type.startsWith("image/") || (!force && file.size < 300_000)) return file;
  let source: Awaited<ReturnType<typeof imageSource>> | undefined;
  try {
    source = await imageSource(file);
    const scale = Math.min(1, maxSide / Math.max(source.width, source.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(source.width * scale));
    canvas.height = Math.max(1, Math.round(source.height * scale));
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source.image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (!blob || (!force && blob.size >= file.size)) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  } finally {
    source?.release();
  }
}

export type { ServerProgress };
export async function analyze(input: AnalyzeInput, signal?: AbortSignal): Promise<{ result: AnalysisResult; quota: QuotaStatus }> {
  const meta = {
      level: input.level,
      track: input.track,
      subject: input.subject,
      teacher: input.teacher,
      examDate: input.examDate,
      lang: input.lang,
      out: input.out,
      university_id: input.universityId ?? "",
      faculty_id: input.facultyId ?? "",
      hints: input.hints,
      files: input.files.map((f) => ({ kind: f.kind, label: f.label })),
      request_id: input.requestId ?? crypto.randomUUID(),
      share_exams: !!input.shareExams,
  };
  if (cloud) {
    const files = await uploadToStorage(input.files.map((f) => f.file), input.onUpload);
    try {
      // A dropped connection is reported only if the analysis is really lost (see below), not for every blink.
      return await call("/api/analyze", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ meta, files }) }, signal, { quietNetwork: true });
    } catch (e) {
      // Phones drop a long request when the screen locks or the network blinks. The server keeps
      // working and saves the result under our request id — wait for it instead of failing.
      if (!(e instanceof ApiError) || e.code !== "network") throw e;
      const result = await waitForSaved(meta.request_id, signal);
      if (!result) {
        trackProblem(navigator.onLine === false ? "offline" : "network", "/api/analyze", "lost: no result after 5.5 min");
        throw e;
      }
      return { result, quota: (await getQuota()) as QuotaStatus };
    }
  }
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
      out: input.out,
      university_id: input.universityId ?? "",
      faculty_id: input.facultyId ?? "",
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

/* ---------- «صوّرها وخلاص» ---------- */
export interface ScanNotes {
  title: string;
  language: Lang;
  sections: { heading: string; paragraphs: string[]; bullets: string[]; formulas: string[]; definitions: { term: string; meaning: string }[] }[];
  unclear: string[];
}
export async function scan(files: File[], lang: Mode, signal?: AbortSignal): Promise<ScanNotes> {
  if (cloud) {
    const refs = await uploadToStorage(files);
    return (await call<{ notes: ScanNotes }>("/api/scan", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ files: refs, lang }) }, signal)).notes;
  }
  const fd = new FormData();
  fd.append("lang", lang);
  files.forEach((f) => fd.append("files", f, f.name));
  return (await call<{ notes: ScanNotes }>("/api/scan", { method: "POST", body: fd, headers: await headers() }, signal)).notes;
}

/* ---------- «تحدّي الدفعة» ---------- */
export interface PublicChallenge {
  id: string;
  subject: string;
  title: string;
  questions: { prompt: string; options: string[] }[];
  board: { name: string; score: number; total: number; seconds: number | null }[];
  attempts: number;
}
export interface AttemptResult {
  score: number;
  total: number;
  rank: number;
  of: number;
  results: { correct: number; chosen: number | null; explanation: string }[];
  board: PublicChallenge["board"];
}
export async function createChallenge(r: AnalysisResult): Promise<string> {
  const body = { analysisId: r.id, subject: r.meta.subject, title: r.mock_exam.title, questions: cloud ? undefined : r.mock_exam.questions };
  return (await call<{ id: string }>("/api/challenges", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify(body) })).id;
}
export const getChallenge = (id: string) => call<PublicChallenge>(`/api/challenges/${encodeURIComponent(id)}`, {});
export const submitChallenge = (id: string, name: string, answers: number[], seconds: number) =>
  call<AttemptResult>(`/api/challenges/${encodeURIComponent(id)}/attempt`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, answers, seconds }) });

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

/* ---------- «اسأل توقّع» AI tutor ---------- */
export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
  /** «🧠»: the answer came from the subject's memory (instant, free) or straight from the student's files. */
  brain?: "memory" | "files";
  /** The student's files the answer drew on. */
  sources?: string[];
  /** «🧠 المخ بيذاكر»: the studied topic's checked questions (answered in the app, zero AI). */
  quiz?: BrainQ[];
}
export interface BrainQ { stem: string; options: string[]; answer: string; correct_option: number; why: string }
/** Same shape as server/src/tutor.ts — used in local mode where the analysis lives on the device. */
export function tutorContext(a: AnalysisResult): string {
  const lines: string[] = [`Course: ${a.meta.subject} (${a.meta.track})`];
  if (a.examiner_style?.summary) lines.push(`Examiner style: ${a.examiner_style.summary}`);
  lines.push("", "Topics (most likely first):");
  for (const t of a.topics.slice(0, 25)) {
    lines.push(`- ${t.name} [${Math.round(t.probability * 100)}%]`);
    for (const k of t.key_points.slice(0, 6)) lines.push(`    • ${k}`);
  }
  lines.push("", "Night-before summary:", ...a.last_night_summary.slice(0, 12).map((x) => `- ${x}`));
  lines.push("", "Mock exam:");
  for (const q of a.mock_exam.questions.slice(0, 12)) lines.push(`Q${q.n}: ${q.prompt}`, `  answer: ${q.model_answer}`);
  return lines.join("\n").slice(0, 18_000);
}
/**
 * One quiet second try when every AI was busy at that moment (the server already refunded the question):
 * most «busy» moments last seconds, so the student just sees the answer arrive a bit later instead of an error.
 */
async function onceMore<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    if (!(e instanceof ApiError) || e.client || e.code === "aborted" || !AI_BUSY.has(e.code)) throw e;
    await new Promise((r) => setTimeout(r, 2500));
    return run();
  }
}
/** «✍️ اسأل أي حاجة»: the open box — essays, paragraphs, problems, translations, any subject. */
export async function askAnything(question: string, history: ChatTurn[], lang: Mode = "ar"): Promise<{ text: string; quota?: QuotaStatus }> {
  return onceMore(async () => call("/api/ask", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ question, history: history.slice(-10), lang }) }, undefined, { ceilingMs: CALL_CEILING_MS.chat }));
}
export type TutorStyle = "explain" | "socratic" | "feynman" | "drill" | "podcast" | "board";
export async function askTutor(a: AnalysisResult, history: ChatTurn[], question: string, lang: Mode, style: TutorStyle = "explain"): Promise<{ answer: string; quota?: QuotaStatus; brain?: "memory" | "files"; sources?: string[]; quiz?: BrainQ[] }> {
  const body = { analysisId: a.id, history: history.slice(-10).map((t) => ({ role: t.role, content: t.content })), question, lang, style, context: cloud ? undefined : tutorContext(a) };
  return onceMore(async () => call("/api/tutor", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify(body) }, undefined, { ceilingMs: CALL_CEILING_MS.chat }));
}

/** «🧠 مخ مادتك»: what the platform holds for one subject (counts only). Null when unavailable. */
export interface BrainTopic { id: string; name: string; ready: boolean }
export interface BrainStats { passages: number; files: string[]; lessons: number; answers: number; topics?: BrainTopic[] }
export async function brainStats(analysisId: string, lang = "ar"): Promise<BrainStats | null> {
  if (!cloud) return null;
  try {
    return await call<BrainStats>(`/api/brain?analysisId=${encodeURIComponent(analysisId)}&lang=${lang}`, { headers: await headers() }, undefined, { quietNetwork: true });
  } catch {
    return null;
  }
}
/** «🧠 المخ بيذاكر»: the brain studies the next important topic (once per material). Null when it can't now. */
export async function brainStudy(analysisId: string, lang = "ar"): Promise<{ studied: string | null; done: number; total: number; topics: BrainTopic[] } | null> {
  if (!cloud) return null;
  try {
    return await call(`/api/brain/study`, { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ analysisId, lang }) }, undefined, { quietNetwork: true });
  } catch {
    return null;
  }
}
/** A studied topic's smart-board lesson + questions, straight from the brain (zero AI). */
export async function brainLesson(analysisId: string, topicId: string, lang = "ar"): Promise<{ topic: string; board: string; questions: BrainQ[] } | null> {
  if (!cloud) return null;
  try {
    return await call(`/api/brain/lesson?analysisId=${encodeURIComponent(analysisId)}&topicId=${encodeURIComponent(topicId)}&lang=${lang}`, { headers: await headers() }, undefined, { quietNetwork: true });
  } catch {
    return null;
  }
}

/* ---------- «صوتك بيفرق» suggestions ---------- */
export interface SuggestionItem {
  id: string;
  author_name: string;
  role: "student" | "parent" | "teacher" | "other";
  category: "feature" | "tool" | "content" | "bug" | "other";
  title: string;
  body: string | null;
  status: "new" | "reviewing" | "planned" | "done" | "declined";
  admin_reply: string | null;
  votes: number;
  created_at: string;
  voted: boolean;
}
function visitorId() {
  try {
    let v = localStorage.getItem("visitor_id");
    if (!v) {
      v = crypto.randomUUID();
      localStorage.setItem("visitor_id", v);
    }
    return v;
  } catch {
    return "anon";
  }
}
async function publicHeaders(): Promise<Record<string, string>> {
  return { ...(await headers().catch(() => ({}))), "x-visitor-id": visitorId() };
}
export async function listSuggestions(sort: "top" | "new"): Promise<SuggestionItem[]> {
  return (await call<{ items: SuggestionItem[] }>(`/api/suggestions?sort=${sort}`, { headers: await publicHeaders() })).items;
}
export async function postSuggestion(s: Pick<SuggestionItem, "role" | "category" | "title"> & { author_name: string; body: string }): Promise<SuggestionItem> {
  return (await call<{ item: SuggestionItem }>("/api/suggestions", { method: "POST", headers: { ...(await publicHeaders()), "content-type": "application/json" }, body: JSON.stringify(s) })).item;
}
export async function voteSuggestion(id: string): Promise<{ votes: number; voted: boolean }> {
  return call(`/api/suggestions/${id}/vote`, { method: "POST", headers: await publicHeaders() });
}

/** Ask the server to send the welcome email (once). */
export async function sendWelcome() {
  try {
    await fetch(`${API_URL}/api/welcome`, { method: "POST", headers: await headers() });
  } catch {
    /* best effort */
  }
}
export async function adminTestEmail(): Promise<{ ok: boolean; to?: string; configured?: boolean; error?: string | null }> {
  try {
    const r = await fetch(`${API_URL}/api/admin/test-email`, { method: "POST", headers: await headers() });
    return await r.json();
  } catch {
    return { ok: false, error: "network" };
  }
}

/* ---------- shared helper: send files to an AI tool (cloud: Storage refs; local: multipart) ---------- */
async function postFiles<T>(path: string, files: File[], meta: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  if (cloud) {
    const refs = await uploadToStorage(files);
    return call<T>(path, { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ ...meta, files: refs }) }, signal);
  }
  const fd = new FormData();
  fd.append("meta", JSON.stringify(meta));
  files.forEach((f) => fd.append("files", f, f.name));
  return call<T>(path, { method: "POST", body: fd, headers: await headers() }, signal);
}

/* ---------- «بنك الأسئلة» ---------- */
export async function makeQBank(r: AnalysisResult, count: number, lang: Mode, topicIds?: string[]): Promise<QItem[]> {
  const body = { analysisId: r.id, count, lang, topicIds, level: r.meta.level, track: r.meta.track, context: cloud ? undefined : tutorContext(r) };
  return (await call<{ questions: QItem[] }>("/api/qbank", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify(body) })).questions;
}

/* ---------- «🎯 مراحل المهم» ---------- */
export async function makeStage(r: AnalysisResult, t: RankedTopic, lang: Mode): Promise<Stage> {
  const body = { analysisId: r.id, topicId: t.id, lang, level: r.meta.level, track: r.meta.track, ...(cloud ? {} : { context: tutorContext(r), topic: t.name, keyPoints: t.key_points.slice(0, 6) }) };
  return (await call<{ level: Stage }>("/api/level", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify(body) })).level;
}

/* ---------- «لخّص كتابك» ---------- */
export async function summarizeBook(files: File[], lang: Mode, topicNames: string[], signal?: AbortSignal): Promise<BookGuide> {
  return (await postFiles<{ book: BookGuide }>("/api/book", files, { lang, topicNames }, signal)).book;
}

/* ---------- «فرّغ دماغك» free recall check ---------- */
export interface RecallCheck { score: number; remembered: string[]; missed: string[]; wrong: { said: string; correct: string }[]; tip: string }
export async function recallCheck(a: AnalysisResult, topic: { id: string; name: string; key_points: string[]; why: string }, text: string, lang: Mode): Promise<RecallCheck> {
  const body = { analysisId: a.id, topicId: topic.id, text, lang, topic: cloud ? undefined : { name: topic.name, key_points: topic.key_points.slice(0, 12), why: topic.why.slice(0, 800) } };
  return (await call<{ check: RecallCheck }>("/api/recall", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify(body) })).check;
}

/* ---------- one conversation, two channels (website + WhatsApp) ---------- */
export interface ConvMsg { role: "user" | "assistant"; channel: "website" | "whatsapp" | "telegram"; content: string; created_at: string }
export async function conversation(analysisId: string): Promise<ConvMsg[] | null> {
  if (!cloud) return null;
  try {
    const r = await call<{ messages: ConvMsg[]; unavailable?: boolean }>(`/api/conversation?analysisId=${encodeURIComponent(analysisId)}`, { headers: await headers() });
    return r.unavailable ? null : r.messages;
  } catch {
    return null;
  }
}
export async function clearConversation(analysisId: string) {
  if (!cloud) return;
  await call(`/api/conversation?analysisId=${encodeURIComponent(analysisId)}`, { method: "DELETE", headers: await headers() }).catch(() => {});
}
export interface WaStatus { configured: boolean; number: string | null; linked: boolean; phone?: string | null; since?: string | null; optedOut?: boolean; unavailable?: boolean }
export const whatsapp = {
  status: async () => call<WaStatus>("/api/whatsapp/status", { headers: await headers() }),
  code: async () => call<{ code: string; expiresInMin: number; number: string | null; link: string | null; configured: boolean }>("/api/whatsapp/link-code", { method: "POST", headers: await headers() }),
  unlink: async () => call<{ ok: boolean }>("/api/whatsapp/unlink", { method: "POST", headers: await headers() }),
};
export interface TgStatus { configured: boolean; bot: string | null; linked: boolean; username?: string | null; since?: string | null; optedOut?: boolean; unavailable?: boolean }
let tgStatusP: { at: number; p: Promise<TgStatus> } | null = null;
export const telegram = {
  /** Shared for 20s: several cards asking at once make one request. */
  status: async (fresh = false) => {
    if (!fresh && tgStatusP && Date.now() - tgStatusP.at < 20_000) return tgStatusP.p;
    const p = (async () => call<TgStatus>("/api/telegram/status", { headers: await headers() }))();
    tgStatusP = { at: Date.now(), p };
    p.catch(() => { tgStatusP = null; });
    return p;
  },
  code: async () => call<{ code: string; expiresInMin: number; bot: string; link: string }>("/api/telegram/link-code", { method: "POST", headers: await headers() }),
  unlink: async () => call<{ ok: boolean }>("/api/telegram/unlink", { method: "POST", headers: await headers() }),
};

/* ---------- «ذاكر من غير ما ترفع حاجة» zero-upload learning ---------- */
export interface LearnQuiz { id: string; questions: { stem: string; options: string[] }[]; coverage_note: string }
export interface LearnQuizResult { score: number; total: number; results: { chosen: number; correct_option: number; correct: boolean; explanation: string; concept?: string; source?: { id: string } }[] }
export async function learn(body: { action: "explain" | "concepts" | "quiz" | "ask"; system: "thanaweya" | "azhar" | "bac" | "university"; track: string; curriculumKey?: string; subjectKey?: string; subject: string; lesson?: string; focusConcept?: string; sourceId?: string; question?: string; lang: Mode }) {
  return onceMore(async () => call<{ text?: string; quiz?: LearnQuiz; label?: string; quota?: QuotaStatus }>("/api/learn", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify(body) }));
}
export interface ActiveLearnAttempt {
  quiz: LearnQuiz;
  answers: (number | null)[];
  meta: { system: "thanaweya" | "azhar" | "bac" | "university"; track: string; subject: string; lesson: string; curriculumKey?: string | null; subjectKey?: string | null; sourceId?: string };
}
export async function fetchActiveLearnQuiz(id?: string) {
  return call<{ attempt: ActiveLearnAttempt | null }>(`/api/learn/quiz/active${id ? `?id=${encodeURIComponent(id)}` : ""}`, { headers: await headers() });
}
export interface LearnQuizHistoryItem {
  id: string; system: "thanaweya" | "azhar" | "bac" | "university"; track: string; subject: string; lesson: string; curriculumKey?: string; subjectKey?: string; lessonKey?: string;
  total: number; answered: number; score: number | null; submitted_at: string | null; created_at: string | null;
  result: LearnQuizResult | null;
}
export async function fetchLearnQuizHistory() {
  return call<{ history: LearnQuizHistoryItem[] }>("/api/learn/quiz/history", { headers: await headers() });
}
export interface LearningProfile {
  completedAttempts: number; totalQuestions: number; note: string;
  lessons: { system: "thanaweya" | "azhar" | "bac" | "university"; track: string; subject: string; lesson: string; curriculumKey: string; subjectKey: string; lessonKey: string;
    attempts: number; questions: number; correct: number; latest: string | null; accuracy: number;
    status: "needs_more_data" | "focus" | "strong" | "practice" }[];
  concepts: { system: "thanaweya" | "azhar" | "bac" | "university"; track: string; subject: string; lesson: string; curriculumKey: string; subjectKey: string; lessonKey: string; concept: string;
    attempts: number; questions: number; correct: number; latest: string | null; accuracy: number;
    status: "needs_more_data" | "focus" | "strong" | "practice" }[];
}
export async function fetchLearningProfile() {
  return call<{ profile: LearningProfile }>("/api/learn/profile", { headers: await headers() });
}
export async function answerLearnQuiz(id: string, index: number, choice: number) {
  return call<{ status: "saved" | "completed"; answered: number; total: number; result?: LearnQuizResult }>(`/api/learn/quiz/${encodeURIComponent(id)}/answer`, {
    method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ index, choice }),
  });
}

/* ---------- «ارفع المادة كاملة»: whole book in parts (cloud) ---------- */
export interface BookJob { id: string; name?: string; pages: number; status?: string; book?: BookGuide; parts: { from: number; to: number; reused?: boolean; status: "todo" | "done" | "failed"; result?: { chapters: BookGuide["chapters"]; unclear: string[] } }[] }
export const BOOK_MAX_MB = 50;
const bookOperations = new WeakMap<File, string>();
export async function bookStart(file: File, lang: Mode, topicNames: string[], analysisId?: string, parentId?: string): Promise<BookJob> {
  const operationId = bookOperations.get(file) ?? crypto.randomUUID();
  bookOperations.set(file, operationId);
  const [ref] = await uploadToStorage([file]);
  return (await call<{ job: BookJob }>("/api/book/start", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ operationId, file: { ...ref, mimetype: "application/pdf" }, lang, topicNames, analysisId, parentId }) })).job;
}
export async function bookPart(jobId: string, index: number) {
  return call<{ index: number; result: { chapters: BookGuide["chapters"]; unclear: string[] } }>("/api/book/part", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ jobId, index }) });
}
export async function startChapterQuiz(bookId: string, index: number, system: ActiveLearnAttempt["meta"]["system"]) {
  return call<{ id: string }>("/api/book/chapter-quiz", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ bookId, index, system }) });
}
export async function bookFinish(jobId: string): Promise<BookGuide> {
  return (await call<{ book: BookGuide }>("/api/book/finish", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ jobId }) })).book;
}
export async function bookJob(jobId: string): Promise<BookJob> {
  return (await call<{ job: BookJob }>(`/api/book/job/${jobId}`, { headers: await headers() })).job;
}

/* ---------- «صحّحلي» ---------- */
export async function gradeAnswer(files: File[], question: string, modelAnswer: string, marks: number, lang: Mode): Promise<GradeResult> {
  return (await postFiles<{ grade: GradeResult }>("/api/grade", files, { question, modelAnswer, marks, lang })).grade;
}

/* ---------- «سجّل المحاضرة» ---------- */
export const MAX_AUDIO_MB = 25;
type LecTopics = { topics?: { id: string; name: string }[] };
export async function lectureFromAudio(audio: File, meta: { subject: string; level: "thanaweya" | "university"; track: string; lang: Mode; consent: true } & LecTopics, signal?: AbortSignal): Promise<LectureResult> {
  if (cloud) {
    const [file] = await uploadToStorage([audio]);
    return call<LectureResult>("/api/lecture", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ file, meta }) }, signal);
  }
  const fd = new FormData();
  fd.append("meta", JSON.stringify(meta));
  fd.append("audio", audio, audio.name);
  return call<LectureResult>("/api/lecture", { method: "POST", body: fd, headers: await headers() }, signal);
}

/** «استوديو المحاضرة» from a PDF / slides / photos. */
export async function lectureFromDocs(files: File[], meta: { subject: string; level: "thanaweya" | "university"; track: string; lang: Mode } & LecTopics, signal?: AbortSignal): Promise<LectureResult> {
  return { notes: (await postFiles<{ notes: LectureResult["notes"] }>("/api/lecture-doc", files, meta, signal)).notes };
}

/** Lecture notes as a text "lecture" file, so a recorded lecture feeds the prediction analysis. */
export function lectureAsFile(l: LectureResult): File {
  const n = l.notes;
  const text = [
    `[Recorded lecture transcript] ${n.title}`,
    `Lecturer emphasis (said important / will come in the exam):`,
    ...n.emphasis.map((e) => `- [${e.time}] ${e.point} — "${e.quote}"`),
    `Key points:`,
    ...n.key_points.map((k) => `- ${k}`),
    ``,
    `Transcript:`,
    ...(n.sections ?? []).flatMap((s) => [`## ${s.heading} ${s.ref}`, ...s.points.map((p) => `- ${p}`)]),
    ...(l.transcript?.segments ?? []).map((s) => `[${String(Math.floor(s.start / 60)).padStart(2, "0")}:${String(Math.floor(s.start % 60)).padStart(2, "0")}] ${s.text}`),
  ].join("\n");
  return new File([text], `${n.title.replace(/[^\p{L}\p{N} ]/gu, "").slice(0, 40) || "lecture"}.txt`, { type: "text/plain" });
}

/* ---------- «حالة الربط» (admin checklist) ---------- */
export type ChainRow = { name: string; model: string; resting: boolean; restSeconds: number; lastError: string | null ; health?: { calls: number; successRate: number | null; timeouts: number; rateLimited: number; errors: number; p50Ms: number | null; p95Ms: number | null } };
export type Services = { supabase: boolean; claude: boolean; email: boolean; cron: boolean; stt: boolean; voice: boolean; ai_chain?: ChainRow[] };
export async function serviceStatus(): Promise<Services | null> {
  try {
    return ((await (await fetch(`${API_URL}/api/health`)).json()) as { services?: Services }).services ?? null;
  } catch {
    return null;
  }
}

/* ---------- 🎧 human-voice podcast ---------- */
/** «🎙️ مدرّس بودكاست»: one short part of the teacher's answer in a natural human-like voice. */
export async function teacherVoice(text: string, rate: number): Promise<Blob> {
  let r: Response;
  try {
    r = await fetch(`${API_URL}/api/teacher-voice`, { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ text, rate }) });
  } catch {
    throw new ApiError("network");
  }
  if (!r.ok) throw new ApiError(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "server");
  return r.blob();
}
export async function podcastAudio(lines: { speaker: "A" | "B"; line: string }[], rate: number): Promise<Blob> {
  let r: Response;
  try {
    r = await fetch(`${API_URL}/api/podcast-audio`, { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ lines, rate }) });
  } catch {
    throw new ApiError("network");
  }
  if (!r.ok) throw new ApiError(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "server");
  // Cloud mode answers with a signed Storage URL (big audio never streams through the function).
  if ((r.headers.get("content-type") ?? "").includes("application/json")) {
    const { url } = (await r.json()) as { url: string };
    const a = await fetch(url).catch(() => null);
    if (!a?.ok) throw new ApiError("server");
    return a.blob();
  }
  return r.blob();
}

/* ---------- «بنك امتحانات الدفعة» ---------- */
export type BankKind = "exam" | "lecture" | "syllabus" | "notes";
export interface BankItem {
  id: string;
  kind?: BankKind;
  level: "thanaweya" | "university";
  university_id: string | null;
  faculty_id: string | null;
  track: string | null;
  subject: string;
  professor: string | null;
  year: string;
  term: string | null;
  mimetype: string;
  bytes: number;
  official: boolean;
  uses: number;
  created_at: string;
}
export interface BankMeta {
  kind?: BankKind;
  level: "thanaweya" | "university";
  university_id: string | null;
  faculty_id: string | null;
  track: string | null;
  subject: string;
  professor: string | null;
  year: string;
  term: string | null;
}
export async function bankSearch(q: { level?: string; university?: string; faculty?: string; subject?: string; track?: string; kind?: string }): Promise<BankItem[]> {
  const qs = new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][]).toString();
  return (await call<{ items: BankItem[] }>(`/api/bank?${qs}`, {})).items;
}
export async function bankContribute(meta: BankMeta, file: File): Promise<{ status: "pending" | "approved" }> {
  if (cloud) {
    const s = await getSession();
    if (!supabase || !s) throw new ApiError("unauthorized");
    const path = `${s.user.id}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]+/g, "_").slice(-60)}`;
    const { error } = await supabase.storage.from("bank").upload(path, file, { contentType: file.type });
    if (error) throw new ApiError("upload_failed");
    return call("/api/bank", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ meta, file: { path, mimetype: file.type, bytes: file.size } }) });
  }
  const fd = new FormData();
  fd.append("meta", JSON.stringify(meta));
  fd.append("file", file, file.name);
  return call("/api/bank", { method: "POST", body: fd, headers: await headers() });
}
/** Download an approved paper as a File so it can be added to a new analysis. */
export async function bankFile(item: BankItem): Promise<File> {
  const r = await fetch(`${API_URL}/api/bank/${item.id}/file`, { headers: await headers() });
  if (!r.ok) throw new ApiError("not_found");
  const blob = await r.blob();
  const ext = item.mimetype === "application/pdf" ? "pdf" : item.mimetype.split("/")[1] || "bin";
  return new File([blob], `${item.subject}-${item.year}.${ext}`, { type: item.mimetype });
}

/* ---------- «مركز التحكم» (admin only — the server re-checks the admin role) ---------- */
export interface AdminStudentRow {
  id: string; email: string | null; full_name: string | null; whatsapp: string | null; level: string | null; track: string | null;
  role: string; plan: string; paid_until: string | null; status: "active" | "suspended"; suspended_reason: string | null;
  created_at: string; last_seen: string | null; max_devices: number; analyses: number;
}
/** Ch.8 «🧬 صورة الطالب» (server/src/twin.ts). */
export interface StudentTwin {
  subjects: { analysisId: string; subject: string; examInDays: number | null; readiness: number; counts: { new: number; learning: number; mastered: number }; weakest: string[]; openMistakes: number }[];
  total: { topics: number; mastered: number; openMistakes: number };
  nextExam: { subject: string; days: number } | null;
}
export interface AdminStudentDetail {
  twin?: StudentTwin;
  profile: AdminStudentRow & Record<string, unknown>;
  auth: { created_at: string; last_sign_in_at: string | null; providers: string[]; email_confirmed_at: string | null } | null;
  analyses: { id: string; subject: string; created_at: string; exam_date: string | null }[];
  usage: { kind: string; period: string; used: number }[];
  payments: { id: string; amount_egp: number; method: string; status: string; created_at: string }[];
  devices: { device: string; ip: string | null; user_agent: string | null; first_seen: string; last_seen: string }[];
  activity: { action: string; detail: Record<string, unknown>; ip: string | null; created_at: string }[];
  journey?: { kind: string; path: string; code: string; message?: string | null; created_at: string }[];
  tickets: { category: string; message: string; status: string; created_at: string }[];
  story?: StudentStory;
}
/** «🩺 مشاكله واتحلت إزاي» (server: agent/studentStory.ts). */
export interface StudentStoryItem {
  kind: "app" | "ticket"; title: string; fix?: string; tone: "bad" | "warn" | "info"; started: string; ended: string | null;
  state: "solved" | "open" | "expired" | "waiting_you" | "waiting_student"; how: string; took_ms: number | null; count: number; bot?: string; sample?: string;
}
export interface StudentStory {
  last: { label: string; at: string } | null;
  direction: { tone: "ok" | "warn" | "bad"; text: string };
  items: StudentStoryItem[];
  totals: { open: number; solved: number; avg_ms: number | null };
}

export type KnowledgeSourceRow = {
  id: string; title: string; source_url: string | null; publisher: string | null; owner_name: string | null;
  source_type: string; system: string; track: string | null; university_id: string | null; faculty_id: string | null;
  subject: string | null; lesson: string | null; source_year: string | null; rights_status: string;
  license_name: string | null; permission_evidence: string | null; verification_status: string; official: boolean;
  admin_notes: string | null; created_at: string;
};
export type KnowledgeSourceCreate = {
  title: string; source_url?: string | null; publisher?: string | null; owner_name?: string | null;
  source_type: string; system: string; track?: string | null; university_id?: string | null; faculty_id?: string | null;
  subject?: string | null; lesson?: string | null; source_year?: string | null; rights_status: string;
  license_name?: string | null; permission_evidence?: string | null;
};
export type KnowledgeSourceReview = {
  verification_status?: "pending" | "verified" | "rejected";
  rights_status?: string; official?: boolean; permission_evidence?: string | null; admin_notes?: string | null;
};

export interface AutomationFlags { admin_payment_alerts: boolean; daily_admin_report: boolean; expiry_reminders: boolean; auto_refund_stuck: boolean; weekly_digest: boolean; ops_bot?: boolean; room_daily?: boolean }
export interface AdminOverview {
  /** A number is null when it couldn't be counted (missing migration); the new fields are optional for older servers. */
  stats: {
    students: number | null; newToday: number | null; paidNow: number | null; analysesToday: number | null; pending: number | null; openTickets: number | null;
    tgLinked: number | null; revenueMonth: number | null; revenueToday: number | null; refundedToday: number | null; errors?: string[];
    day?: string; paidToday?: number | null; visitorsToday?: number | null; problemsToday?: { kinds: number; students: number; top: string | null } | null;
  } | null;
  statsError?: string | null;
  automation: AutomationFlags;
  adminTelegram: number;
  jobs: { id: string; user_id: string; status: string; error: string | null; created_at: string }[];
}
/** Tell the server a receipt was just sent → admins get it on Telegram with one-tap buttons. */
export async function paymentSubmitted(id: string) {
  await call("/api/payments/submitted", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => {});
}
/** «إلغاء التحليل»: the server stops it and gives the credit back. */
export async function cancelAnalysisOnServer(id: string): Promise<{ status: "cancelled" | "done" | "not_found" | "local" } | null> {
  if (!cloud) return null;
  try {
    return await call("/api/analyze/cancel", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ id }) });
  } catch {
    return null;
  }
}
/** «🧠 حلّ الأسئلة الناقصة»: the server solves past-paper questions left without an answer and saves them. */
export async function solveMissingAnswers(analysisId: string): Promise<{ result: AnalysisResult; solved: number; left?: number }> {
  return call("/api/papers/solve", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ analysisId }) });
}
/** Support message saved → admins hear it on Telegram + email, the student gets «وصلتنا رسالتك». */
export async function ticketSubmitted(id: string) {
  await call("/api/support/submitted", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => {});
}
/** The student writes again inside a ticket; the team gets it on Telegram + email with a reply button. */
export async function supportMessage(id: string, text: string) {
  return call<{ ok: boolean }>("/api/support/message", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ id, text }) });
}
/** «⭐ ننشر كلامك؟» — the student's own answer. */
export async function supportQuote(id: string, ok: boolean, rating?: number) {
  return call<{ ok: boolean }>("/api/support/quote", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ id, ok, rating }) });
}
/** «📜 قدّم تظلم رسمي» on a request the 48-hour clock closed unsolved. */
export async function supportAppeal(id: string, text: string) {
  return call<{ ok: boolean; id?: string }>("/api/support/appeal", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ id, text }) });
}
/** «🔔 إشعارات على الموبايل»: the server's public key, and this device's subscription. */
export async function pushKey(): Promise<string | null> {
  return (await call<{ key: string | null }>("/api/push/key", {})).key;
}
export async function pushSubscribe(subscription: PushSubscriptionJSON) {
  return call<{ ok: boolean; test: boolean }>("/api/push/subscribe", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ subscription }) });
}
/** The student opened the conversation → the team's read receipt. */
export async function supportRead(id: string) {
  await call("/api/support/read", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => {});
}
/** «مشكلتك اتحلت؟» — yes closes it (rating optional), no reopens it with what is still wrong. */
export async function supportResolve(id: string, solved: boolean, text?: string, rating?: number) {
  return call<{ ok: boolean }>("/api/support/resolve", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ id, solved, text, rating }) });
}
export interface NotifyTest {
  email: { to: string | null; ok: boolean; configured: boolean; from: string | null; error: string | null };
  telegram: { status: "sent" | "not_linked" | "not_configured" | "failed"; error: string | null };
}
export interface AdminTgRow { user_id: string; name: string | null; email: string | null; track: string | null; paid: boolean; username: string | null; linked_at: string; last_at: string | null; stopped_at: string | null }
/** «🤖 الموظفين»: one ✅/⚠️ card per employee (server: agent/staffHealth.ts). */
export interface StaffCard {
  key: string; icon: string; name: string; job: string; did: string; status: "ok" | "warn" | "off" | "unknown"; fix?: string;
  flag: keyof AutomationFlags | null; run?: "report" | "improve" | "expiry" | "sweep" | "weekly" | "ops" | "room"; runLabel?: string; go?: "team" | "reach" | "safety";
}
export interface AdminOps {
  ready: boolean; today: Record<string, number>;
  recent: { id: string; kind: string; code: string; action: string; ok: boolean; created_at: string; user_id: string | null; name: string | null }[];
  team?: TeamReport | null; staff?: StaffCard[];
}
/** «👥 فريق توقّع»: what the follow-up and subscriptions employees achieved (last 7 days). */
export interface TeamReport { days: number; follow_up: { reached: number; moved: number; why: Record<string, number> }; sales: { reached: number; moved: number; why: Record<string, number> } }
export const adminApi = {
  /** Prompt 1 · 1b: the vetted 2026 sample-paper files on Google Drive. */
  drivePapers: async () => call<{ papers: { id: string; subject: string; label: string }[] }>("/api/admin/drive-papers", { headers: await headers() }),
  /** The server downloads one public Drive PDF and adds it to the bank (approved, not flagged «رسمي»). */
  importDrive: async (b: { link: string; subject: string; label?: string; year?: string }) => call<{ id: string; skipped: boolean; bytes: number }>("/api/admin/bank-import-drive", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify(b) }),
  /** A shared exam was approved → the student is thanked on Telegram + email and gets a gift analysis. */
  bankApproved: async (id: string) => call<{ rewarded: boolean; gift?: boolean }>("/api/admin/bank-approved", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ id }) }),
  testNotify: async () => call<NotifyTest>("/api/admin/test-notify", { method: "POST", headers: await headers() }),
  /** Save the reply on the server and deliver it (Telegram + «تم الرد على رسالتك» email); says where it reached. */
  /** The admin opened the ticket → the student's tracker shows «فريق الدعم شاف رسالتك». */
  ticketSeen: async (id: string) => call<{ ok: boolean }>("/api/admin/ticket-seen", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => ({ ok: false })),
  ticketReply: async (id: string, reply: string, status: "answered" | "resolve") =>
    call<{ ok: boolean; tg: boolean; push?: boolean; email: boolean }>("/api/admin/ticket-reply", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ id, reply, status }) }),
  ticketReplied: async (id: string) =>
    call<{ ok: boolean; tg?: boolean; email?: boolean }>("/api/admin/ticket-replied", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => ({ ok: false })),
  knowledgeSources: async (status = "") =>
    (await call<{ items: KnowledgeSourceRow[] }>(`/api/admin/knowledge/sources?${new URLSearchParams(status ? { status } : {})}`, { headers: await headers() })).items,
  createKnowledgeSource: async (body: KnowledgeSourceCreate) =>
    call<{ item: KnowledgeSourceRow }>("/api/admin/knowledge/sources", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify(body) }),
  reviewKnowledgeSource: async (id: string, body: KnowledgeSourceReview) =>
    call<{ item: KnowledgeSourceRow }>(`/api/admin/knowledge/sources/${id}`, { method: "PATCH", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify(body) }),
  students: async (q: string, status: string) => (await call<{ items: AdminStudentRow[] }>(`/api/admin/students?${new URLSearchParams({ q, status })}`, { headers: await headers() })).items,
  /** Same call, with the platform-wide exact totals. */
  studentsWithTotals: async (q: string, status: string) => call<{ items: AdminStudentRow[]; totals: { total: number; paid: number; active7: number; suspended: number; activeToday?: number; active30?: number } | null }>(`/api/admin/students?${new URLSearchParams({ q, status })}`, { headers: await headers() }),
  student: async (id: string) => call<AdminStudentDetail>(`/api/admin/students/${id}`, { headers: await headers() }),
  act: async (id: string, body: { action: string; reason?: string; days?: number; n?: number; confirm?: string }) =>
    call<{ ok: boolean; paid_until?: string }>(`/api/admin/students/${id}`, { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify(body) }),
  /** «⭐ اطلب إذنه ننشر كلامه» in a support conversation. */
  quoteAsk: async (ticketId: string, text: string) =>
    call<{ ok: boolean; tg: boolean; email: boolean; error?: string }>(`/api/admin/tickets/${ticketId}/quote-ask`, { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ text }) }),
  /** «✉️ ابعتله رسالة» to one student: Telegram + email + their «الدعم». */
  message: async (id: string, text: string) =>
    call<{ ok: boolean; tg: boolean; push?: boolean; email: boolean; ticket?: string; error?: string }>(`/api/admin/students/${id}/message`, { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ text }) }),
  overview: async () => call<AdminOverview>("/api/admin/overview", { headers: await headers() }),
  online: async () => call<AdminOnline>("/api/admin/online", { headers: await headers() }),
  /** «🤖 موظف توقّع»: what the bot did in the last 24 h. */
  ops: async () => call<AdminOps>("/api/admin/ops", { headers: await headers() }),
  /** «📲 المربوطين بتيليجرام». */
  telegramLinks: async () => call<{ rows: AdminTgRow[] }>("/api/admin/telegram/links", { headers: await headers() }),
  /** «💬 أوضة الدفعة»: what students reported (hidden after 3 reports), with the real author. */
  roomFlagged: async () => call<{ posts: { id: string; room: string; user_id: string; body: string; reports: number; created_at: string }[]; replies: { id: string; post_id: string; user_id: string; body: string; reports: number; created_at: string }[] }>("/api/admin/room", { headers: await headers() }),
  roomRestore: async (id: string) => call<{ ok: true }>("/api/admin/room/restore", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ id }) }),
  aiUsage: async () => call<AiUsage>("/api/admin/ai-usage", { headers: await headers() }),
  /** «📈 صحة التحليلات» (server: agent/jobMetrics.ts). */
  analysisMetrics: async (days = 7) => call<AnalysisMetrics>(`/api/admin/analysis-metrics?days=${days}`, { headers: await headers() }),
  /** «🛟 أنقذ الطابور»: retry every queued analysis now. */
  retryQueueNow: async () => call<{ due: number; woke: boolean }>("/api/admin/analysis-queue/retry-now", { method: "POST", headers: await headers() }),
  insights: async (days = 14) => call<AdminInsights>(`/api/admin/insights?days=${days}`, { headers: await headers() }),
  saveAutomation: async (patch: Partial<AutomationFlags>) =>
    call<{ automation: AutomationFlags }>("/api/admin/automation", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify(patch) }),
  runAutomation: async (what: "report" | "improve" | "expiry" | "sweep" | "weekly" | "ops" | "room") =>
    call<Record<string, number>>("/api/admin/automation/run", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ what }) }),
  notify: async (userId: string, kind: "activated" | "rejected", note?: string, amount?: number) =>
    call<{ ok: boolean }>("/api/admin/notify", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ userId, kind, note, amount }) }).catch(() => ({ ok: false })),
  broadcast: async (b: { subject: string; text: string; audience: "all" | "paid" | "free"; test: boolean }) =>
    call<{ ok: boolean; sent: number; total: number; capped?: number; telegram?: number; telegramTotal?: number; configured: boolean; telegramConfigured?: boolean; emailError?: string | null }>("/api/admin/broadcast", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify(b) }),
  telegram: async () =>
    call<{ configured: boolean; token: boolean; bot?: string | null; expected: string; webhookSet?: boolean; webhookUrl?: string | null; pending?: number; lastError?: { message: string; at: string | null } | null; apiError?: string | null; tables?: boolean; linked?: number; last24h?: { in: number; failed: number } }>("/api/admin/telegram", { headers: await headers() }),
  testChain: async () =>
    call<{ results: { name: string; label: string; model: string; ok: boolean; ms: number; reply?: string; error?: string; advice?: string }[]; missing: string[]; hints: string[] }>("/api/admin/ai-chain/test", { method: "POST", headers: await headers() }),
  telegramSetup: async () => call<{ ok: boolean; url: string; bot: string | null }>("/api/admin/telegram/setup", { method: "POST", headers: await headers() }),
  whatsapp: async () =>
    call<{ configured: boolean; provider?: string; env: Record<string, string | boolean | null>; webhook: string; connection?: { state: string; httpStatus?: number; sessionStatus?: string; messageWebhook?: boolean | null; reason?: string; redirectTo?: string }; tables: boolean; linked: number; last24h: { in: number; out: number; failed: number }; traces?: { trace_id: string; created_at: string; status: string; elapsed_ms: number; accepted_count: number; failed_count: number }[]; errors: { direction: string; status: string; error: string; created_at: string }[] }>("/api/admin/whatsapp", { headers: await headers() }),
  aiSelfTest: async () =>
    call<{ configured: boolean; tier?: string; tiers?: { task: string; configured: string; served: string | null; ms: number; error: string | null }[]; voice?: { ok: boolean; ms: number; error: string | null; provider: string | null } }>("/api/admin/ai-selftest", { method: "POST", headers: await headers() }),
  trace: async (prefix: string) => (await call<{ items: { id: string; email: string | null; full_name: string | null; whatsapp: string | null; track: string | null; created_at: string }[] }>("/api/admin/trace", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify({ prefix }) })).items,
};

/** «⚡ سعة الذكاء الاصطناعي» (server: agent/aiUsage.ts). */
/** «📈 صحة التحليلات»: computed from recorded rows only; null = not enough data. */
export interface AnalysisMetrics {
  days: number; total: number; done: number; failed: number; refunded: number; running: number; stuck: number;
  successRate: number | null;
  platformFailed: number; studentSide: number; inQueue: number; doneLater: number;
  duration: { p50: number; p95: number; p99: number; n: number } | null;
  firstResult: { p50: number; p95: number; n: number } | null;
  reasons: { reason: string; n: number }[];
  queue: { waiting: number; running: number; done: number; failed: number; retries: number; maxAttempts: number };
  providers: { name: string; resting: boolean; restSeconds: number; lastError: string | null }[];
  geminiOn: boolean; geminiStrongLeft: boolean; paidProviders: string[];
}
export interface AiUsage {
  ready: boolean;
  today?: { ok: number; fail: number; cache: number; paid: number };
  capacity?: number; used?: number; pct?: number; projected?: number | null; students?: number; perStudent?: number | null; roomFor?: number | null;
  level?: "ok" | "warn" | "bad"; advice?: string;
  providers?: { name: string; label: string; ok: number; fail: number; est: number | null; out: boolean; note: string | null }[];
  days?: { day: string; ok: number; fail: number; cache: number }[];
}

/** «📈 الزيارات ومشاكل الطلاب» (server: agent/insights.ts). */
export interface AdminInsights {
  /** Ch.19: sign-up → first analysis (minutes), and the first-question answers. */
  features?: { id: string; open: number; start: number; done: number }[];
  firstValue?: { newcomers: number; reached: number; medianMin: number | null; within10: number; choices: { id: string; n: number }[]; asked: number };
  ready: boolean;
  funnel?: { since: string; visitors: number; opened: number; signups: number; analysed: number; checkout?: number; requested?: number; paid?: number; returned?: number; cohort?: boolean };
  exits?: { code: string; ar: string; n: number }[];
  exitNotes?: { text: string; at: string }[];
  days: { day: string; visits: number; visitors: number; active?: number; signups: number; analyses: number }[];
  active?: { today: number; returning: number; week: number; regulars: number };
  today: { visitors: number; signedIn: number; now: number };
  range: { visitors: number; signedIn: number; signups: number; analysed: number; visits: number; opened?: number };
  devices: { name: string; n: number }[];
  logins?: { device: string; opened: number; done: number }[];
  pages: { name: string; n: number }[];
  escape?: { banner: number; tapped: number; arrived: number; movie: number; signedIn: number };
  trial?: { shown: number; asked: number; answered: number; saved: number; capped: number; signedIn: number };
  otp?: { sent: number; ok: number };
  problems: { code: string; ar: string; fix: string; tone: "bad" | "warn" | "info"; count: number; students: number; last: string; sample: string; fixed?: boolean; devices?: { name: string; n: number }[]; first?: string; since?: string; state?: "active" | "back" | "solved"; solvedAt?: string | null }[];
  tickets: { category: string; open: number }[];
}

/** «🟢 مين أونلاين دلوقتي» (server: agent/presence.ts). */
export interface AdminOnlineRow { visitor: string; user_id: string | null; name: string; phone: string; level: string; track: string; plan: "paid" | "free"; path: string; device: string; since: string; last_seen: string; analysing: boolean }
export interface AdminOnline { ready: boolean; now: { total: number; students: number; guests: number }; last15: number; today: number; rows: AdminOnlineRow[] }

/** «👥 دفعتك هنا»: real counts from the student's batch (server: social.ts). Cached for the session. */
export interface Social { batch: number; faculty: number; kind: "uni" | "school" | null; activeToday?: number }
let socialP: Promise<Social | null> | null = null;
export function social(): Promise<Social | null> {
  return (socialP ??= (async () => call<Social>("/api/social", { headers: await headers() }))().catch(() => { socialP = null; return null; }));
}

/* ---------- «💬 أوضة الدفعة»: anonymous batch rooms (server: room.ts, roomDb.ts) ---------- */
export type RoomScope = "batch" | "all";
export interface RoomPost { id: string; emoji: string; name: string; mine: boolean; subject: string; body: string; replies: number; votes: number; voted: boolean; solved: boolean; ai: boolean; created_at: string; last_at: string; daily?: boolean; topic?: string; hero?: boolean }
export interface RoomReply { id: string; emoji: string; name: string; mine: boolean; op: boolean; ai: boolean; body: string; votes: number; voted: boolean; best: boolean; hero?: boolean; created_at: string }
export interface RoomHero { emoji: string; name: string; points: number; rank: number; me: boolean }
export interface RoomFeed { scope: RoomScope; room: RoomScope | null; hasBatch: boolean; me?: { emoji: string; name: string }; posts: RoomPost[]; hot: { subject: string; n: number }[]; week: { questions: number; people: number }; heroes?: RoomHero[]; myPoints?: number; digest?: { summary: string; topics: string[] } | null }
export interface RoomThread { post: RoomPost; replies: RoomReply[]; owner: boolean; scope: RoomScope }

const jsonPost = async <T,>(path: string, body: unknown) => call<T>(path, { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify(body) });
export async function roomFeed(scope: RoomScope, opts: { sort?: "new" | "open"; subject?: string; before?: string } = {}): Promise<RoomFeed> {
  const q = new URLSearchParams({ scope, sort: opts.sort ?? "new", ...(opts.subject ? { subject: opts.subject } : {}), ...(opts.before ? { before: opts.before } : {}) });
  return call<RoomFeed>(`/api/room?${q}`, { headers: await headers() });
}
/** How many batch questions wait for an answer (bottom-bar dot). Cached 2 min; 0 on any error. */
let pulse: { at: number; n: Promise<number> } | null = null;
export function roomPulse(): Promise<number> {
  if (pulse && Date.now() - pulse.at < 120_000) return pulse.n;
  pulse = { at: Date.now(), n: roomFeed("batch", { sort: "open" }).then((f) => (f.room ? f.posts.length : 0)).catch(() => 0) };
  return pulse.n;
}
export const roomThread = async (id: string) => call<RoomThread>(`/api/room/post/${encodeURIComponent(id)}`, { headers: await headers() });
export const roomPost = (scope: RoomScope, subject: string, body: string, topic = "") => jsonPost<{ id: string }>("/api/room/post", { scope, subject, body, topic });
export const roomReply = (post: string, body: string) => jsonPost<{ id: string }>("/api/room/reply", { post, body });
export const roomAi = (post: string) => jsonPost<{ id: string; quota?: QuotaStatus }>("/api/room/ai", { post });
export const roomVote = (id: string) => jsonPost<{ votes: number; voted: boolean }>("/api/room/vote", { id });
export const roomReport = (id: string, reason: string) => jsonPost<{ ok: true }>("/api/room/report", { id, reason });
export const roomSolve = (post: string, reply: string) => jsonPost<{ ok: true }>("/api/room/solve", { post, reply });
export const roomDelete = (id: string) => jsonPost<{ ok: true }>("/api/room/delete", { id });

/** The student-facing reason for a room error code. */
export function roomErrorText(code: string, ar: boolean): string {
  const m: Record<string, [string, string]> = {
    room_contact: ["ممنوع أرقام تليفونات أو لينكات أو حسابات هنا — عشان محدش يتعرف ومحدش يتنصب عليه 🔒", "No phone numbers, links or handles — everyone stays anonymous 🔒"],
    room_leak: ["مفيش امتحانات متسربة ولا بيع هنا. اسألوا بعض في المنهج وتوقّع يساعدكم 💪", "No leaked exams or selling here. Ask about the syllabus 💪"],
    room_rude: ["خلّي الكلام محترم — الأوضة دي لكل الدفعة 🙏", "Keep it respectful 🙏"],
    room_short: ["اكتب سؤالك بتفصيل أكتر شوية", "Add a bit more detail"],
    room_long: ["الرسالة طويلة قوي — اختصرها شوية", "Too long — shorten it a bit"],
    rate_limited: ["استنى شوية قبل ما تكتب تاني ⏳", "Slow down a little ⏳"],
    quota_exceeded: ["خلصت أسئلة المدرّس النهارده — اشترك أو استنى لبكرة", "Today's tutor questions are used up"],
    already_answered: ["توقّع جاوب على السؤال ده قبل كده", "Tawaqqa already answered this"],
    no_batch: ["كمّل بيانات كليتك/شعبتك من الإعدادات عشان تدخل أوضة دفعتك", "Complete your faculty/track in Settings to join your batch room"],
    room_cloud_only: ["الأوضة محتاجة حساب", "Rooms need an account"],
    room_not_ready: ["الأوضة بتتجهز وهتفتح قريب جدًا ⏳", "The room is being set up — opening very soon ⏳"],
    not_found: ["الرسالة دي اتمسحت", "This was removed"],
  };
  const t = m[code];
  return t ? t[ar ? 0 : 1] : aiBusyText(code, ar) ?? (ar ? "حصلت مشكلة، جرّب تاني" : "Something went wrong, try again");
}

/* ---------- «📬 صندوق توقّع» ---------- */
export interface InboxNotice { id: string; title: string; text: string; tg: boolean; at: string }
export interface InboxAnswer { id: string; question: string; answer: string | null; status: string; created_at: string; answered_at: string | null }
export async function inbox(): Promise<{ notices: InboxNotice[]; answers: InboxAnswer[]; telegram: boolean }> {
  return call("/api/inbox", { headers: await headers() });
}
export const inboxSeen = (ids: string[]) => jsonPost<{ ok: boolean }>("/api/inbox/seen", { ids });

/* ---------- Admin «💬 أوضة الدفعة» ---------- */
export interface AdminRoomRow { room: string; members: number; posts: number; week: number; open: number; solved: number; hidden: number; replies: number; replies_week: number; people_week: number; last_at: string | null }
export interface AdminRoomPost { id: string; emoji: string; alias: string; user_id: string | null; real: string | null; subject: string; topic: string; body: string; replies: number; votes: number; solved: boolean; hidden: boolean; reports: number; daily: boolean; created_at: string; last_at: string }
export interface AdminRoomReply { id: string; emoji: string; alias: string; user_id: string | null; real: string | null; ai: boolean; body: string; votes: number; hidden: boolean; reports: number; best: boolean; op: boolean; created_at: string }
export const adminRoom = {
  overview: async () => call<{ rooms: AdminRoomRow[]; totals: { rooms: number; posts: number; week: number; open: number; hidden: number; replies: number; replies_week: number; people_week: number } }>("/api/admin/room/overview", { headers: await headers() }),
  posts: async (room: string, filter: "all" | "open" | "hidden" | "solved", before?: string) =>
    call<{ posts: AdminRoomPost[] }>(`/api/admin/room/posts?${new URLSearchParams({ room, filter, ...(before ? { before } : {}) })}`, { headers: await headers() }),
  thread: async (id: string) => call<{ post: AdminRoomPost & { room: string }; replies: AdminRoomReply[] }>(`/api/admin/room/thread/${encodeURIComponent(id)}`, { headers: await headers() }),
  hide: (id: string, hidden: boolean) => jsonPost<{ ok: boolean }>("/api/admin/room/hide", { id, hidden }),
  post: (room: string, body: string, subject = "") => jsonPost<{ id: string }>("/api/admin/room/post", { room, body, subject }),
  reply: (postId: string, body: string) => jsonPost<{ id: string }>("/api/admin/room/reply", { postId, body }),
};

/* «⭐ آراء المشتركين» (server: agent/reviews.ts) */
export interface Testimonial { id: string; first_name: string; subject: string; rating: number; topics_hit: number | null; comment: string | null; subscriber?: boolean }
export interface PublicReviews { items: Testimonial[]; stats: { count: number; avg: number } }
let tP: Promise<PublicReviews> | null = null;
/** Real reviews, subscribers first, + the real average (cached for the session). */
export function publicReviews(): Promise<PublicReviews> {
  return (tP ??= call<PublicReviews>("/api/testimonials", {}).then((r) => ({ items: r.items ?? [], stats: r.stats ?? { count: 0, avg: 0 } })).catch(() => { tP = null; return { items: [], stats: { count: 0, avg: 0 } }; }));
}
export function publicTestimonials(): Promise<Testimonial[]> {
  return publicReviews().then((r) => r.items);
}
export async function reviewState(): Promise<{ eligible: boolean; done: boolean; subscriber?: boolean }> {
  return call("/api/review", { headers: await headers() });
}
export async function sendReview(body: { rating: number; comment: string; public_ok: boolean }): Promise<{ ok: boolean; published: boolean }> {
  tP = null;
  return call("/api/review", { method: "POST", headers: { ...(await headers()), "content-type": "application/json" }, body: JSON.stringify(body) });
}

/* ───────── «👨‍👩‍👦 ولي الأمر»: private report link + paying from the parent's page ───────── */
export interface ParentReport {
  /** The sibling-discount link (its own signature: it never opens this report). */
  familyToken?: string;
  name: string;
  paid: boolean;
  paidUntil: string | null;
  pending: boolean;
  week: { minutes: number; activeDays: number; questions: number; mastered: number };
  subjects: { subject: string; top: string[]; mastered: number; total: number }[];
  nextExam: { subject: string; days: number } | null;
  since: string | null;
  pay?: { vodafone_cash: string; instapay: string };
  bot?: string | null;
}
export const parentLinkToken = async () => (await call<{ token: string }>("/api/parent-link", { headers: await headers() })).token;
export const getParentReport = (token: string) => call<ParentReport>(`/api/parent/${encodeURIComponent(token)}`, {});
export const parentPay = (token: string, body: { plan_code: "exam_pass" | "monthly" | "all"; method: "vodafone_cash" | "instapay"; sender: string; receipt: string }) =>
  call<{ ok: boolean }>(`/api/parent/${encodeURIComponent(token)}/pay`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

/** «✅ التوقعات اتحققت؟»: real post-exam logs, aggregated (ready=false until there's enough). */
export interface Proof { ready: boolean; students: number; questions: number; hit: number; subjects: { subject: string; questions: number; hit: number }[] }
export const getProof = () => call<Proof>("/api/proof", {});
export const familyCheck = async (token: string) => call<{ ok: boolean; name?: string }>(`/api/family/${encodeURIComponent(token)}`, { headers: await headers() });

/** «✨ جرّب من غير تسجيل»: one real explanation before sign-up (no account, limited per visitor). */
export async function tryLesson(body: { system: "thanaweya" | "azhar" | "bac" | "university"; subject: string; lesson: string }, visitorId: string, signal?: AbortSignal): Promise<string> {
  let r: Response;
  try {
    r = await fetch(`${API_URL}/api/try`, { method: "POST", signal, headers: { "content-type": "application/json", "x-visitor-id": visitorId }, body: JSON.stringify(body) });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiError("network");
  }
  const data = (await r.json().catch(() => ({}))) as { text?: string; error?: string };
  if (!r.ok || !data.text) throw new ApiError(data.error || (r.status >= 500 ? "internal" : "generic"));
  return data.text;
}
