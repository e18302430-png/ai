// Unit tests with FAKE fetch / deps — they prove the adapter and flow, not a live Telegram bot.
import { afterEach, describe, expect, it, vi } from "vitest";
import { hashCode } from "./whatsapp.js";
import { handleInbound, type Deps, type Link } from "./waHandler.js";
import { MENU, parseUpdate, sendTelegram, setupWebhook, tgConfigured, tgSecret, toTgPayload, toTgPoll, verifyTgSecret } from "./telegram.js";

const TOKEN = "123456789:AAH-fake_token_for_tests_only_xyz";
afterEach(() => vi.unstubAllEnvs());

describe("Telegram adapter", () => {
  it("needs a real-looking bot token", () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "nope");
    expect(tgConfigured()).toBe(false);
    vi.stubEnv("TELEGRAM_BOT_TOKEN", ` ${TOKEN}\n`);
    expect(tgConfigured()).toBe(true);
  });

  it("derives a webhook secret from the token and checks it in constant time", () => {
    const s = tgSecret(TOKEN);
    expect(s).toMatch(/^[a-f0-9]{48}$/);
    expect(verifyTgSecret(s, TOKEN)).toBe(true);
    expect(verifyTgSecret(s.slice(1) + "0", TOKEN)).toBe(false);
    expect(verifyTgSecret(undefined, TOKEN)).toBe(false);
    expect(verifyTgSecret(s, "")).toBe(false);
  });

  it("reads private messages, deep-link starts and button presses; ignores groups and bots", () => {
    const msg = (text: string, chat = { id: 42, type: "private" }, from = {}) => ({ update_id: 7, message: { message_id: 1, date: 100, text, chat, from } });
    expect(parseUpdate(msg("اشرحلي قانون أوم"))).toMatchObject({ id: "tg:7", from: "42", type: "text", text: "اشرحلي قانون أوم" });
    expect(parseUpdate(msg("/start TQ-123456"))?.text).toBe("TQ-123456");
    expect(parseUpdate(msg("/start"))?.text).toBe("مساعدة");
    expect(parseUpdate(msg("/stop@TawaqqaBot"))?.text).toBe("إيقاف");
    expect(parseUpdate(msg("/courses"))?.text).toBe("مواد");
    expect(parseUpdate(msg("hi", { id: -5, type: "group" }))).toBeNull();
    expect(parseUpdate(msg("hi", undefined, { is_bot: true }))).toBeNull();
    const press = parseUpdate({ update_id: 8, callback_query: { id: "cb1", data: "course:c1", from: { id: 42 }, message: { chat: { id: 42, type: "private" } } } });
    expect(press).toMatchObject({ id: "tg:8", from: "42", type: "interactive", replyId: "course:c1", callbackId: "cb1" });
    expect(parseUpdate({ update_id: 9, message: { message_id: 2, date: 1, chat: { id: 42, type: "private" }, photo: [{}] } })?.type).toBe("image");
    expect(parseUpdate(null)).toBeNull();
  });

  it("maps the main-menu taps and «cmd:» buttons to coach commands", () => {
    const tap = (text: string) => parseUpdate({ update_id: 3, message: { message_id: 1, date: 1, text, chat: { id: 42, type: "private" } } })?.text;
    expect(tap("🎯 جاهزيتي")).toBe("جاهزيتي");
    expect(tap("🛣️ طريقي لهدفي")).toBe("طريقي");
    expect(tap("📝 اختبرني بسؤال")).toBe("سؤال");
    expect(MENU.flat().length).toBe(12);
    const btn = parseUpdate({ update_id: 4, callback_query: { id: "cb", data: "cmd:اعرض 3", from: { id: 42 }, message: { chat: { id: 42, type: "private" } } } });
    expect(btn).toMatchObject({ type: "text", text: "اعرض 3", callbackId: "cb" });
    const menu = toTgPayload("42", { kind: "text", body: "أهلًا", menu: true }).reply_markup as { keyboard: { text: string }[][]; is_persistent: boolean };
    expect(menu.keyboard[0][0].text).toBe("🎯 جاهزيتي");
    expect(menu.is_persistent).toBe(true);
  });

  it("builds a native quiz poll", () => {
    const p = toTgPoll("42", { kind: "quiz", body: "📝 سؤال 1", question: "س؟", options: ["أ", "ب"], correct: 1, explanation: "لأن ب", buttons: [{ id: "cmd:سؤال", title: "📝 سؤال تاني" }] });
    expect(p).toMatchObject({ type: "quiz", correct_option_id: 1, options: [{ text: "أ" }, { text: "ب" }], explanation: "لأن ب", is_anonymous: false });
  });

  it("turns buttons and lists into an inline keyboard", () => {
    expect(toTgPayload("42", { kind: "text", body: "أهلًا" })).toEqual({ chat_id: "42", text: "أهلًا", link_preview_options: { is_disabled: true } });
    const p = toTgPayload("42", { kind: "list", body: "اختار", button: "المواد", rows: [{ id: "course:a", title: "فيزياء" }, { id: "course:b", title: "كيمياء" }] });
    expect(p.reply_markup).toEqual({ inline_keyboard: [[{ text: "فيزياء", callback_data: "course:a" }], [{ text: "كيمياء", callback_data: "course:b" }]] });
  });

  it("sends through the Bot API and reports its errors", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", TOKEN);
    const ok = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ ok: true, result: { message_id: 99 } }));
    expect(await sendTelegram("42", { kind: "text", body: "x" }, ok)).toBe("tg:42:99");
    expect(ok).toHaveBeenCalledWith(`https://api.telegram.org/bot${TOKEN}/sendMessage`, expect.objectContaining({ method: "POST" }));
    const blocked = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ ok: false, error_code: 403, description: "Forbidden: bot was blocked by the user" }, { status: 403 }));
    await expect(sendTelegram("42", { kind: "text", body: "x" }, blocked)).rejects.toThrow(/^tg_403 Forbidden/);
  });

  it("points the webhook at the site with the derived secret", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", TOKEN);
    const f = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ ok: true, result: true }));
    expect(await setupWebhook("https://tawaqqa.test/", f)).toBe("https://tawaqqa.test/api/telegram/webhook");
    const body = JSON.parse(String(f.mock.calls[0][1]?.body));
    expect(body).toMatchObject({ url: "https://tawaqqa.test/api/telegram/webhook", secret_token: tgSecret(TOKEN), allowed_updates: ["message", "callback_query"] });
  });
});

