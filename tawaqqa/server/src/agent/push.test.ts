import { describe, expect, it } from "vitest";
import { pushText, validSub } from "./push.js";

describe("🔔 إشعارات على الموبايل", () => {
  it("turns a Telegram message into a short notification (first line = title)", () => {
    expect(pushText("🛠️ <b>التحليل علّق</b>\n\nرجعنالك الرصيد.\nجرّب ترفع على دفعتين.")).toEqual({ title: "🛠️ التحليل علّق", text: "رجعنالك الرصيد. جرّب ترفع على دفعتين." });
    expect(pushText("سطر واحد بس")).toEqual({ title: "سطر واحد بس", text: "سطر واحد بس" });
  });
  it("accepts only real browser subscriptions", () => {
    expect(validSub({ endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh: "x", auth: "y" } })).toBe(true);
    expect(validSub({ endpoint: "http://evil.local/x", keys: { p256dh: "x", auth: "y" } })).toBe(false);
    expect(validSub({ endpoint: "https://a.b/c" })).toBe(false);
    expect(validSub(null)).toBe(false);
  });
});
