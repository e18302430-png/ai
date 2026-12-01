/**
 * WAHA adapter. Keeps the academic handler/provider-neutral and avoids Meta APIs.
 * Required server-only env: WAHA_BASE_URL, WAHA_API_KEY, WAHA_WEBHOOK_SECRET.
 * Optional: WAHA_SESSION (default), WAHA_PUBLIC_NUMBER.
 */
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import type { Inbound, OutMsg } from "./whatsapp.js";

export const wahaConfigured = () =>
  !!(process.env.WAHA_BASE_URL && process.env.WAHA_API_KEY && process.env.WAHA_WEBHOOK_SECRET);

const session = () => process.env.WAHA_SESSION || "default";
const baseUrl = () => (process.env.WAHA_BASE_URL || "").replace(/\/+$/, "");

export function verifyWahaSignature(raw: Buffer, signature: string | undefined, secret = process.env.WAHA_WEBHOOK_SECRET || ""): boolean {
  if (!secret || !signature) return false;
  const digest = createHmac("sha512", secret).update(raw).digest("hex");
  const supplied = signature.trim().toLowerCase().replace(/^sha512=/, "");
  const a = Buffer.from(digest, "hex");
  let b: Buffer;
  try { b = Buffer.from(supplied, "hex"); } catch { return false; }
  return a.length === b.length && timingSafeEqual(a, b);
}

type WahaPayload = {
  id?: string;
  from?: string;
  fromMe?: boolean;
  body?: string;
  timestamp?: number;
  hasMedia?: boolean;
  media?: { mimetype?: string; filename?: string } | null;
  _data?: { dynamicReplyButtons?: { buttonId?: string; buttonText?: { displayText?: string } }[] };
};

export function parseWahaWebhook(body: unknown): Inbound[] {
  if (!body || typeof body !== "object") return [];
  const event = body as { event?: string; payload?: WahaPayload };
  if (event.event !== "message" || !event.payload) return [];
  const p = event.payload;
  const jid = String(p.from || "");
  // Ignore our own messages and group broadcasts; only direct student chats are supported.
  if (p.fromMe || !jid.endsWith("@c.us")) return [];
  const from = jid.slice(0, -5).replace(/\D/g, "");
  const id = String(p.id || "");
  if (!from || !id) return [];
  const button = p._data?.dynamicReplyButtons?.find((x) => x.buttonId);
  const text = String(p.body || button?.buttonText?.displayText || "").slice(0, 4000);
  return [{
    id,
    from,
    type: p.hasMedia ? (p.media?.mimetype?.startsWith("image/") ? "image" : p.media?.mimetype?.startsWith("audio/") ? "audio" : "document") : "text",
    text,
    replyId: button?.buttonId,
    timestamp: Number(p.timestamp) || 0,
  }];
}

function toText(message: OutMsg): string {
  if (message.kind === "text") return message.body;
  if (message.kind === "buttons") return message.body + "\n" + message.buttons.map((b, i) => `${i + 1}. ${b.title}`).join("\n");
  return message.body + "\n" + message.rows.map((r, i) => `${i + 1}. ${r.title}${r.description ? " — " + r.description : ""}`).join("\n");
}

export async function sendWahaWhatsApp(to: string, message: OutMsg, fetchImpl: typeof fetch = fetch): Promise<string> {
  if (!wahaConfigured()) throw new Error("waha_not_configured");
  const chatId = to.includes("@") ? to : `${to}@c.us`;
  const response = await fetchImpl(`${baseUrl()}/api/sendText`, {
    method: "POST",
    headers: { "X-Api-Key": process.env.WAHA_API_KEY!, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ session: session(), chatId, text: toText(message), linkPreview: false }),
  });
  const result = await response.json().catch(() => ({})) as { id?: string; key?: { id?: string }; message?: { id?: string } };
  if (!response.ok) throw new Error(`waha_send_${response.status}`);
  return result.id || result.key?.id || result.message?.id || `waha:${randomUUID()}`;
}

export const wahaPublicNumber = () => (process.env.WAHA_PUBLIC_NUMBER || "").replace(/\D/g, "");
