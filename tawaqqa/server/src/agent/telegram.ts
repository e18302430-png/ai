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
  /** A photo (largest size) or a document the student sent — e.g. an exam to solve. */
  file?: { id: string; mime: string; size: number };
  /** Set for a button press, so it can be acknowledged. */
  callbackId?: string;
  username?: string;
}

/** The main menu: a keyboard always under the chat. Each label maps to a command the coach knows. */
export const MENU: [label: string, command: string][][] = [
  [["🎯 جاهزيتي", "جاهزيتي"], ["📅 خطة النهارده", "خطة"]],
  [["📝 اختبرني بسؤال", "سؤال"], ["🏆 تحدّي 5 أسئلة", "تحدي"]],
  [["🔮 الأكتر احتمالًا", "توقعات"], ["🍅 جلسة تركيز 25", "جلسة"]],
  [["🃏 بطاقة مراجعة", "بطاقة"], ["🎲 فاجئني", "فاجئني"]],
  [["🚨 الامتحان قرّب", "طوارئ"], ["🌙 ورقة ليلة الامتحان", "ورقة"]],
  [["⭐ الدكتور قال مهم", "مهم"], ["📚 موادي", "مواد"]],
];
// Labels from the older keyboard still work for students who haven't refreshed it.
const MENU_MAP = new Map([...MENU.flat(), ["🛣️ طريقي لهدفي", "طريقي"], ["❓ مساعدة", "مساعدة"], ["🔮 إيه اللي هييجي؟", "توقعات"] /* old keyboards still on phones */]);

/** Bot commands and menu taps → the words the shared handler already understands. */
function normalise(text: string): string {
  const t = text.trim();
  const tapped = MENU_MAP.get(t);
  if (tapped) return tapped;
  const cmd = /^\/([a-z_]+)(?:@\w+)?(?:\s+([\s\S]*))?$/i.exec(t);
  if (!cmd) return t;
  const [, name, arg = ""] = cmd;
  const n = name.toLowerCase();
  if (n === "start") return arg.trim() || "مساعدة"; // deep link: /start TQ-123456
  if (n === "help") return "مساعدة";
  if (n === "stop") return "إيقاف";
  if (n === "courses" || n === "subjects") return "مواد";
  if (n === "ready") return "جاهزيتي";
  if (n === "models" || n === "papers") return "نماذج";
  const map: Record<string, string> = { plan: "خطة", challenge: "تحدي", predict: "توقعات", focus: "جلسة", quiz: "سؤال", card: "بطاقة", fact: "معلومة", surprise: "فاجئني", important: "مهم", sos: "طوارئ", sheet: "ورقة", goal: "طريقي" };
  if (map[n]) return map[n];
  return arg.trim() || t;
}

/** One webhook update → the shared inbound shape. Only private chats; groups and channels are ignored. */
export function parseUpdate(body: unknown): TgInbound | null {
  const u = body as {
    update_id?: number;
    message?: { message_id: number; date: number; text?: string; caption?: string; chat?: { id: number; type: string }; from?: { username?: string; is_bot?: boolean }; photo?: { file_id: string; file_size?: number; width?: number }[]; document?: { file_id: string; mime_type?: string; file_size?: number }; voice?: unknown };
    callback_query?: { id: string; data?: string; from?: { id: number; username?: string; is_bot?: boolean }; message?: { chat?: { id: number; type: string } } };
  } | null;
  if (!u || typeof u.update_id !== "number") return null;
  if (u.callback_query) {
    const q = u.callback_query;
    const chat = q.message?.chat;
    if (!chat || chat.type !== "private" || q.from?.is_bot) return null;
    // «cmd:…» buttons are next-step shortcuts: treat them as if the student typed the command.
    if (q.data?.startsWith("cmd:")) return { id: `tg:${u.update_id}`, from: String(chat.id), type: "text", text: q.data.slice(4), timestamp: Date.now() / 1000, callbackId: q.id, username: q.from?.username };
    return { id: `tg:${u.update_id}`, from: String(chat.id), type: "interactive", text: "", replyId: q.data ?? "", timestamp: Date.now() / 1000, callbackId: q.id, username: q.from?.username };
  }
  const m = u.message;
  if (!m?.chat || m.chat.type !== "private" || m.from?.is_bot) return null;
  const raw = m.text ?? m.caption ?? "";
  const type = m.text !== undefined ? "text" : m.photo ? "image" : m.voice ? "audio" : m.document ? "document" : "other";
  const big = m.photo?.length ? [...m.photo].sort((a, b) => (b.file_size ?? b.width ?? 0) - (a.file_size ?? a.width ?? 0))[0] : null;
  const file = big ? { id: big.file_id, mime: "image/jpeg", size: big.file_size ?? 0 }
    : m.document ? { id: m.document.file_id, mime: m.document.mime_type ?? "application/octet-stream", size: m.document.file_size ?? 0 } : undefined;
  return { id: `tg:${u.update_id}`, from: String(m.chat.id), type, text: m.text !== undefined ? normalise(raw) : raw.trim(), timestamp: m.date, username: m.from?.username, ...(file ? { file } : {}) };
}

