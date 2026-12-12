// Instant payment through Paymob (card + mobile wallets: Vodafone Cash, Orange, Etisalat, WE…).
// Flow: the student picks a plan → we create a pending payment + a Paymob «intention» → the student
// pays on Paymob's hosted page → Paymob POSTs the result to our webhook → we verify the HMAC and
// activate the plan. The redirect back to the app is for the student's eyes only; it never activates.
// Keys live only in Vercel env vars: PAYMOB_SECRET_KEY, PAYMOB_PUBLIC_KEY, PAYMOB_HMAC_SECRET,
// PAYMOB_INTEGRATION_IDS (comma separated, e.g. card id,wallet id).
import crypto from "node:crypto";

const BASE = (process.env.PAYMOB_BASE_URL || "https://accept.paymob.com").replace(/\/+$/, "");

export type PlanCode = "exam_pass" | "monthly" | "all";

export function paymobConfigured(): boolean {
  return !!(process.env.PAYMOB_SECRET_KEY && process.env.PAYMOB_PUBLIC_KEY && process.env.PAYMOB_HMAC_SECRET && integrationIds().length);
}

function integrationIds(): number[] {
  return (process.env.PAYMOB_INTEGRATION_IDS || "").split(/[,\s]+/).map(Number).filter((n) => Number.isInteger(n) && n > 0);
}

/**
 * Server-side prices (the client never decides what it pays). Fixed here and in app/src/lib/config.ts —
 * no Vercel variables, so an old leftover variable can never show or charge a stale price.
 */
export const LIST_PRICES: Record<PlanCode, number> = { exam_pass: 39, monthly: 49, all: 250 };
/** Launch discount on every plan (0.5 = 50% off). Set to 0 to end it — keep it equal to app/src/lib/config.ts. */
export const LAUNCH_DISCOUNT = 0.5;
export const discounted = (egp: number) => Math.max(1, Math.round(egp * (1 - LAUNCH_DISCOUNT)));
/** «الترم كله بـ٢٠ جنيه» (12 Dec 2026). The short passes keep their old prices for anyone mid-purchase. Same in app/src/lib/config.ts. */
export const TERM_EGP = 20;
export const PRICES: Record<PlanCode, number> = {
  exam_pass: discounted(LIST_PRICES.exam_pass), monthly: discounted(LIST_PRICES.monthly), all: TERM_EGP,
};
export function planPrice(code: PlanCode): number {
  return PRICES[code] ?? PRICES.all;
}

export function planLabel(code: PlanCode): string {
  return code === "exam_pass" ? "باقة ليلة الامتحان (3 أيام)" : code === "monthly" ? "باقة امتحان المادة (7 أيام)" : "اشتراك الترم كله";
}

export async function createIntention(o: {
  paymentId: string; code: PlanCode; egp: number; name: string; email: string; phone: string | null;
  notificationUrl: string; redirectionUrl: string;
}): Promise<{ url: string }> {
  const [first, ...rest] = (o.name || "Student").trim().split(/\s+/);
  const cents = o.egp * 100;
  const r = await fetch(`${BASE}/v1/intention/`, {
    method: "POST",
    headers: { Authorization: `Token ${process.env.PAYMOB_SECRET_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      amount: cents,
      currency: "EGP",
      payment_methods: integrationIds(),
      items: [{ name: planLabel(o.code), amount: cents, quantity: 1 }],
      billing_data: {
        first_name: first || "Student", last_name: rest.join(" ") || "Tawaqqa",
        email: o.email || "student@tawaqqa.app", phone_number: o.phone || "+201000000000",
        street: "NA", building: "NA", floor: "NA", apartment: "NA", city: "NA", state: "NA", country: "EGY",
      },
      special_reference: o.paymentId,
      extras: { payment_id: o.paymentId, plan: o.code },
      expiration: 3600,
      notification_url: o.notificationUrl,
      redirection_url: o.redirectionUrl,
    }),
    signal: AbortSignal.timeout(20_000),
  });
  const data = (await r.json().catch(() => ({}))) as { client_secret?: string; detail?: string };
  if (!r.ok || !data.client_secret) throw new Error(`paymob_intention_${r.status}`);
  const url = `${BASE}/unifiedcheckout/?publicKey=${encodeURIComponent(process.env.PAYMOB_PUBLIC_KEY!)}&clientSecret=${encodeURIComponent(data.client_secret)}`;
  return { url };
}

/** The documented field order for the Transaction Processed callback HMAC. */
const HMAC_FIELDS = [
  "amount_cents", "created_at", "currency", "error_occured", "has_parent_transaction", "id", "integration_id",
  "is_3d_secure", "is_auth", "is_capture", "is_refunded", "is_standalone_payment", "is_voided", "order.id",
  "owner", "pending", "source_data.pan", "source_data.sub_type", "source_data.type", "success",
] as const;

function pick(obj: Record<string, unknown>, path: string): unknown {
  return path.split(".").reduce<unknown>((v, k) => (v && typeof v === "object" ? (v as Record<string, unknown>)[k] : undefined), obj);
}

/** True when `hmac` was made by Paymob with our secret over this transaction. Constant-time compare. */
export function verifyHmac(obj: Record<string, unknown>, hmac: unknown, secret = process.env.PAYMOB_HMAC_SECRET || ""): boolean {
  if (!secret || typeof hmac !== "string" || !/^[a-f0-9]{128}$/i.test(hmac)) return false;
  const given = Buffer.from(hmac.toLowerCase(), "hex");
  // Paymob doesn't document how a null field is written, so accept the two spellings in use.
  for (const nullAs of ["", "null"]) {
    const s = HMAC_FIELDS.map((f) => { const v = pick(obj, f); return v === null || v === undefined ? nullAs : String(v); }).join("");
    const mine = crypto.createHmac("sha512", secret).update(s).digest();
    if (mine.length === given.length && crypto.timingSafeEqual(mine, given)) return true;
  }
  return false;
}

/** What a verified callback means for us. */
export function readTransaction(obj: Record<string, unknown>): { paymentId: string | null; paid: boolean; cents: number; txn: string } {
  const order = (obj.order ?? {}) as Record<string, unknown>;
  const ref = order.merchant_order_id ?? (obj as { special_reference?: unknown }).special_reference;
  const paymentId = typeof ref === "string" && /^[a-f0-9-]{36}$/i.test(ref) ? ref : null;
  const paid = obj.success === true && obj.pending === false && obj.is_voided !== true && obj.is_refunded !== true && obj.error_occured !== true;
  return { paymentId, paid, cents: Number(obj.amount_cents) || 0, txn: String(obj.id ?? "") };
}
