import { describe, expect, it } from "vitest";
import { careReply } from "./care.js";

describe("care (Ch.23)", () => {
  it("self-harm words → safety reply (trusted adult + 123), never a lesson", () => {
    for (const t of ["عايز اموت", "أنا عايزة أموت", "هنتحر", "مش عايز أعيش خلاص"]) {
      const c = careReply(t);
      expect(c?.kind).toBe("safety");
      expect(c!.text).toContain("١٢٣");
    }
  });
  it("frustration → short reply + one small step", () => {
    for (const t of ["أنا غبي", "مش فاهم حاجة", "مش هلحق", "زهقت", "أنا ضايع", "مش عارف أعمل إيه"]) expect(careReply(t)?.kind).toBe("frustrated");
  });
  it("real questions are left to the tutor", () => {
    for (const t of ["مش فاهم قانون أوم", "اشرحلي الدرس الأول", "ازاي احل المسألة دي", "الموت في الأدب الجاهلي"]) expect(careReply(t)).toBeNull();
  });
  it("mid-conversation «مش فاهم» is a follow-up (explain again), but safety still answers", () => {
    expect(careReply("مش فاهم", { followUp: true })).toBeNull();
    expect(careReply("انا غبي", { followUp: true })).toBeNull();
    expect(careReply("عايز اموت", { followUp: true })?.kind).toBe("safety");
  });
});