describe("Telegram conversation (fake deps)", () => {
  function fake() {
    const links = new Map<string, Link>();
    const codes = new Map<string, string>([[hashCode("TQ-222222"), "student-T"]]);
    const sent: string[] = [];
    const d: Deps = {
      siteUrl: "https://t.test",
      channel: "telegram",
      claimEvent: async () => true,
      linkByPhone: async (chat) => [...links.values()].find((l) => l.phone === chat) ?? null,
      redeemCode: async (h) => { const u = codes.get(h) ?? null; codes.delete(h); return u; },
      phoneTakenByOther: async () => false,
      saveLink: async (uid, chat) => void links.set(uid, { user_id: uid, phone: chat, opted_out_at: null, active_analysis: null }),
      patchLink: async () => {},
      courses: async () => [{ id: "c1", subject: "أحياء" }],
      turn: async () => ({ ok: true, reply: "شرح من موادك", conversationId: "conv", analysisId: "c1" }),
      send: async (_to, m) => { sent.push(m.body); return "tg:1"; },
      logOut: async () => {},
    };
    return { d, sent };
  }
  const m = (id: string, text: string) => ({ id, from: "42", type: "text", text, timestamp: 0 });

  it("talks about Telegram, links from the deep link, then answers from the material", async () => {
    const { d, sent } = fake();
    expect(await handleInbound(d, m("1", "اشرحلي"))).toBe("unlinked");
    expect(sent.at(-1)).toContain("اربط توقّع بتيليجرام");
    expect(sent.at(-1)).not.toContain("واتساب");
    expect(await handleInbound(d, m("2", "TQ-222222"))).toBe("linked");
    expect(sent.at(-1)).toContain("✅ اتربطنا");
    expect(await handleInbound(d, m("3", "مساعدة"))).toBe("help");
    expect(sent.at(-1)).toContain("مدرّبك على تيليجرام");
    expect(await handleInbound(d, m("4", "اشرحلي التنفس الخلوي"))).toBe("answered");
    expect(sent.at(-1)).toBe("شرح من موادك");
  });
});

describe("Telegram exam photos", () => {
  it("reads the largest photo and documents, and formats a solved paper", async () => {
    const { formatSolved } = await import("./waHandler.js");
    const p = parseUpdate({ update_id: 9, message: { message_id: 1, date: 1, chat: { id: 5, type: "private" }, caption: "حل ده", photo: [{ file_id: "s", file_size: 10 }, { file_id: "L", file_size: 900 }] } })!;
    expect(p.type).toBe("image");
    expect(p.file).toEqual({ id: "L", mime: "image/jpeg", size: 900 });
    expect(p.text).toBe("حل ده");
    const d = parseUpdate({ update_id: 10, message: { message_id: 2, date: 1, chat: { id: 5, type: "private" }, document: { file_id: "D", mime_type: "application/pdf", file_size: 5 } } })!;
    expect(d.file?.mime).toBe("application/pdf");
    const out = formatSolved({ subject: "فيزياء", questions: [{ label: "1", question: "احسب I", answer: "I = 2A" }], tip: "" });
    expect(out).toContain("🧾 حل الامتحان");
    expect(out).toContain("✅ I = 2A");
  });
});
