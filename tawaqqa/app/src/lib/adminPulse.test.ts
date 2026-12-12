import { describe, expect, it } from "vitest";
import { funnelSteps, num, pulseTiles, sameMonth, stepPct } from "./adminPulse";
import { adminErrorText } from "./adminText";
import { ApiError } from "./api";

describe("🏠 admin pulse", () => {
  it("five tiles in the owner's order, with the numbers", () => {
    const t = pulseTiles({ visitorsToday: 120, newToday: 9, paidToday: 2, revenueToday: 300, pending: 3, problemsToday: { kinds: 1, students: 6, top: "خطأ من السيرفر" }, analysesToday: 4 });
    expect(t.map((x) => x.label)).toEqual(["زوار النهارده", "سجّلوا النهارده", "دفعوا النهارده", "مستني تفعيل", "مشاكل النهارده"]);
    expect(t.map((x) => x.value)).toEqual(["120", "9", "2", "3", "6"]);
    expect(t.find((x) => x.key === "pending")!.tone).toBe("hot");
    expect(t.find((x) => x.key === "problems")!.tone).toBe("hot");
  });
  it("loading shows «…»; a failed / older server shows «—», never NaN, undefined or a fake 0", () => {
    expect(pulseTiles(null, true).every((x) => x.value === "…")).toBe(true);
    const failed = pulseTiles(null);
    expect(failed.every((x) => x.value === "—")).toBe(true);
    // older server: no visitorsToday / paidToday / problemsToday fields at all
    const old = pulseTiles({ newToday: 4, pending: 0 } as never);
    expect(old.map((x) => x.value)).toEqual(["—", "4", "—", "0", "—"]);
    for (const x of [...failed, ...old]) expect(`${x.value}${x.sub ?? ""}`).not.toMatch(/NaN|undefined|null/);
    expect(num(Number.NaN)).toBe("—");
  });
  it("zero problems reads calm", () => {
    const p = pulseTiles({ problemsToday: { kinds: 0, students: 0, top: null } } as never).find((x) => x.key === "problems")!;
    expect(p.value).toBe("0");
    expect(p.tone).toBe("calm");
  });
});

describe("📈 funnel", () => {
  const range = { visitors: 0, signedIn: 0, signups: 0, analysed: 0, visits: 0 };
  it("percent of the step before never passes 100 and never divides by zero", () => {
    expect(stepPct(5, 0)).toBeNull();
    expect(stepPct(14, 10)).toBe(100);
    const { steps, leak, empty } = funnelSteps({ range, funnel: { since: "", visitors: 100, opened: 0, signups: 10, analysed: 14, checkout: 3, requested: 1, paid: 1 } });
    expect(empty).toBe(false);
    expect(steps.map((x) => x.pct)).toEqual([null, 10, 100, 21, 33, 100]);
    expect(leak).toMatchObject({ lost: 90, pct: 90 });
  });
  it("visits not recorded (0026 missing): no fake «زاروا 0 / 100% left» — only the database steps", () => {
    const r = funnelSteps({ ready: false, range, funnel: { since: "", visitors: 0, opened: 0, signups: 34, analysed: 21, checkout: 0, requested: 3, paid: 2 } });
    expect(r.steps.map((x) => x.k)).toEqual(["✍️ سجّلوا", "📤 حللوا مادة", "📨 بعتوا دفع", "✅ اتفعّلوا"]);
    expect(r.leak).toMatchObject({ lost: 18 });
  });
  it("all zero → empty state, no leak", () => {
    const r = funnelSteps({ range, funnel: { since: "", visitors: 0, opened: 0, signups: 0, analysed: 0 } });
    expect(r.empty).toBe(true);
    expect(r.leak).toBeNull();
  });
});

describe("💰 month revenue", () => {
  it("same month of last year is not this month", () => {
    const now = new Date("2026-12-12T10:00:00Z");
    expect(sameMonth("2026-12-01T10:00:00Z", now)).toBe(true);
    expect(sameMonth("2025-12-20T10:00:00Z", now)).toBe(false);
    expect(sameMonth(null, now)).toBe(false);
  });
});

describe("🗣️ admin errors in Arabic", () => {
  it("API codes, Postgres and network text all become one Arabic sentence", () => {
    expect(adminErrorText(new ApiError("internal"))).toContain("السيرفر");
    expect(adminErrorText(new ApiError("forbidden"))).toContain("مش أدمن");
    expect(adminErrorText(new Error('relation "public.ops_claims" does not exist'))).toContain("Supabase");
    expect(adminErrorText(new TypeError("Failed to fetch"))).toContain("النت");
    expect(adminErrorText(new Error("something weird"))).toBe("حصلت مشكلة — جرّب تاني.");
    expect(adminErrorText(new Error("ماتحفظش"))).toBe("ماتحفظش");
    expect(adminErrorText(null)).toBe("حصلت مشكلة — جرّب تاني.");
    // Supabase errors carry a code AND a message.
    expect(adminErrorText({ code: "42501", message: "permission denied for table payments" })).toContain("مش مسموح");
    expect(adminErrorText({ code: "P0001", message: "الدفع ده اتراجع قبل كده" })).toBe("الدفع ده اتراجع قبل كده");
    expect(adminErrorText({ code: "PGRST205", message: "Could not find the table 'public.ops_claims' in the schema cache" })).toContain("Supabase");
    for (const e of ["internal", "network", "stats_failed", "migration_0025"]) expect(adminErrorText(e)).toMatch(/[؀-ۿ]/);
  });
});
