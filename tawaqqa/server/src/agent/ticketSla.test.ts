import { describe, expect, it } from "vitest";
import { canAppeal, deadlineOf, expireReason, slaState, waitingOnTeam, type SlaTicket } from "./ticketSla.js";

const H = 3_600_000;
const now = new Date("2026-12-11T12:00:00Z");
const ago = (h: number) => new Date(now.getTime() - h * H).toISOString();
const tk = (o: Partial<SlaTicket> = {}): SlaTicket => ({ id: "t", user_id: "u", message: "مش شغال", status: "open", created_at: ago(10), context: {}, ...o });

describe("⏳ 48 hours per support request", () => {
  it("ok → warn in the last 12 h → overdue at 48 h; a reopen restarts the clock", () => {
    expect(slaState(tk(), now)).toBe("ok");
    expect(slaState(tk({ created_at: ago(40) }), now)).toBe("warn");
    expect(slaState(tk({ created_at: ago(49) }), now)).toBe("overdue");
    expect(slaState(tk({ created_at: ago(100), context: { clock_from: ago(5) } }), now)).toBe("ok");
    expect(deadlineOf(tk({ created_at: ago(0) }))).toBe(now.getTime() + 48 * H);
    expect(slaState(tk({ status: "closed", created_at: ago(99) }), now)).toBe("closed");
  });
  it("names why it ended: unsolved, not confirmed, or our own message nobody answered", () => {
    expect(expireReason(tk())).toBe("no_solution");
    expect(expireReason(tk({ context: { resolve_asked_at: ago(1) } }))).toBe("not_confirmed");
    expect(expireReason(tk({ context: { from_team: true, thread: [{ by: "admin", text: "ليه اشتركت؟", at: ago(49) }] } }))).toBe("no_reply");
    expect(expireReason(tk({ context: { from_team: true, thread: [{ by: "admin", text: "?", at: ago(49) }, { by: "student", text: "عشان…", at: ago(48) }] } }))).toBe("quiet");
    expect(canAppeal(tk({ status: "closed", context: { expired: { at: ago(1), reason: "quiet" } } }))).toBe(false);
  });
  it("one formal appeal per expired request; never an appeal of an appeal or of a quiet team message", () => {
    const expired = tk({ status: "closed", context: { expired: { at: ago(1), reason: "no_solution" } } });
    expect(canAppeal(expired)).toBe(true);
    expect(canAppeal({ ...expired, context: { ...expired.context, appealed: "x" } })).toBe(false);
    expect(canAppeal({ ...expired, context: { ...expired.context, appeal_of: "y" } })).toBe(false);
    expect(canAppeal(tk({ status: "closed", context: { expired: { at: ago(1), reason: "no_reply" } } }))).toBe(false);
    expect(canAppeal(tk({ status: "closed", context: {} }))).toBe(false); // solved by the student
  });
  it("warns the team only when the next move is theirs", () => {
    expect(waitingOnTeam(tk())).toBe(true);
    expect(waitingOnTeam(tk({ context: { thread: [{ by: "admin", text: "جرّب", at: ago(1) }] } }))).toBe(false);
    expect(waitingOnTeam(tk({ context: { from_team: true, thread: [{ by: "admin", text: "?", at: ago(1) }] } }))).toBe(false);
  });
});
