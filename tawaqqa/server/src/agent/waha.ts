/**
 * WAHA adapter. Keeps the academic handler/provider-neutral and avoids Meta APIs.
 * Required server-only env: WAHA_BASE_URL, WAHA_API_KEY, WAHA_WEBHOOK_SECRET.
 * Optional: WAHA_SESSION (default), WAHA_PUBLIC_NUMBER.
 */
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import type { Inbound, OutMsg } from "./whatsapp.js";

export const wahaConfigured = () =>
  !!(env("WAHA_BASE_URL") && env("WAHA_API_KEY") && env("WAHA_WEBHOOK_SECRET"));

/** Env values pasted from a terminal often carry a trailing newline or spaces — never let that break the link. */
const env = (name: string) => (process.env[name] || "").trim();
const apiKey = () => env("WAHA_API_KEY");
const session = () => env("WAHA_SESSION") || "default";
const baseUrl = () => env("WAHA_BASE_URL").replace(/\/+$/, "");

export function verifyWahaSignature(raw: Buffer, signature: string | undefined, secret = env("WAHA_WEBHOOK_SECRET")): boolean {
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

export type WahaIgnoredReason = "unsupported_event" | "self_message" | "unresolved_lid" | "unsupported_chat" | "invalid_message";

export function classifyWahaWebhook(body: unknown): { messages: Inbound[]; ignored?: WahaIgnoredReason } {
  if (!body || typeof body !== "object") return { messages: [], ignored: "unsupported_event" };
  const event = body as { event?: string; payload?: WahaPayload };
  if (event.event !== "message" || !event.payload) return { messages: [], ignored: "unsupported_event" };
  const p = event.payload;
  const jid = typeof p.from === "string" ? p.from : "";
  if (p.fromMe) return { messages: [], ignored: "self_message" };
  if (jid.endsWith("@lid")) return { messages: [], ignored: "unresolved_lid" };
  if (!jid.endsWith("@c.us")) return { messages: [], ignored: "unsupported_chat" };
  const from = jid.slice(0, -5);
  const id = typeof p.id === "string" ? p.id : "";
  if (!/^\d+$/.test(from) || !id) return { messages: [], ignored: "invalid_message" };
  const button = p._data?.dynamicReplyButtons?.find((x) => x.buttonId);
  const text = String(p.body || button?.buttonText?.displayText || "").slice(0, 4000);
  return { messages: [{
    id,
    from,
    type: p.hasMedia ? (p.media?.mimetype?.startsWith("image/") ? "image" : p.media?.mimetype?.startsWith("audio/") ? "audio" : "document") : "text",
    text,
    replyId: button?.buttonId,
    timestamp: Number(p.timestamp) || 0,
  }] };
}

export function parseWahaWebhook(body: unknown): Inbound[] {
  return classifyWahaWebhook(body).messages;
}

/** The configured WAHA session is the source of the mapping; an LID itself is never a phone. */
export async function resolveWahaWebhook(body: unknown, fetchImpl: typeof fetch = fetch) {
  const parsed = classifyWahaWebhook(body);
  if (parsed.ignored !== "unresolved_lid" || !wahaConfigured()) return parsed;
  const event = body as { session?: unknown; payload: WahaPayload };
  const lid = event.payload.from!;
  if (!/^\d+@lid$/.test(lid) || (event.session !== undefined && event.session !== session())) return parsed;
  try {
    const response = await fetchImpl(`${baseUrl()}/api/${encodeURIComponent(session())}/lids/${encodeURIComponent(lid)}`, {
      headers: { "X-Api-Key": apiKey(), accept: "application/json" },
      signal: AbortSignal.timeout(4000),
      redirect: "error",
    });
    if (!response.ok) return parsed;
    const mapped = await response.json() as { lid?: unknown; pn?: unknown } | null;
    if (mapped?.lid !== lid || typeof mapped.pn !== "string" || !/^\d+@c\.us$/.test(mapped.pn)) return parsed;
    return classifyWahaWebhook({ ...event, event: "message", payload: { ...event.payload, from: mapped.pn } });
  } catch {
    return parsed;
  }
}

/** Why a request to WAHA never got an answer — shown on the admin «💬 واتساب» tab. */
export function unreachableReason(err: unknown): string {
  const e = err as { name?: string; cause?: { code?: string; message?: string }; message?: string };
  const code = e?.cause?.code ?? "";
  if (e?.name === "TimeoutError" || e?.name === "AbortError" || code === "UND_ERR_CONNECT_TIMEOUT" || code === "ETIMEDOUT") return "timeout";
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") return "dns";
  if (code === "ECONNREFUSED") return "refused";
  if (code === "ECONNRESET" || code === "UND_ERR_SOCKET") return "reset";
  if (/CERT|SSL|TLS|SELF_SIGNED/i.test(code + " " + (e?.cause?.message ?? ""))) return "tls";
  if (e instanceof TypeError && /invalid url|failed to parse url/i.test(e.message ?? "")) return "bad_url";
  return code || "network";
}

/** Read-only probe from the same server and credentials used to send replies. */
export async function probeWahaSession(webhookUrl: string, fetchImpl: typeof fetch = fetch) {
  if (!wahaConfigured()) return { state: "not_configured" };
  const base = baseUrl();
  if (!/^https?:\/\//i.test(base)) return { state: "unreachable", reason: "bad_url" };
  if (/^https?:\/\/(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.)/i.test(base)) return { state: "unreachable", reason: "private_url" };
  try {
    const response = await fetchImpl(`${base}/api/sessions/${encodeURIComponent(session())}`, {
      headers: { "X-Api-Key": apiKey(), accept: "application/json" },
      // A sleeping free server (Render, Railway trial) can take a while to wake up.
      signal: AbortSignal.timeout(9000),
      redirect: "manual", // never send the API key on to another address
    });
    if (response.status >= 300 && response.status < 400) {
      let to = "";
      try { to = new URL(response.headers.get("location") ?? "", base).origin; } catch { /* unknown */ }
      return { state: "redirect", httpStatus: response.status, redirectTo: to };
    }
    if (!response.ok) return { state: "http_error", httpStatus: response.status };
    const data = await response.json().catch(() => null) as { status?: unknown; config?: { webhooks?: unknown } } | null;
    const status = data?.status;
    if (typeof status !== "string" || !/^[A-Z_]{2,32}$/.test(status)) return { state: "invalid_response" };
    const hooks = data?.config?.webhooks;
    const messageWebhook = Array.isArray(hooks) ? hooks.some((hook) =>
      hook?.url === webhookUrl && Array.isArray(hook.events) && (hook.events.includes("message") || hook.events.includes("*"))
    ) : null;
    return { state: "reachable", sessionStatus: status, messageWebhook };
  } catch (err) {
    return { state: "unreachable", reason: unreachableReason(err) };
  }
}

function toText(message: OutMsg): string {
  if (message.kind === "text" || message.kind === "quiz") return message.body;
  if (message.kind === "buttons") return message.body + "\n" + message.buttons.map((b, i) => `${i + 1}. ${b.title}`).join("\n");
  return message.body + "\n" + message.rows.map((r, i) => `${i + 1}. ${r.title}${r.description ? " — " + r.description : ""}`).join("\n");
}

export async function sendWahaWhatsApp(to: string, message: OutMsg, fetchImpl: typeof fetch = fetch): Promise<string> {
  if (!wahaConfigured()) throw new Error("waha_not_configured");
  const chatId = to.includes("@") ? to : `${to}@c.us`;
  const response = await fetchImpl(`${baseUrl()}/api/sendText`, {
    method: "POST",
    signal: AbortSignal.timeout(8000),
    redirect: "error",
    headers: { "X-Api-Key": apiKey(), "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ session: session(), chatId, text: toText(message), linkPreview: false }),
  }).catch(() => { throw new Error("waha_send_unreachable"); });
  const result = await response.json().catch(() => ({})) as { id?: string; key?: { id?: string }; message?: { id?: string } };
  if (!response.ok) throw new Error(`waha_send_${response.status}`);
  return result.id || result.key?.id || result.message?.id || `waha:${randomUUID()}`;
}

export const wahaPublicNumber = () => (process.env.WAHA_PUBLIC_NUMBER || "").replace(/\D/g, "");
