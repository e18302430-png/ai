/**
 * Official WhatsApp Business Platform (Cloud API) adapter — no unofficial libraries, no automation.
 * Env (Vercel only, never in the client):
 *   WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_BUSINESS_ACCOUNT_ID,
 *   WHATSAPP_APP_SECRET (webhook signatures), WHATSAPP_VERIFY_TOKEN (webhook handshake),
 *   WHATSAPP_API_VERSION (default v23.0), WHATSAPP_PUBLIC_NUMBER (digits shown to students, e.g. 2010…)
 */
import { createHash, createHmac, randomInt, timingSafeEqual } from "node:crypto";

export const waConfigured = () => !!(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_APP_SECRET && process.env.WHATSAPP_VERIFY_TOKEN);
export const waPublicNumber = () => (process.env.WHATSAPP_PUBLIC_NUMBER || "").replace(/\D/g, "");
const version = () => process.env.WHATSAPP_API_VERSION || "v23.0";

/** X-Hub-Signature-256 = "sha256=" + HMAC-SHA256(app secret, raw body). Constant-time compare. */
export function verifySignature(raw: Buffer, header: string | undefined, secret = process.env.WHATSAPP_APP_SECRET || ""): boolean {
  if (!secret || !header?.startsWith("sha256=")) return false;
  const want = Buffer.from(createHmac("sha256", secret).update(raw).digest("hex"));
  const got = Buffer.from(header.slice(7));
  return want.length === got.length && timingSafeEqual(want, got);
}

/* ───────── inbound payload ───────── */
export interface Inbound {
  id: string; // wamid
  from: string; // E.164 digits
  type: string;
  text: string; // text body, button/list reply title, or caption
  replyId?: string; // interactive reply id
  timestamp: number;
}
export interface StatusEvent {
  id: string;
  status: string;
  recipient: string;
  error?: string;
}
export function parseWebhook(body: unknown): { messages: Inbound[]; statuses: StatusEvent[] } {
  const messages: Inbound[] = [];
  const statuses: StatusEvent[] = [];
  const entries = (body as { entry?: { changes?: { value?: Record<string, unknown> }[] }[] })?.entry ?? [];
  for (const e of entries)
    for (const ch of e.changes ?? []) {
      const v = (ch.value ?? {}) as { messages?: Record<string, any>[]; statuses?: Record<string, any>[] };
      for (const m of v.messages ?? []) {
        const inter = m.interactive?.button_reply ?? m.interactive?.list_reply;
        messages.push({
          id: String(m.id),
          from: String(m.from).replace(/\D/g, ""),
          type: String(m.type),
          text: String(m.text?.body ?? inter?.title ?? m.image?.caption ?? m.document?.caption ?? m.button?.text ?? "").slice(0, 4000),
          replyId: inter?.id,
          timestamp: Number(m.timestamp) || 0,
        });
      }
      for (const s of v.statuses ?? [])
        statuses.push({ id: String(s.id), status: String(s.status), recipient: String(s.recipient_id ?? ""), error: s.errors?.[0] ? `${s.errors[0].code}: ${s.errors[0].title ?? s.errors[0].message ?? ""}` : undefined });
    }
  return { messages, statuses };
}

/* ───────── outbound ───────── */
export type OutMsg =
  /** menu: show the main command keyboard (Telegram). */
  | { kind: "text"; body: string; menu?: boolean }
  /** A multiple-choice question: Telegram shows a native quiz; other channels get plain text. */
  | { kind: "quiz"; body: string; question: string; options: string[]; correct: number; explanation: string; buttons?: { id: string; title: string }[] }
  | { kind: "buttons"; body: string; buttons: { id: string; title: string }[] }
  | { kind: "list"; body: string; button: string; rows: { id: string; title: string; description?: string }[] };

