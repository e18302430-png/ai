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
const URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
export const cloudMode = !!(URL && SERVICE_KEY);

export const admin: SupabaseClient | null = cloudMode
  ? createClient(URL!, SERVICE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } })
  : null;

const num = (v: string | undefined, d: number) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : d);
export const FREE_PER_MONTH = num(process.env.FREE_ANALYSES_PER_MONTH, 2);

export async function userFrom(req: express.Request): Promise<User | null> {
  if (!admin) return null;
  const header = req.header("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token);
  return error ? null : data.user;
}

export async function profileOf(uid: string) {
  const { data } = await admin!.from("profiles").select("whatsapp, paid_until, role").eq("id", uid).maybeSingle();
  return data as { whatsapp: string | null; paid_until: string | null; role: string } | null;
}

export async function quotaStatus(uid: string) {
  const month = cairoMonth();
  const [{ data: usage }, profile] = await Promise.all([
    admin!.from("usage").select("used").eq("user_id", uid).eq("month", month).maybeSingle(),
    profileOf(uid),
  ]);
  const paid = !!profile?.paid_until && new Date(profile.paid_until) > new Date();
  const used = (usage?.used as number | undefined) ?? 0;
  return { paid, used, limit: FREE_PER_MONTH, remaining: paid ? null : Math.max(0, FREE_PER_MONTH - used), paid_until: profile?.paid_until ?? null };
}

export async function reserve(uid: string): Promise<boolean> {
  const { data, error } = await admin!.rpc("reserve_analysis", { p_user: uid, p_limit: FREE_PER_MONTH });
  if (error) throw error;
  return data === true;
}

export async function refund(uid: string) {
  await admin!.rpc("refund_analysis", { p_user: uid });
}

const ALLOWED = /^(application\/pdf|image\/(jpeg|png|webp)|text\/plain)$/;
export interface StoredFileRef {
  path: string;
  mimetype: string;
  name: string;
}

/** Download the user's uploads. Paths must live under "<uid>/" (enforced here and by Storage RLS). */
export async function fetchUploads(uid: string, refs: StoredFileRef[], maxTotalBytes: number): Promise<UploadedFile[]> {
  const out: UploadedFile[] = [];
  let total = 0;
  for (const ref of refs) {
    if (!ref.path.startsWith(`${uid}/`) || ref.path.includes("..")) throw new Error("forbidden_path");
    if (!ALLOWED.test(ref.mimetype)) throw new Error("unsupported_type");
    const { data, error } = await admin!.storage.from("uploads").download(ref.path);
    if (error || !data) throw new Error("missing_file");
    const buffer = Buffer.from(await data.arrayBuffer());
    total += buffer.length;
    if (total > maxTotalBytes) throw new Error("too_large");
    out.push({ buffer, mimetype: ref.mimetype, originalname: ref.name.slice(0, 120) });
  }
  return out;
}

export async function removeUploads(refs: StoredFileRef[]) {
  if (refs.length) await admin!.storage.from("uploads").remove(refs.map((r) => r.path));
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
}

export async function loadAnalysis(uid: string, id: string): Promise<AnalysisResult | null> {
  const { data } = await admin!.from("analyses").select("result").eq("id", id).eq("user_id", uid).maybeSingle();
  return (data?.result as AnalysisResult) ?? null;
}

export async function insertTicket(uid: string, category: string, message: string, context: Record<string, unknown>) {
  const { error } = await admin!.from("tickets").insert({ user_id: uid, category, message, context });
  if (error) throw error;
}

function cairoMonth() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit" }).format(new Date()).slice(0, 7);
}
