import { describe, expect, it } from "vitest";
import { adminIntent } from "./notify.js";

describe("admin talking to the bot", () => {
  it("understands admin words and buttons", () => {
    expect(adminIntent("ادمن")).toBe("menu");
    expect(adminIntent("أدمن")).toBe("menu");
    expect(adminIntent("/admin")).toBe("menu");
    expect(adminIntent("تقرير")).toBe("report");
    expect(adminIntent("مستني")).toBe("pending");
    expect(adminIntent("تذاكر")).toBe("tickets");
    expect(adminIntent("", "adm:pending")).toBe("pending");
  });
  it("leaves study messages to the normal bot", () => {
    expect(adminIntent("اشرحلي قانون أوم")).toBeNull();
    expect(adminIntent("", "pay:ok:123")).toBeNull();
    expect(adminIntent("خطة")).toBeNull();
  });
});

import { emailToTelegram } from "../reminders.js";
describe("email → Telegram copy", () => {
  it("keeps the message and drops the unsubscribe footer", () => {
    const html = `<p>أهلًا محمد 👋</p><p>امتحان <b>فيزياء</b> بكرة.</p><p><a href="https://x.app/">افتح خطة المادة</a></p></td></tr><tr><td>بتوصلك الرسالة دي لأنك مفعّل التذكيرات في توقّع. <a href="https://x.app/api/unsubscribe?u=1">إيقاف كل الإيميلات</a></td></tr>`;
    const t = emailToTelegram("⏳ امتحان فيزياء", html);
    expect(t).toContain("امتحان فيزياء بكرة");
    expect(t).toContain("https://x.app/");
    expect(t).not.toContain("unsubscribe");
  });
});
