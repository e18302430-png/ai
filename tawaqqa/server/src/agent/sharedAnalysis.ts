/**
 * «⚡ المحاضرة مرة واحدة للدفعة»: when a student uploads exactly the same files (byte for byte) with the
 * same request as someone before them — same subject, level, teacher, exam date, language and notes —
 * they get that analysis back in a second, without calling the AI again. A whole batch uploading the
 * same lecture costs one AI analysis instead of hundreds.
 *
 * Stored in «ai_cache» (0033) under an "an|" key, kept 30 days. Nothing personal is shared: the key
 * includes everything the student typed, so a match means the request itself was identical, and the
 * file names shown back are the student's own.
 */
import { createHash, randomUUID } from "node:crypto";
import { countAi } from "../aiCount.js";
import * as cloud from "../cloud.js";
import type { AnalysisResult, AnalyzeMeta } from "../schemas.js";

type FileLike = { buffer: Buffer; originalname: string };

const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");
const MAX_AGE_MS = 30 * 86_400_000;

/** Pure: the fingerprint of an analysis request. Same files in the same order + same request → same key. */
export function shareKey(files: FileLike[], meta: AnalyzeMeta): string | null {
  if (!files.length) return null; // typed notes only: personal, never shared
  const norm = (s: string | undefined) => (s ?? "").trim().replace(/\s+/g, " ").toLowerCase();
  const fp = {
    v: 1,
    files: files.map((f) => sha(f.buffer)),
    kinds: meta.files.map((f) => [f.kind, norm(f.label)]),
    level: meta.level,
    track: norm(meta.track),
    subject: norm(meta.subject),
    teacher: norm(meta.teacher),
    examDate: norm(meta.examDate),
    lang: meta.lang,
    out: meta.out ?? "",
    hints: norm(meta.hints),
  };
  return `an|${sha(JSON.stringify(fp))}`;
}

/** Pure: an earlier student's result, made this student's own (new id and time, their file names and request). */
export function adopt(saved: AnalysisResult, files: FileLike[], meta: AnalyzeMeta): AnalysisResult {
  const { files: _f, ...mine } = meta;
  const r = structuredClone(saved) as AnalysisResult & { bankUsed?: unknown };
  delete r.bankUsed; // set per request by the caller
  r.id = meta.request_id ?? randomUUID();
  r.created_at = new Date().toISOString();
  r.meta = { ...r.meta, ...mine, lang: r.meta.lang, file_count: meta.files.length };
  if (Array.isArray(r.detectedFiles)) {
    // Stored as "#<file number>": put back this student's own file name.
    r.detectedFiles = r.detectedFiles.map((d) => ({ ...d, name: files[Number(/^#(\d+)$/.exec(d.name)?.[1]) - 1]?.originalname ?? d.name }));
  }
  return r;
}

export async function findShared(key: string | null): Promise<AnalysisResult | null> {
  if (!key || !cloud.cloudMode) return null;
  try {
    const { data } = await cloud.admin!.from("ai_cache").select("answer,hits,created_at").eq("key", key).maybeSingle();
    const row = data as { answer: string; hits: number; created_at: string } | null;
    if (!row || Date.now() - new Date(row.created_at).getTime() > MAX_AGE_MS) return null;
    const saved = JSON.parse(row.answer) as AnalysisResult;
    if (!saved?.topics?.length) return null;
    void cloud.admin!.from("ai_cache").update({ hits: row.hits + 1 }).eq("key", key).then(() => {}, () => {});
    countAi("cache", true);
    return saved;
  } catch {
    return null; // no cache table, or a broken row: analyse as usual
  }
}

export async function shareResult(key: string | null, result: AnalysisResult, files: FileLike[]): Promise<void> {
  if (!key || !cloud.cloudMode || !result?.topics?.length) return;
  const { bankUsed: _b, ...clean } = result as AnalysisResult & { bankUsed?: unknown };
  // File names are the uploader's: store the file's number instead (adopt() puts the next student's name back).
  const stored = { ...clean, detectedFiles: (clean.detectedFiles ?? []).map((d) => { const n = files.findIndex((f) => f.originalname === d.name); return { ...d, name: n >= 0 ? `#${n + 1}` : "" }; }) };
  await cloud.admin!.from("ai_cache").upsert({ key, answer: JSON.stringify(stored), hits: 0, created_at: new Date().toISOString() }).then(() => {}, () => {});
}