export function toPayload(to: string, m: OutMsg): Record<string, unknown> {
  const base = { messaging_product: "whatsapp", recipient_type: "individual", to };
  if (m.kind === "text" || m.kind === "quiz") return { ...base, type: "text", text: { preview_url: false, body: m.body.slice(0, 4096) } };
  if (m.kind === "buttons")
    return { ...base, type: "interactive", interactive: { type: "button", body: { text: m.body.slice(0, 1024) }, action: { buttons: m.buttons.slice(0, 3).map((b) => ({ type: "reply", reply: { id: b.id.slice(0, 256), title: b.title.slice(0, 20) } })) } } };
  return {
    ...base,
    type: "interactive",
    interactive: { type: "list", body: { text: m.body.slice(0, 1024) }, action: { button: m.button.slice(0, 20), sections: [{ title: "توقّع", rows: m.rows.slice(0, 10).map((r) => ({ id: r.id.slice(0, 200), title: r.title.slice(0, 24), ...(r.description ? { description: r.description.slice(0, 72) } : {}) })) }] } },
  };
}

/** Sends one message; returns Meta's message id or throws with Meta's error text. Retries once on 5xx/429. */
export async function sendWhatsApp(to: string, m: OutMsg, fetchImpl: typeof fetch = fetch): Promise<string> {
  const url = `https://graph.facebook.com/${version()}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await fetchImpl(url, { method: "POST", headers: { authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`, "content-type": "application/json" }, body: JSON.stringify(toPayload(to, m)) });
    const j = (await r.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { code?: number; message?: string } };
    if (r.ok && j.messages?.[0]?.id) return j.messages[0].id;
    if (attempt === 0 && (r.status >= 500 || r.status === 429)) {
      await new Promise((ok) => setTimeout(ok, 1500));
      continue;
    }
    throw new Error(`wa_send ${r.status}: ${j.error?.code ?? ""} ${j.error?.message ?? ""}`.trim().slice(0, 300));
  }
  throw new Error("wa_send failed");
}

/* ───────── linking codes ───────── */
/** A code the student sends FROM their WhatsApp to the business number (user-initiated: no template needed). */
// 8 characters from 31 unambiguous symbols (~8.5e11 codes): not guessable in a 5-minute window with 5 tries/hour.
const CODE_ABC = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export const newLinkCode = () => `TQ-${Array.from({ length: 8 }, () => CODE_ABC[randomInt(CODE_ABC.length)]).join("")}`;
export const hashCode = (code: string) => createHash("sha256").update(code.trim().toUpperCase()).digest("hex");
export const extractCode = (text: string) => {
  const m = /\bTQ[-\s]?([A-Z0-9]{8}|\d{6})\b/i.exec(text);
  return m ? `TQ-${m[1].toUpperCase()}` : null;
};
export const isOptOut = (t: string) => /^\s*(stop|unsubscribe|إيقاف|ايقاف|وقف|الغاء|إلغاء)\s*$/i.test(t);
export const isOptIn = (t: string) => /^\s*(start|ابدأ|ابدا|تشغيل)\s*$/i.test(t);

/** Read-only check of the official Cloud API credentials (admin «💬 واتساب» tab). Never returns the token. */
export async function probeMeta(fetchImpl: typeof fetch = fetch) {
  if (!waConfigured()) return { state: "not_configured" };
  try {
    const r = await fetchImpl(`https://graph.facebook.com/${version()}/${encodeURIComponent((process.env.WHATSAPP_PHONE_NUMBER_ID || "").trim())}?fields=display_phone_number,verified_name,quality_rating`, {
      headers: { authorization: `Bearer ${(process.env.WHATSAPP_ACCESS_TOKEN || "").trim()}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) return { state: "http_error", httpStatus: r.status };
    const d = await r.json().catch(() => null) as { verified_name?: string; quality_rating?: string } | null;
    return { state: "reachable", sessionStatus: d?.quality_rating ? `QUALITY_${String(d.quality_rating).toUpperCase().replace(/[^A-Z]/g, "")}` : "WORKING" };
  } catch {
    return { state: "unreachable", reason: "network" };
  }
}
