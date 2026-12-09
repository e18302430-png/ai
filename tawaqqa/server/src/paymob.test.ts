import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { readTransaction, verifyHmac } from "./paymob.js";

// Paymob's documented worked example.
const obj = {
  amount_cents: 100, created_at: "2020-03-25T18:39:44.719228", currency: "EGP", error_occured: false, has_parent_transaction: false,
  id: 2556706, integration_id: 6741, is_3d_secure: true, is_auth: false, is_capture: false, is_refunded: false, is_standalone_payment: true,
  is_voided: false, order: { id: 4778239, merchant_order_id: "6f1f4f8e-1111-4a2b-9c3d-123456789abc" }, owner: 4705, pending: false,
  source_data: { pan: "2346", sub_type: "MasterCard", type: "card" }, success: true,
};
const DOC_STRING = "1002020-03-25T18:39:44.719228EGPfalsefalse25567066741truefalsefalsefalsetruefalse47782394705false2346MasterCardcardtrue";

describe("paymob hmac", () => {
  it("matches Paymob's documented concatenation and rejects tampering", () => {
    const secret = "test-secret";
    const good = crypto.createHmac("sha512", secret).update(DOC_STRING).digest("hex");
    expect(verifyHmac(obj, good, secret)).toBe(true);
    expect(verifyHmac({ ...obj, amount_cents: 1 }, good, secret)).toBe(false);
    expect(verifyHmac(obj, good, "other")).toBe(false);
    expect(verifyHmac(obj, "abc", secret)).toBe(false);
    expect(verifyHmac(obj, undefined, secret)).toBe(false);
  });
  it("reads the payment id and success", () => {
    expect(readTransaction(obj)).toEqual({ paymentId: "6f1f4f8e-1111-4a2b-9c3d-123456789abc", paid: true, cents: 100, txn: "2556706" });
    expect(readTransaction({ ...obj, pending: true }).paid).toBe(false);
    expect(readTransaction({ ...obj, success: false }).paid).toBe(false);
  });
});
