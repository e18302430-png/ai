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
