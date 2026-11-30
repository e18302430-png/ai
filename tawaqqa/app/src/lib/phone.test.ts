import { describe, expect, it } from "vitest";
import { normalizeEgyptPhone } from "./supabase";

describe("Egyptian WhatsApp numbers", () => {
  it.each([
    ["01012345678", "+201012345678"],
    ["0111 234 5678", "+201112345678"],
    ["+20 122-345-6789", "+201223456789"],
    ["00201512345678", "+201512345678"],
    ["٠١٠١٢٣٤٥٦٧٨", "+201012345678"],
    ["1012345678", "+201012345678"],
  ])("%s → %s", (input, out) => expect(normalizeEgyptPhone(input)).toBe(out));

  it.each(["0131234567", "0101234567", "01312345678", "12345", "", "+966501234567"])("rejects %s", (input) =>
    expect(normalizeEgyptPhone(input)).toBeNull(),
  );
});
