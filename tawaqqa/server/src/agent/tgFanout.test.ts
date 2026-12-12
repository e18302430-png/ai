import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb } from "../test/fakeDb.js";

// 5 linked students; the first 3 were already claimed today (an earlier run). A run with limit 2 must
// reach students 4 and 5 — the old `.limit(n)` returned the same first n every run, forever.
const claimed = new Set<string>();
const links = Array.from({ length: 5 }, (_, i) => ({ user_id: `u${i + 1}`, chat_id: `c${i + 1}`, active_analysis: null }));
const fake = fakeDb((q) => {
  if (q.table === "telegram_links") {
    const [a, b] = q.range ?? [0, 999];
    return { data: links.slice(a, b + 1) };
  }
  if (q.table === "telegram_events" && q.op === "insert") {
    const id = (q.value as { id: string }).id;
    if (claimed.has(id)) return { error: { message: "duplicate key" } };
    claimed.add(id);
    return {};
  }
  return { data: null };
});
vi.mock("../cloud.js", async (orig) => {
  const o = await orig<typeof import("../cloud.js")>();
  return { ...o, cloudMode: true, admin: fake.db, isPaid: async () => false, profileOf: async () => null, allRows: o.allRows };
});
vi.mock("./telegram.js", () => ({ tgConfigured: () => true, sendTelegram: vi.fn(async () => "ok") }));
const { sendMornings } = await import("./tgMorning.js");
const { sendWeeklyDigests } = await import("./weekly.js");

beforeEach(() => {
  claimed.clear();
  fake.queries.length = 0;
});
const claims = () => fake.queries.filter((q) => q.table === "telegram_events" && q.op === "insert").map((q) => (q.value as { user_id: string }).user_id);

describe("Telegram fan-out reaches every student, not only the first N", () => {
  it("«صباح الخير»: students already done today are skipped, the next ones get their turn", async () => {
    const now = new Date("2026-12-10T05:00:00Z");
    const day = now.toISOString().slice(0, 10);
    for (const u of ["u1", "u2", "u3"]) claimed.add(`morning:${u}:${day}`);
    await sendMornings(now, 2);
    expect(claims().filter((u) => !["u1", "u2", "u3"].includes(u))).toEqual(["u4", "u5"]);
  });
  it("Friday digest: same", async () => {
    const fri = new Date("2026-12-11T06:00:00Z"); // Friday 08:00 Cairo
    await sendWeeklyDigests(fri, false, 2);
    const first = claims();
    fake.queries.length = 0;
    await sendWeeklyDigests(fri, false, 2);
    expect(first).toEqual(["u1", "u2"]);
    expect(claims().slice(-2)).toEqual(["u3", "u4"]);
  });
});
