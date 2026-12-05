import { afterEach, describe, expect, it, vi } from "vitest";
import { classifyWahaWebhook, probeWahaSession, unreachableReason, resolveWahaWebhook, parseWahaWebhook, sendWahaWhatsApp, verifyWahaSignature } from "./waha.js";
import { createHmac } from "node:crypto";

describe("WAHA adapter", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("normalizes incoming direct student messages", () => {
    const messages = parseWahaWebhook({
      event: "message", session: "default",
      payload: { id: "false_201000000000@c.us_ABC", from: "201000000000@c.us", fromMe: false, body: "اشرح قانون نيوتن", timestamp: 1700000000 }
    });
    expect(messages).toEqual([{
      id: "false_201000000000@c.us_ABC", from: "201000000000", type: "text",
      text: "اشرح قانون نيوتن", replyId: undefined, timestamp: 1700000000
    }]);
  });

  it("ignores outgoing messages and group chats", () => {
    expect(parseWahaWebhook({ event: "message", payload: { id: "1", from: "201000000000@c.us", fromMe: true, body: "reply" } })).toEqual([]);
    expect(parseWahaWebhook({ event: "message", payload: { id: "2", from: "120363000@g.us", body: "group" } })).toEqual([]);
  });

  it("reports unresolved LIDs without treating them as phone numbers", () => {
    const event = { event: "message", payload: { id: "3", from: "123456789@lid", body: "help" } };
    expect(classifyWahaWebhook(event)).toEqual({ messages: [], ignored: "unresolved_lid" });
    expect(classifyWahaWebhook({ ...event, payload: { ...event.payload, from: "abc123@c.us" } })).toEqual({ messages: [], ignored: "invalid_message" });
  });

  it("uses only the authenticated session's matching LID mapping", async () => {
    vi.stubEnv("WAHA_BASE_URL", "https://waha.example.test");
    vi.stubEnv("WAHA_API_KEY", "test-key");
    vi.stubEnv("WAHA_WEBHOOK_SECRET", "test-secret");
    vi.stubEnv("WAHA_SESSION", "default");
    const event = { event: "message", session: "default", payload: { id: "1", from: "123456789@lid", body: "سؤال" } };
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ lid: "123456789@lid", pn: "201234567890@c.us" }))
      .mockResolvedValueOnce(Response.json({ lid: "999@lid", pn: "201234567890@c.us" }));
    expect((await resolveWahaWebhook(event, fetcher)).messages[0]?.from).toBe("201234567890");
    expect(fetcher).toHaveBeenCalledWith("https://waha.example.test/api/default/lids/123456789%40lid",
      expect.objectContaining({ headers: expect.objectContaining({ "X-Api-Key": "test-key" }) }));
    expect((await resolveWahaWebhook(event, fetcher)).ignored).toBe("unresolved_lid");
    expect((await resolveWahaWebhook({ ...event, session: "other" }, fetcher)).ignored).toBe("unresolved_lid");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("exposes session and webhook status without returning credentials or identity", async () => {
    vi.stubEnv("WAHA_BASE_URL", "https://waha.example.test");
    vi.stubEnv("WAHA_API_KEY", "test-key");
    vi.stubEnv("WAHA_WEBHOOK_SECRET", "test-secret");
    vi.stubEnv("WAHA_SESSION", "default");
    const webhookUrl = "https://tawaqqa.example.test/api/whatsapp/waha/webhook";
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({
      status: "WORKING", me: { id: "123456@c.us" },
      config: { webhooks: [{ url: webhookUrl, events: ["message"], hmac: { key: "sensitive" } }] },
    })).mockResolvedValueOnce(new Response(null, { status: 401 }));
    expect(await probeWahaSession(webhookUrl, fetcher)).toEqual({ state: "reachable", sessionStatus: "WORKING", messageWebhook: true });
    expect(fetcher).toHaveBeenCalledWith("https://waha.example.test/api/sessions/default", expect.objectContaining({ redirect: "manual" }));
    expect(await probeWahaSession(webhookUrl, fetcher)).toEqual({ state: "http_error", httpStatus: 401 });
  });

  it("says why WAHA can't be reached", async () => {
    vi.stubEnv("WAHA_BASE_URL", "http://waha.example.test");
    vi.stubEnv("WAHA_API_KEY", "test-key");
    vi.stubEnv("WAHA_WEBHOOK_SECRET", "test-secret");
    const hook = "https://tawaqqa.example.test/api/whatsapp/waha/webhook";
    const redirect = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 301, headers: { location: "https://waha.example.test/api/sessions/default" } }));
    expect(await probeWahaSession(hook, redirect)).toEqual({ state: "redirect", httpStatus: 301, redirectTo: "https://waha.example.test" });
    const timeout = vi.fn<typeof fetch>().mockRejectedValue(Object.assign(new Error("t"), { name: "TimeoutError" }));
    expect(await probeWahaSession(hook, timeout)).toEqual({ state: "unreachable", reason: "timeout" });
    const dns = vi.fn<typeof fetch>().mockRejectedValue(Object.assign(new TypeError("fetch failed"), { cause: { code: "ENOTFOUND" } }));
    expect(await probeWahaSession(hook, dns)).toEqual({ state: "unreachable", reason: "dns" });
    vi.stubEnv("WAHA_BASE_URL", "http://localhost:3000");
    expect(await probeWahaSession(hook, dns)).toEqual({ state: "unreachable", reason: "private_url" });
    expect(unreachableReason(Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } }))).toBe("refused");
  });

  it("verifies WAHA HMAC-SHA512 against the exact raw body", () => {
    const raw = Buffer.from('{"event":"message","payload":{"id":"x"}}');
    const secret = "waha-test-secret";
    const signature = createHmac("sha512", secret).update(raw).digest("hex");
    expect(verifyWahaSignature(raw, signature, secret)).toBe(true);
    expect(verifyWahaSignature(Buffer.from(raw.toString() + " "), signature, secret)).toBe(false);
    expect(verifyWahaSignature(raw, undefined, secret)).toBe(false);
  });

  it("sends text through WAHA sendText with API-key auth", async () => {
    vi.stubEnv("WAHA_BASE_URL", "https://waha.example.test/");
    vi.stubEnv("WAHA_API_KEY", "secret-key");
    vi.stubEnv("WAHA_WEBHOOK_SECRET", "webhook-secret");
    vi.stubEnv("WAHA_SESSION", "tawaqo");
    const fetcher = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      expect(String(_url)).toBe("https://waha.example.test/api/sendText");
      expect((init?.headers as Record<string, string>)["X-Api-Key"]).toBe("secret-key");
      expect(JSON.parse(String(init?.body))).toMatchObject({ session: "tawaqo", chatId: "201000000000@c.us", text: "أهلًا" });
      return new Response(JSON.stringify({ id: "outgoing-1" }), { status: 200 });
    });
    const id = await sendWahaWhatsApp("201000000000", { kind: "text", body: "أهلًا" }, fetcher as typeof fetch);
    expect(id).toBe("outgoing-1");
  });

  it("converts interactive course choices into numbered text for WAHA engines", async () => {
    vi.stubEnv("WAHA_BASE_URL", "https://waha.example.test");
    vi.stubEnv("WAHA_API_KEY", "secret-key");
    vi.stubEnv("WAHA_WEBHOOK_SECRET", "webhook-secret");
    const fetcher = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      expect(JSON.parse(String(init?.body)).text).toContain("1. فيزياء");
      return new Response(JSON.stringify({ id: "outgoing-2" }), { status: 200 });
    });
    await sendWahaWhatsApp("201000000000", { kind: "buttons", body: "اختار المادة", buttons: [{ id: "course:1", title: "فيزياء" }] }, fetcher as typeof fetch);
  });
});
