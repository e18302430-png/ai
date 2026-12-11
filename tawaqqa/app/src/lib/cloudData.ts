import { getSession, supabase } from "./supabase";

/* Everything here talks to Supabase directly; Row Level Security decides who sees what. */

export type PayMethod = "vodafone_cash" | "instapay";
export interface Payment {
  id: string;
  user_id: string;
  plan_code: string;
  amount_egp: number;
  method: string;
  sender_phone: string | null;
  reference: string | null;
  receipt_path: string | null;
  status: "pending" | "approved" | "rejected";
  admin_note: string | null;
  created_at: string;
  reviewed_at: string | null;
}
export interface Ticket {
  id: string;
  user_id: string;
  category: string;
  message: string;
  context: Record<string, unknown>;
  status: "open" | "answered" | "closed";
  admin_reply: string | null;
  created_at: string;
  updated_at?: string;
}
export interface Feedback {
  id: string;
  user_id: string;
  subject: string;
  rating: number;
  topics_hit: number | null;
  comment: string | null;
  public_ok: boolean;
  approved: boolean;
  created_at: string;
}
export interface ProfileLite {
  id: string;
  full_name: string | null;
  email: string | null;
  whatsapp: string | null;
}

async function uid() {
  const s = await getSession();
  if (!s || !supabase) throw new Error("unauthorized");
  return s.user.id;
}

/* ---------- payments ---------- */
export async function submitPayment(p: { plan_code: "all" | string; amount_egp: number; method: PayMethod; sender_phone: string; reference: string; receipt?: File | null }) {
  const id = await uid();
  let receipt_path: string | null = null;
  if (p.receipt) {
    receipt_path = `${id}/${crypto.randomUUID()}-${p.receipt.name.replace(/[^\w.-]+/g, "_").slice(-40)}`;
    const { error } = await supabase!.storage.from("receipts").upload(receipt_path, p.receipt, { contentType: p.receipt.type });
    if (error) throw error;
  }
  const { data, error } = await supabase!.from("payments").insert({ user_id: id, plan_code: p.plan_code, amount_egp: p.amount_egp, method: p.method, sender_phone: p.sender_phone, reference: p.reference || null, receipt_path }).select("id").single();
  if (error) throw error;
  return (data as { id: string } | null)?.id ?? null;
}

/* ---------- settings the admin edits (migration 0025) ---------- */
export interface PaySettings { vodafone_cash: string; instapay: string }
/** Where students transfer to — set from the admin panel; the build-time env vars are the fallback. */
export async function paySettings(fallback: PaySettings): Promise<PaySettings> {
  if (!supabase) return fallback;
  const { data, error } = await supabase.from("app_settings").select("value").eq("key", "public.payments").maybeSingle();
  if (error || !data) return fallback;
  const v = data.value as Partial<PaySettings>;
  return { vodafone_cash: (v.vodafone_cash || "").trim() || fallback.vodafone_cash, instapay: (v.instapay || "").trim() || fallback.instapay };
}
export async function myPayments(): Promise<Payment[]> {
  const id = await uid();
  const { data } = await supabase!.from("payments").select("*").eq("user_id", id).order("created_at", { ascending: false });
  return (data as Payment[]) ?? [];
}

/* ---------- support ---------- */
export async function createTicket(category: string, message: string, context: Record<string, unknown> = {}) {
  const id = await uid();
  const { data, error } = await supabase!.from("tickets").insert({ user_id: id, category, message, context }).select("id").maybeSingle();
  if (error) throw error;
  // Admins get it on Telegram + email right away; the student gets «وصلتنا رسالتك».
  const tid = (data as { id: string } | null)?.id;
  if (tid) void import("./api").then((m) => m.ticketSubmitted(tid)).catch(() => {});
}
export async function myTickets(): Promise<Ticket[]> {
  const id = await uid();
  const { data } = await supabase!.from("tickets").select("*").eq("user_id", id).order("created_at", { ascending: false });
  return (data as Ticket[]) ?? [];
}

/* ---------- "what students say" ---------- */
export async function submitFeedback(f: { analysis_id: string; subject: string; rating: number; topics_hit: number | null; comment: string; public_ok: boolean }) {
  const id = await uid();
  const { error } = await supabase!.from("exam_feedback").insert({ user_id: id, ...f });
  if (error) throw error;
}
export async function testimonials(): Promise<{ id: string; first_name: string; subject: string; rating: number; topics_hit: number | null; comment: string | null; subscriber?: boolean }[]> {
  const fromServer = await (await import("./api")).publicTestimonials().catch(() => []);
  if (fromServer.length) return fromServer;
  if (!supabase) return [];
  const { data } = await supabase.from("testimonials").select("*").order("created_at", { ascending: false }).limit(12);
  return (data as { id: string; first_name: string; subject: string; rating: number; topics_hit: number | null; comment: string | null }[]) ?? [];
}

/* ---------- parent report ---------- */
export async function saveParent(parent_whatsapp: string | null, parent_consent: boolean) {
  const id = await uid();
  const { error } = await supabase!.from("profiles").update({ parent_whatsapp, parent_consent }).eq("id", id);
  if (error) throw error;
}

