import { describe, expect, it } from "vitest";
import { alias, hotSubjects, moderate, roomKey } from "./room.js";

describe("batch room keys", () => {
  it("same faculty + year = same room, governorate ignored", () => {
    expect(roomKey("uni|cairo|mans|med|2", "batch")).toBe("uni|mans|med|2");
    expect(roomKey("uni|giza|mans|med|2", "batch")).toBe(roomKey("uni|cairo|mans|med|2", "batch"));
    expect(roomKey("uni|cairo|mans|med|3", "batch")).not.toBe(roomKey("uni|cairo|mans|med|2", "batch"));
  });
  it("Thanaweya and Azhar tracks are separate rooms", () => {
    expect(roomKey("school|thanaweya|sci|cairo", "batch")).toBe("school|thanaweya|sci");
    expect(roomKey("school|azhar|sci", "batch")).toBe("school|azhar|sci");
  });
  it("no track → no batch room, but «الكل» always exists", () => {
    expect(roomKey(null, "batch")).toBeNull();
    expect(roomKey("uni||", "batch")).toBeNull();
    expect(roomKey(null, "all")).toBe("all");
  });
});

describe("anonymous nicknames", () => {
  it("stable inside a room, different across rooms, AI is «توقّع»", () => {
    const a = alias("uni|mans|med|2", "user-1");
    expect(alias("uni|mans|med|2", "user-1")).toEqual(a);
    expect(a.name).toMatch(/^\S+ \d{2}$/);
    const others = ["all", "school|thanaweya|sci", "uni|cu|eng|1", "uni|cu|eng|2"].map((r) => alias(r, "user-1").name);
    expect(others.some((n) => n !== a.name)).toBe(true);
    expect(alias("all", null).name).toBe("توقّع");
  });
});

describe("room moderation", () => {
  it("lets normal study questions through", () => {
    expect(moderate("حد فاهم قانون أوم في الفصل التاني؟ المسألة رقم 12 صفحة 45").ok).toBe(true);
    expect(moderate("Can someone explain integration by parts?").ok).toBe(true);
  });
  it("blocks phone numbers, links and handles — anonymity and scams", () => {
    for (const t of ["كلمني 01012345678", "واتساب ٠١٠١٢٣٤٥٦٧٨", "010 1234 5678 ده رقمي", "ادخلوا t.me/xyz", "حسابي @someone123", "ابعتلي على a@b.com"])
      expect(moderate(t)).toEqual({ ok: false, why: "contact" });
  });
  it("refuses exam leaks and selling", () => {
    expect(moderate("حد معاه الامتحان المسرب؟")).toEqual({ ok: false, why: "leak" });
    expect(moderate("ملخصات للبيع")).toEqual({ ok: false, why: "leak" });
  });
  it("refuses insults and empty text, strips invisible characters", () => {
    expect(moderate("انت خول")).toEqual({ ok: false, why: "rude" });
    expect(moderate("  ")).toEqual({ ok: false, why: "short" });
    expect(moderate("سؤال​ مهم جدا")).toEqual({ ok: true, text: "سؤال مهم جدا" });
  });
});

describe("hot subjects", () => {
  it("counts this week's questions per subject, case-insensitively", () => {
    const now = new Date("2026-12-09T12:00:00Z");
    const d = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();
    const hot = hotSubjects([{ subject: "Anatomy", created_at: d(1) }, { subject: "anatomy", created_at: d(2) }, { subject: "فيزياء", created_at: d(3) }, { subject: "فيزياء", created_at: d(10) }, { subject: "", created_at: d(1) }], now);
    expect(hot).toEqual([{ subject: "Anatomy", n: 2 }, { subject: "فيزياء", n: 1 }]);
  });
});
