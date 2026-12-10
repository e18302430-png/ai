import { describe, expect, it } from "vitest";
import type { Ticket } from "./cloudData";
import { ticketStep, ticketThread } from "./ticketThread";

const base: Ticket = { id: "t", user_id: "u", category: "bug", message: "مش شغال", context: {}, status: "open", admin_reply: null, created_at: "2026-12-10T10:00:00Z" };

describe("support ticket conversation", () => {
  it("a new ticket is sent and waiting", () => {
    expect(ticketThread(base).map((b) => b.by)).toEqual(["student"]);
    expect(ticketStep(base)).toBe(0);
  });
  it("seen by the team", () => {
    expect(ticketStep({ ...base, context: { seen_at: "2026-12-10T10:05:00Z" } })).toBe(1);
  });
  it("orders the AI answer, the team and the follow-ups", () => {
    const t: Ticket = {
      ...base,
      status: "answered",
      admin_reply: "جرب تاني",
      context: {
        bot: { reply: "رد سريع", at: "2026-12-10T10:00:30Z" },
        thread: [
          { by: "admin", text: "جرب تاني", at: "2026-12-10T11:00:00Z" },
          { by: "student", text: "لسه", at: "2026-12-10T12:00:00Z" },
        ],
      },
    };
    expect(ticketThread(t).map((b) => b.by)).toEqual(["student", "bot", "admin", "student"]);
    expect(ticketStep(t)).toBe(1); // the student wrote last → waiting on the team again
  });
  it("an old ticket with only admin_reply shows the answer", () => {
    const t: Ticket = { ...base, status: "answered", admin_reply: "تم", updated_at: "2026-12-10T11:00:00Z" };
    expect(ticketThread(t).map((b) => b.text)).toEqual(["مش شغال", "تم"]);
    expect(ticketStep(t)).toBe(2);
    expect(ticketStep({ ...t, status: "closed" })).toBe(3);
  });
});
