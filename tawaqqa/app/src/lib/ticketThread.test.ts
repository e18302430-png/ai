import { describe, expect, it } from "vitest";
import type { Ticket } from "./cloudData";
import { canAppeal, leftText, slaLeft, SLA_MS, firstReplyMinutes, headlineTicket, studentSawReply, ticketStep, ticketThread, unreadForStudent, waitingOnTeam } from "./ticketThread";

const base: Ticket = { id: "t", user_id: "u", category: "bug", message: "مش شغال", context: {}, status: "open", admin_reply: null, created_at: "2026-12-10T10:00:00Z" };
const answered: Ticket = {
  ...base,
  status: "answered",
  admin_reply: "جرب تاني",
  context: { seen_at: "2026-12-10T10:05:00Z", bot: { reply: "رد سريع", at: "2026-12-10T10:00:30Z" }, thread: [{ by: "admin", text: "جرب تاني", at: "2026-12-10T10:12:00Z" }] },
};

describe("support ticket workflow", () => {
  it("sent → seen → answered", () => {
    expect(ticketStep(base)).toBe(0);
    expect(ticketStep({ ...base, context: { seen_at: "2026-12-10T10:05:00Z" } })).toBe(1);
    expect(ticketStep(answered)).toBe(2);
    expect(ticketThread(answered).map((b) => b.by)).toEqual(["student", "bot", "admin"]);
    expect(firstReplyMinutes(answered)).toBe(12);
  });
  it("the team says solved → waits for the student; only the student closes it", () => {
    const asked = { ...answered, context: { ...answered.context, resolve_asked_at: "2026-12-10T10:13:00Z" } };
    expect(ticketStep(asked)).toBe(3);
    expect(ticketStep({ ...asked, status: "closed" })).toBe(4);
  });
  it("the student writes again → the team owes a reply", () => {
    const again = { ...answered, status: "open" as const, context: { ...answered.context, thread: [...(answered.context.thread as []), { by: "student", text: "لسه", at: "2026-12-10T11:00:00Z" }] } };
    expect(ticketStep(again)).toBe(1);
    expect(waitingOnTeam(again)).toBe(true);
  });
  it("unread reply and read receipt", () => {
    expect(unreadForStudent(answered)).toBe(true);
    expect(studentSawReply(answered)).toBe(false);
    const read = { ...answered, context: { ...answered.context, student_read_at: "2026-12-10T10:20:00Z" } };
    expect(unreadForStudent(read)).toBe(false);
    expect(studentSawReply(read)).toBe(true);
  });
  it("an old ticket with only admin_reply still shows the answer", () => {
    const t: Ticket = { ...base, status: "answered", admin_reply: "تم", updated_at: "2026-12-10T11:00:00Z" };
    expect(ticketThread(t).map((b) => b.text)).toEqual(["مش شغال", "تم"]);
    expect(ticketStep(t)).toBe(2);
  });
  it("the home card picks the unread reply first", () => {
    const read = { ...answered, id: "r", context: { ...answered.context, student_read_at: "2026-12-10T10:20:00Z" } };
    expect(headlineTicket([read, { ...answered, id: "u" }])?.id).toBe("u");
    expect(headlineTicket([{ ...base, status: "closed" }])).toBeNull();
  });
});

describe("the team writes first («✉️ ابعتله رسالة»)", () => {
  it("shows only the team's message, as answered, waiting for the student", () => {
    const t: Ticket = { ...base, message: "ليه اشتركت؟", status: "answered", admin_reply: "ليه اشتركت؟", context: { from_team: true, seen_at: base.created_at, thread: [{ by: "admin", text: "ليه اشتركت؟", at: base.created_at }] } };
    expect(ticketThread(t)).toEqual([{ by: "admin", text: "ليه اشتركت؟", at: base.created_at }]);
    expect(ticketStep(t)).toBe(2);
    expect(unreadForStudent(t)).toBe(true);
  });
});

describe("⏳ 48-hour clock + formal appeal", () => {
  it("counts down from opening (or reopening) and allows one appeal after it expires unsolved", () => {
    const now = new Date("2026-12-11T10:00:00Z").getTime();
    expect(slaLeft(base, now)).toBe(SLA_MS - 24 * 3_600_000);
    expect(slaLeft({ ...base, context: { clock_from: "2026-12-11T09:00:00Z" } }, now)).toBe(SLA_MS - 3_600_000);
    expect(slaLeft({ ...base, status: "closed" }, now)).toBeNull();
    expect(leftText(5 * 3_600_000 + 10, "ar")).toBe("فاضل ٥ ساعات");
    const expired: Ticket = { ...base, status: "closed", context: { expired: { at: "x", reason: "no_solution" } } };
    expect(canAppeal(expired)).toBe(true);
    expect(canAppeal({ ...expired, context: { ...expired.context, appealed: "a" } })).toBe(false);
    expect(canAppeal({ ...expired, context: { expired: { at: "x", reason: "no_reply" } } })).toBe(false);
  });
});