/* ---------- admin (RLS: role = 'admin') ---------- */
export const admin = {
  async savePaySettings(v: PaySettings) {
    const { error } = await supabase!.from("app_settings").upsert({ key: "public.payments", value: v, updated_at: new Date().toISOString() });
    if (error) throw error;
  },
  /** «المشرفين»: who can open the admin panel. */
  async admins(): Promise<{ email: string | null; full_name: string | null; created_at: string }[]> {
    const { data, error } = await supabase!.rpc("list_admins");
    if (error) throw error;
    return data ?? [];
  },
  /** Returns "ok" | "not_found" (never signed in) | "self" | "last_admin". */
  async setAdmin(email: string, makeAdmin: boolean): Promise<string> {
    const { data, error } = await supabase!.rpc("set_admin", { p_email: email, p_admin: makeAdmin });
    if (error) throw error;
    return data as string;
  },
  async payments(status: "pending" | "approved" | "rejected" | "all") {
    let q = supabase!.from("payments").select("*").order("created_at", { ascending: false }).limit(200);
    if (status !== "all") q = q.eq("status", status);
    // An unfinished instant payment (Paymob) is a checkout the student left, not something to review.
    if (status === "pending") q = q.neq("method", "paymob");
    const { data, error } = await q;
    if (error) throw error;
    return (data as Payment[]) ?? [];
  },
  async profiles(ids: string[]): Promise<Record<string, ProfileLite>> {
    if (ids.length === 0) return {};
    const { data } = await supabase!.from("profiles").select("id,full_name,email,whatsapp").in("id", [...new Set(ids)]);
    return Object.fromEntries(((data as ProfileLite[]) ?? []).map((p) => [p.id, p]));
  },
  async receiptUrl(path: string) {
    const { data } = await supabase!.storage.from("receipts").createSignedUrl(path, 300);
    return data?.signedUrl ?? null;
  },
  async approve(id: string, days: number, note: string) {
    const { error } = await supabase!.rpc("approve_payment", { p_id: id, p_days: days, p_note: note || null });
    if (error) throw error;
  },
  /** 250 EGP "whole term" plan → active until the end of the current term. */
  async approveTerm(id: string, note: string) {
    const { error } = await supabase!.rpc("approve_term_payment", { p_id: id, p_note: note || null });
    if (error) throw error;
  },
  async reject(id: string, note: string) {
    const { error } = await supabase!.rpc("reject_payment", { p_id: id, p_note: note });
    if (error) throw error;
  },
  async tickets(status: "open" | "answered" | "closed" | "all") {
    let q = supabase!.from("tickets").select("*").order("created_at", { ascending: false }).limit(200);
    if (status !== "all") q = q.eq("status", status);
    const { data, error } = await q;
    if (error) throw error;
    return (data as Ticket[]) ?? [];
  },
  async reply(id: string, admin_reply: string, status: "answered" | "closed") {
    const { error } = await supabase!.from("tickets").update({ admin_reply, status, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) throw error;
  },
  async suggestions() {
    const { data } = await supabase!.from("suggestions").select("*").order("votes", { ascending: false }).order("created_at", { ascending: false }).limit(200);
    return (data as { id: string; author_name: string; role: string; category: string; title: string; body: string | null; status: string; admin_reply: string | null; votes: number; hidden: boolean; created_at: string }[]) ?? [];
  },
  async updateSuggestion(id: string, patch: { status?: string; admin_reply?: string | null; hidden?: boolean }) {
    const { error } = await supabase!.from("suggestions").update(patch).eq("id", id);
    if (error) throw error;
  },
  async knowledgeActivity() {
    const { data, error } = await supabase!.from("activity")
      .select("action,detail,created_at")
      .eq("action", "learn")
      .order("created_at", { ascending: false })
      .limit(1000);
    if (error) throw error;
    return (data as { action: string; detail: Record<string, unknown>; created_at: string }[]) ?? [];
  },
  async bank(status: "pending" | "approved" | "rejected") {
    const { data, error } = await supabase!.from("exam_bank").select("*").eq("status", status).order("created_at", { ascending: false }).limit(200);
    if (error) throw error;
    return (data as { id: string; kind?: string; level: string; university_id: string | null; faculty_id: string | null; track: string | null; subject: string; professor: string | null; year: string; term: string | null; storage_path: string; mimetype?: string; bytes?: number; official: boolean; status: string; uses: number; created_at: string; uploader_id: string | null }[]) ?? [];
  },
  async bankFileUrl(path: string) {
    const { data } = await supabase!.storage.from("bank").createSignedUrl(path, 300);
    return data?.signedUrl ?? null;
  },
  async updateBank(id: string, patch: { status?: string; official?: boolean; admin_note?: string; subject?: string }) {
    const { error } = await supabase!.from("exam_bank").update(patch).eq("id", id);
    if (error) throw error;
  },
  async feedback() {
    const { data } = await supabase!.from("exam_feedback").select("*").order("created_at", { ascending: false }).limit(100);
    return (data as Feedback[]) ?? [];
  },
  async approveFeedback(id: string, approved: boolean) {
    const { error } = await supabase!.from("exam_feedback").update({ approved }).eq("id", id);
    if (error) throw error;
  },
};