/** OutMsg → sendMessage payload: buttons and lists become an inline keyboard (one button per row). */
export function toTgPayload(chatId: string, m: OutMsg): Record<string, unknown> {
  const base = { chat_id: chatId, text: m.body.slice(0, 4096), link_preview_options: { is_disabled: true } };
  if (m.kind === "text") return m.menu ? { ...base, reply_markup: { keyboard: MENU.map((row) => row.map(([label]) => ({ text: label }))), resize_keyboard: true, is_persistent: true, input_field_placeholder: "اسأل في أي درس…" } } : base;
  if (m.kind === "quiz") return base;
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

/** A native Telegram quiz: the student taps an option and sees right/wrong and the explanation at once. */
export function toTgPoll(chatId: string, m: Extract<OutMsg, { kind: "quiz" }>): Record<string, unknown> {
  const clip = (t: string, n: number) => (t.length > n ? t.slice(0, n - 1) + "…" : t);
  return {
    chat_id: chatId,
    question: clip(m.question, 300),
    options: m.options.slice(0, 10).map((o) => ({ text: clip(o, 100) })),
    type: "quiz",
    correct_option_id: m.correct,
    explanation: clip(m.explanation, 200),
    is_anonymous: false,
    ...(m.buttons?.length ? { reply_markup: { inline_keyboard: m.buttons.slice(0, 6).map((b) => [{ text: b.title.slice(0, 60), callback_data: b.id.slice(0, 64) }]) } } : {}),
  };
}

export async function sendTelegram(chatId: string, m: OutMsg, fetchImpl: typeof fetch = fetch): Promise<string> {
  if (!tgConfigured()) throw new Error("tg_not_configured");
  if (m.kind === "quiz") {
    if (m.body.trim()) await call("sendMessage", { chat_id: chatId, text: m.body.slice(0, 4096) }, fetchImpl);
    try {
      const p = await call<{ message_id: number }>("sendPoll", toTgPoll(chatId, m), fetchImpl);
      return `tg:${chatId}:${p.message_id}`;
    } catch {
      // A question Telegram can't show as a quiz (too long, odd options) still reaches the student.
      const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const text = `${esc(m.question)}\n${m.options.map((o, i) => `${i + 1}. ${esc(o)}`).join("\n")}\n\n✅ الإجابة (دوس عليها): <tg-spoiler>${m.correct + 1} — ${esc(m.explanation)}</tg-spoiler>`.slice(0, 4000);
      const r = await call<{ message_id: number }>("sendMessage", { ...toTgPayload(chatId, { kind: "buttons", body: "", buttons: m.buttons ?? [] }), text, parse_mode: "HTML" }, fetchImpl);
      return `tg:${chatId}:${r.message_id}`;
    }
  }
  const r = await call<{ message_id: number }>("sendMessage", toTgPayload(chatId, m), fetchImpl);
  return `tg:${chatId}:${r.message_id}`;
}

/** A photo (by URL) with a caption and optional one-tap buttons — e.g. the payment screenshot for the admin. */
export async function sendTelegramPhoto(chatId: string, photo: string, caption: string, buttons: { id: string; title: string }[] = [], fetchImpl: typeof fetch = fetch): Promise<string> {
  if (!tgConfigured()) throw new Error("tg_not_configured");
  const body: Record<string, unknown> = { chat_id: chatId, photo, caption: caption.slice(0, 1024) };
  if (buttons.length) body.reply_markup = { inline_keyboard: buttons.slice(0, 10).map((b) => [{ text: b.title.slice(0, 60), callback_data: b.id.slice(0, 64) }]) };
  const r = await call<{ message_id: number }>("sendPhoto", body, fetchImpl);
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
      { command: "ready", description: "🎯 جاهزيتي في المادة" },
      { command: "plan", description: "📅 خطة النهارده" },
      { command: "challenge", description: "🏆 تحدّي 5 أسئلة" },
      { command: "predict", description: "🔮 الأكتر احتمالًا حسب الامتحانات القديمة" },
      { command: "important", description: "⭐ اللي الدكتور قال عليه مهم" },
      { command: "focus", description: "🍅 جلسة تركيز 25 دقيقة" },
      { command: "quiz", description: "📝 سؤال امتحان" },
      { command: "card", description: "🃏 بطاقة مراجعة" },
      { command: "fact", description: "💡 معلومة سريعة" },
      { command: "surprise", description: "🎲 فاجئني" },
      { command: "sos", description: "🚨 خطة طوارئ" },
      { command: "sheet", description: "🌙 ورقة ليلة الامتحان" },
      { command: "help", description: "كل الأوامر" },
      { command: "stop", description: "وقّف الرسايل" },
    ],
  }, fetchImpl).catch(() => {});
  await call("setMyDescription", { description: "مدرّسك في جيبك 🎓 خطة كل يوم، تحدّي أسئلة، توقّع الامتحان، جلسات تركيز، وشرح أي درس — من موادك إنت. اربط حسابك من موقع توقّع." }, fetchImpl).catch(() => {});
  return url;
}

export async function webhookInfo(fetchImpl: typeof fetch = fetch) {
  return call<{ url: string; pending_update_count: number; last_error_date?: number; last_error_message?: string }>("getWebhookInfo", {}, fetchImpl);
}

/** Downloads a file the student sent (bots may fetch up to 20 MB). */
export async function downloadTgFile(fileId: string, fetchImpl: typeof fetch = fetch): Promise<Buffer> {
  const f = await call<{ file_path?: string; file_size?: number }>("getFile", { file_id: fileId }, fetchImpl);
  if (!f.file_path) throw new Error("tg_no_file");
  const r = await fetchImpl(`https://api.telegram.org/file/bot${token()}/${f.file_path}`, { signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`tg_download_${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}
