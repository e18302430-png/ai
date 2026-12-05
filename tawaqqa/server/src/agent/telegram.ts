/**
 * Telegram Bot API adapter — official, free, and served by Vercel alone (no extra server, no laptop).
 * Env (Vercel only): TELEGRAM_BOT_TOKEN — from @BotFather. Everything else is derived:
 * the webhook secret is an HMAC of the token, and the bot's username comes from getMe.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Inbound, OutMsg } from "./whatsapp.js";

const token = () => (process.env.TELEGRAM_BOT_TOKEN || "").trim();
export const tgConfigured = () => /^\d{5,}:[A-Za-z0-9_-]{20,}$/.test(token());
const api = (method: string) => `https://api.telegram.org/bot${token()}/${method}`;

/** The secret Telegram sends back in X-Telegram-Bot-Api-Secret-Token (allowed chars: A-Z a-z 0-9 _ -). */
export function tgSecret(t = token()): string {
  return createHmac("sha256", "tawaqqa-telegram-webhook").update(t).digest("hex").slice(0, 48);
}
export function verifyTgSecret(header: string | undefined, t = token()): boolean {
  if (!t || !header) return false;
  const want = Buffer.from(tgSecret(t));
  const got = Buffer.from(header);
  return want.length === got.length && timingSafeEqual(want, got);
}

export interface TgInbound extends Inbound {
  /** Set for a button press, so it can be acknowledged. */
  callbackId?: string;
  username?: string;
}

/** Bot commands → the words the shared handler already understands. */
function normalise(text: string): string {
  const t = text.trim();
  const cmd = /^\/([a-z_]+)(?:@\w+)?(?:\s+([\s\S]*))?$/i.exec(t);
  if (!cmd) return t;
  const [, name, arg = ""] = cmd;
  const n = name.toLowerCase();
  if (n === "start") return arg.trim() || "مساعدة"; // deep link: /start TQ-123456
  if (n === "help") return "مساعدة";
  if (n === "stop") return "إيقاف";
  if (n === "courses" || n === "subjects") return "مواد";
  if (n === "ready") return "جاهزيتي";
  return arg.trim() || t;
}

/** One webhook update → the shared inbound shape. Only private chats; groups and channels are ignored. */
export function parseUpdate(body: unknown): TgInbound | null {
  const u = body as {
    update_id?: number;
    message?: { message_id: number; date: number; text?: string; caption?: string; chat?: { id: number; type: string }; from?: { username?: string; is_bot?: boolean }; photo?: unknown; document?: unknown; voice?: unknown };
    callback_query?: { id: string; data?: string; from?: { id: number; username?: string; is_bot?: boolean }; message?: { chat?: { id: number; type: string } } };
  } | null;
  if (!u || typeof u.update_id !== "number") return null;
  if (u.callback_query) {
    const q = u.callback_query;
    const chat = q.message?.chat;
    if (!chat || chat.type !== "private" || q.from?.is_bot) return null;
    return { id: `tg:${u.update_id}`, from: String(chat.id), type: "interactive", text: "", replyId: q.data ?? "", timestamp: Date.now() / 1000, callbackId: q.id, username: q.from?.username };
  }
  const m = u.message;
  if (!m?.chat || m.chat.type !== "private" || m.from?.is_bot) return null;
  const raw = m.text ?? m.caption ?? "";
  const type = m.text !== undefined ? "text" : m.photo ? "image" : m.voice ? "audio" : m.document ? "document" : "other";
  return { id: `tg:${u.update_id}`, from: String(m.chat.id), type, text: normalise(raw), timestamp: m.date, username: m.from?.username };
}

/** OutMsg → sendMessage payload: buttons and lists become an inline keyboard (one button per row). */
export function toTgPayload(chatId: string, m: OutMsg): Record<string, unknown> {
  const base = { chat_id: chatId, text: m.body.slice(0, 4096), link_preview_options: { is_disabled: true } };
  if (m.kind === "text") return base;
  const items = m.kind === "buttons" ? m.buttons : m.rows;
  return {
    ...base,
    reply_markup: { inline_keyboard: items.slice(0, 10).map((b) => [{ text: b.title.slice(0, 60), callback_data: b.id.slice(0, 64) }]) },
  };
}

async function call<T>(method: string, body: unknown, fetchImpl: typeof fetch = fetch): Promise<T> {
  const r = await fetchImpl(api(method), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body ?? {}),
    signal: AbortSignal.timeout(8000),
  }).catch(() => { throw new Error("tg_unreachable"); });
  const data = await r.json().catch(() => ({})) as { ok?: boolean; result?: T; error_code?: number; description?: string };
  if (!data.ok) throw new Error(`tg_${data.error_code ?? r.status}${data.description ? ` ${data.description}` : ""}`.slice(0, 200));
  return data.result as T;
}

export async function sendTelegram(chatId: string, m: OutMsg, fetchImpl: typeof fetch = fetch): Promise<string> {
  if (!tgConfigured()) throw new Error("tg_not_configured");
  const r = await call<{ message_id: number }>("sendMessage", toTgPayload(chatId, m), fetchImpl);
  return `tg:${chatId}:${r.message_id}`;
}

export async function answerCallback(id: string, fetchImpl: typeof fetch = fetch) {
  await call("answerCallbackQuery", { callback_query_id: id }, fetchImpl).catch(() => {});
}

export async function sendTyping(chatId: string, fetchImpl: typeof fetch = fetch) {
  await call("sendChatAction", { chat_id: chatId, action: "typing" }, fetchImpl).catch(() => {});
}

let me: { username: string; at: number } | null = null;
export async function botUsername(fetchImpl: typeof fetch = fetch): Promise<string | null> {
  if (!tgConfigured()) return null;
  if (me && Date.now() - me.at < 3_600_000) return me.username;
  try {
    const r = await call<{ username?: string }>("getMe", {}, fetchImpl);
    if (!r.username) return null;
    me = { username: r.username, at: Date.now() };
    return r.username;
  } catch {
    return null;
  }
}

/** Points the bot at this site and sets its command menu. Safe to call again. */
export async function setupWebhook(siteUrl: string, fetchImpl: typeof fetch = fetch) {
  const url = `${siteUrl.replace(/\/+$/, "")}/api/telegram/webhook`;
  await call("setWebhook", { url, secret_token: tgSecret(), allowed_updates: ["message", "callback_query"], drop_pending_updates: false, max_connections: 20 }, fetchImpl);
  await call("setMyCommands", {
    commands: [
      { command: "start", description: "ابدأ / اربط حسابك" },
      { command: "courses", description: "اختار المادة" },
      { command: "ready", description: "جاهزيتي في المادة" },
      { command: "help", description: "كل الأوامر" },
      { command: "stop", description: "وقّف الرسايل" },
    ],
  }, fetchImpl).catch(() => {});
  await call("setMyDescription", { description: "مساعد توقّع للمذاكرة: بيشرحلك دروسك ويسألك ويقولك جاهزيتك — من موادك إنت. اربط حسابك من الإعدادات في موقع توقّع." }, fetchImpl).catch(() => {});
  return url;
}

export async function webhookInfo(fetchImpl: typeof fetch = fetch) {
  return call<{ url: string; pending_update_count: number; last_error_date?: number; last_error_message?: string }>("getWebhookInfo", {}, fetchImpl);
}
