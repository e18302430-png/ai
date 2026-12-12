import { describe, expect, it } from "vitest";
import { staffCards, type StaffInput } from "./staffHealth.js";
import { AUTOMATION_DEFAULTS } from "./automation.js";

const now = new Date("2026-12-12T12:00:00Z");
const base = (over: Partial<StaffInput> = {}): StaffInput => ({
  now, flags: { ...AUTOMATION_DEFAULTS }, opsReady: true, lastSweep: new Date(now.getTime() - 4 * 60_000).toISOString(),
  kinds: { analysis_failed: 2, ticket: 1, stuck_refund: 1, follow_up: 3 }, team: { follow_up: { reached: 10, moved: 4 }, sales: { reached: 5, moved: 1 } },
  tg: { configured: true, adminChats: 1, tables: true, sent: { admin_report: 1, admin_payment: 2 }, lastWeekly: null },
  room: { ready: true, dailyToday: 3 }, refundedToday: 1, ...over,
});
const card = (cards: ReturnType<typeof staffCards>, key: string) => cards.find((c) => c.key === key)!;

describe("🤖 الموظفين — ✅/⚠️ per employee", () => {
  it("all healthy: every card ✅ and says what it did", () => {
    const cards = staffCards(base());
    expect(cards.every((c) => c.status === "ok")).toBe(true);
    expect(card(cards, "ops_bot").did).toContain("ساعد 3 طلاب");
    expect(card(cards, "follow_up").did).toContain("كلّم 3");
    // Every automation switch still has its card (nothing hidden or lost).
    for (const f of Object.keys(AUTOMATION_DEFAULTS)) expect(cards.some((c) => c.flag === f)).toBe(true);
  });
  it("missing 0032: ⚠️ with the file to run, not a fake «ran 5 minutes ago»", () => {
    const c = card(staffCards(base({ opsReady: false, lastSweep: null })), "ops_bot");
    expect(c.status).toBe("warn");
    expect(c.fix).toContain("0032");
  });
  it("quiet night (nobody online): the silent heartbeat is ✅ «هيصحى مع أول طالب», not a false ⚠️", () => {
    for (const activeRecently of [false, null]) {
      const c = card(staffCards(base({ activeRecently, lastSweep: new Date(now.getTime() - 300 * 60_000).toISOString() })), "ops_bot");
      expect(c.status).toBe("ok");
      expect(c.did).toContain("هيصحى");
    }
  });
  it("heartbeat silent for an hour while students are online: ⚠️ with the one action", () => {
    const c = card(staffCards(base({ activeRecently: true, lastSweep: new Date(now.getTime() - 70 * 60_000).toISOString() })), "follow_up");
    expect(c.status).toBe("warn");
    expect(c.fix).toContain("موظف الدعم الفوري");
    expect(card(staffCards(base({ activeRecently: true, lastSweep: new Date(now.getTime() - 70 * 60_000).toISOString() })), "ops_bot").fix).toContain("افحص دلوقتي");
  });
  it("switched off: ⏸️ and the employees that run inside it say so", () => {
    const cards = staffCards(base({ flags: { ...AUTOMATION_DEFAULTS, ops_bot: false } }));
    expect(card(cards, "ops_bot").status).toBe("off");
    expect(card(cards, "sales").status).toBe("off");
  });
  it("no Telegram for the admin: payment alerts ⚠️ «اربط تيليجرام»", () => {
    const c = card(staffCards(base({ tg: { configured: true, adminChats: 0, tables: true, sent: {}, lastWeekly: null } })), "admin_payment_alerts");
    expect(c.status).toBe("warn");
    expect(c.fix).toContain("اربط تيليجرام");
  });
  it("unknown counts read «مقدرناش نعدّ», never NaN or undefined", () => {
    const cards = staffCards(base({ refundedToday: null, room: { ready: true, dailyToday: null }, kinds: {}, team: null }));
    for (const c of cards) expect(c.did).not.toMatch(/NaN|undefined|null/);
  });
});
