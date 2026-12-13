import { createClient, type SupabaseClient, type Session } from "@supabase/supabase-js";

/**
 * Cloud mode (production): Supabase Auth (Google) + Postgres + Storage.
 * Local mode (no env vars): everything stays on the device — used for demos and tests.
 */
/** Accept the project URL however it was pasted (".../rest/v1/", trailing slashes, spaces) → "https://<ref>.supabase.co". */
export const cleanSupabaseUrl = (u?: string) => u?.trim().replace(/\/+(rest|auth|storage)\/v1.*$/i, "").replace(/\/+$/, "") || undefined;
const url = cleanSupabaseUrl(import.meta.env.VITE_SUPABASE_URL as string | undefined);
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabase: SupabaseClient | null = url && anon ? createClient(url, anon, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce" } }) : null;
export const cloud = !!supabase;

export interface Profile {
  id: string;
  email: string | null;
  full_name: string | null;
  avatar_url: string | null;
  whatsapp: string | null;
  whatsapp_consent: boolean;
  level: "thanaweya" | "university" | null;
  track: string | null;
  lang: "ar" | "en";
  role: "student" | "admin";
  plan: string;
  paid_until: string | null;
}

export async function getSession(): Promise<Session | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session;
}

export async function accessToken(): Promise<string | null> {
  return (await getSession())?.access_token ?? null;
}

export async function signInWithGoogle() {
  if (!supabase) return;
  await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: window.location.origin, queryParams: { prompt: "select_account" } },
  });
}

/** Email sign-in with a 6-digit code (works on any phone; no password to forget). */
export async function sendEmailCode(email: string) {
  if (!supabase) return { error: new Error("no backend") };
  return supabase.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: true, emailRedirectTo: window.location.origin } });
}
/** Signs in with email + password (accounts made by «حساب بكلمة سر», no email involved). */
export async function passwordSignIn(email: string, password: string) {
  if (!supabase) return { error: new Error("no backend") };
  return supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
}
export async function verifyEmailCode(email: string, token: string) {
  if (!supabase) return { error: new Error("no backend") };
  return supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: token.trim(), type: "email" });
}
/**
 * The email's «دخول» button links straight to OUR domain with a one-time token_hash
 * (see supabase/email-templates). Works on any device/browser — no PKCE verifier needed —
 * and never bounces through Supabase's Site URL.
 */
export async function consumeEmailLink() {
  if (!supabase) return;
  const u = new URL(window.location.href);
  const token_hash = u.searchParams.get("token_hash");
  const type = (u.searchParams.get("type") || "email") as "email" | "signup" | "magiclink";
  if (!token_hash) return;
  u.searchParams.delete("token_hash");
  u.searchParams.delete("type");
  window.history.replaceState(null, "", u.pathname + (u.search || "") + u.hash);
  await supabase.auth.verifyOtp({ token_hash, type }).catch(() => {});
}
export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());

/** Sign out and wipe this device's copy of the student's data (shared phones), then start fresh. */
export async function signOut() {
  await supabase?.auth.signOut();
  try {
    // Keep the device id: it identifies the phone, not the student — wiping it would make the
    // same phone look like a brand-new device after every sign-out (and trip the device limit).
    for (const k of Object.keys(localStorage)) if (/^(tawaqqa|tq-|CapacitorStorage)/i.test(k) && !/device_id$/.test(k)) localStorage.removeItem(k);
  } catch {
    /* private mode */
  }
  location.replace("/");
}

export async function loadProfile(): Promise<Profile | null> {
  if (!supabase) return null;
  const s = await getSession();
  if (!s) return null;
  // A weak connection must never look like "signed out": retry, and if it still fails, throw
  // so the caller keeps the student signed in and tries again instead of showing the landing page.
  for (let i = 0; i < 3; i++) {
    const { data, error } = await supabase.from("profiles").select("*").eq("id", s.user.id).maybeSingle();
    if (!error) return (data as Profile) ?? null;
    await new Promise((r) => setTimeout(r, 700 * (i + 1)));
  }
  throw new Error("profile_unreachable");
}

export async function updateProfile(patch: Partial<Pick<Profile, "full_name" | "whatsapp" | "whatsapp_consent" | "level" | "track" | "lang">> & { is_minor?: boolean; guardian_consent?: boolean }) {
  if (!supabase) return { error: null };
  const s = await getSession();
  if (!s) return { error: new Error("no session") };
  return supabase.from("profiles").update(patch).eq("id", s.user.id);
}

/**
 * Normalise an Egyptian mobile number to E.164 (+201XXXXXXXXX).
 * Accepts 01xxxxxxxxx, 1xxxxxxxxx, 201xxxxxxxxx, +201xxxxxxxxx, 00201…, with spaces/dashes,
 * and Arabic-Indic digits. Returns null when it isn't a valid 010/011/012/015 number.
 */
export function normalizeEgyptPhone(input: string): string | null {
  const ascii = input.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
  let digits = ascii.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("20")) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = digits.slice(1);
  return /^1[0125]\d{8}$/.test(digits) ? `+20${digits}` : null;
}

// ---- «هات 3 من دفعتك والترم ببلاش» --------------------------------------------------------
const REF_KEY = "tawaqqa.ref";

/** Remember an invite code from the link (?ref=ABC123) until the student has an account. */
export function captureRefFromUrl() {
  try {
    const code = new URLSearchParams(location.search).get("ref");
    if (code && /^[A-Za-z0-9]{4,12}$/.test(code)) localStorage.setItem(REF_KEY, code.toUpperCase());
  } catch { /* private mode */ }
}

/** After sign-in: tell the server who invited this student (once), then forget the code. */
export async function claimPendingRef() {
  if (!supabase) return;
  let code: string | null = null;
  try { code = localStorage.getItem(REF_KEY); } catch { return; }
  if (!code) return;
  const { error } = await supabase.rpc("claim_referral", { p_code: code });
  // A missing function (migration not run yet) keeps the code for later; anything else is final.
  if (!error || !/function|schema cache/i.test(error.message)) {
    try { localStorage.removeItem(REF_KEY); } catch { /* ignore */ }
  }
}

export type Referrals = { code: string; joined: number; active: number; goal: number; rewarded: boolean };

export async function myReferrals(): Promise<Referrals | null> {
  if (!supabase) return null;
  const [c, r] = await Promise.all([supabase.rpc("my_ref_code"), supabase.rpc("my_referrals")]);
  if (c.error || r.error || !c.data) return null;
  const d = r.data as { joined: number; active: number; goal: number; rewarded: boolean };
  return { code: String(c.data), ...d };
}
