import { describe, expect, it } from "vitest";
import { rescueKey, rescueTargets, rescueText } from "./agent/checkoutRescue.js";
import { PRICES } from "./paymob.js";

const now = new Date("2026-12-10T15:00:00Z");
const ago = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString();

describe("🛟 checkout rescue", () => {
  it("picks only students who left the subscribe page an hour+ ago without paying or sending anything", () => {
    const t = rescueTargets({
      visits: [
        { user_id: "left", created_at: ago(3) },
        { user_id: "justnow", created_at: ago(0.2) },
        { user_id: "old", created_at: ago(60) },
        { user_id: "paid", created_at: ago(3) },
        { user_id: "sent", created_at: ago(3) },
        { user_id: "requested", created_at: ago(3) },
        { user_id: "nudged", created_at: ago(3) },
        { user_id: null, created_at: ago(3) },
      ],
      paidUntil: new Map([["paid", ago(-100)], ["left", ago(500)]]),
      paymentsSince: new Map([["requested", ago(2.9)]]),
      sent: new Set([rescueKey("nudged"), rescueKey("sent")]),
      now,
    });
    expect(t).toEqual(["left"]);
  });

  it("the message has the number, the one-tap code, the discount and the link — no promises about grades", () => {
    const m = rescueText({ vodafone_cash: "010 1234 5678", instapay: "tawaqqa@instapay" }, "https://x.test/");
    expect(m).toContain("*9*7*01012345678*" + PRICES.all + "#");
    expect(m).toContain("tawaqqa@instapay");
    expect(m).toContain(`${PRICES.all} ج`);
    expect(m).toContain("https://x.test/?go=checkout");
    expect(m).not.toMatch(/مضمون|تقفل|الدرجة النهائية/);
  });
});
