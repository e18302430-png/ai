import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb, type Q, type Res } from "./test/fakeDb.js";

// cloud.ts builds its Supabase client at import: hand it the fake.
process.env.SUPABASE_URL = "https://x.supabase.co";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-key";
let answer: (q: Q) => Res | undefined = () => undefined;
const fake = fakeDb((q) => answer(q));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => fake.db }));
const cloud = await import("./cloud.js");

const ups = (table: string) => fake.queries.filter((q) => q.table === table && q.op.startsWith("update"));
const refunds = () => fake.rpcs.filter((r) => r.fn === "refund_usage");

beforeEach(() => {
  fake.queries.length = 0;
  fake.rpcs.length = 0;
  answer = () => undefined;
  fake.onRpc(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("refunds never fail silently", () => {
  it("a refund the database refuses is retried once, then reported (false + activity row)", async () => {
    fake.onRpc((fn) => (fn === "refund_usage" ? { error: { message: "connection reset" } } : undefined));
    expect(await cloud.refund("u1", "analysis")).toBe(false);
    expect(refunds()).toHaveLength(2);
    expect(fake.queries.some((q) => q.table === "activity" && (q.value as { action: string }).action === "refund_failed")).toBe(true);
  });
  it("a refund that works is one call and true", async () => {
    expect(await cloud.refund("u1", "scan")).toBe(true);
    expect(refunds()).toEqual([{ fn: "refund_usage", args: { p_user: "u1", p_kind: "scan" } }]);
  });
});

describe("analysis jobs: charge, cancel and sweep refund exactly what was taken", () => {
  it("a new job starts «uncharged»", async () => {
    expect(await cloud.startJob("u1", "job-1")).toBe("started");
    const ins = fake.queries.find((q) => q.table === "analysis_jobs" && q.op === "insert")!;
    expect(ins.value).toEqual({ id: "job-1", user_id: "u1", error: cloud.UNCHARGED });
  });

  it("two retries of a failed job arriving together: only one restarts (and is charged)", async () => {
    let restarted = false;
    answer = (q) => {
      if (q.table !== "analysis_jobs") return undefined;
      if (q.op === "insert") return { error: { message: "duplicate key value violates unique constraint" } };
      if (q.op === "select") return { data: { status: restarted ? "running" : "failed", user_id: "u1" } };
      if (q.op === "update-select") {
        const first = !restarted;
        restarted = true;
        return { data: first ? [{ id: "job-1" }] : [] };
      }
    };
    expect(await cloud.startJob("u1", "job-1")).toBe("started");
    answer = ((prev) => (q: Q) => (q.op === "select" && q.table === "analysis_jobs" ? { data: { status: "failed", user_id: "u1" } } : prev(q)))(answer);
    expect(await cloud.startJob("u1", "job-1")).toBe("running"); // the restart claim was lost → 409, no 2nd charge
  });

  it("cancel while still downloading (not charged): stopped, nothing refunded", async () => {
    answer = (q) => (q.op === "update-select" && fake.has(q, "eq", "error", cloud.UNCHARGED) ? { data: [{ id: "job-1" }] } : undefined);
    expect(await cloud.cancelJob("u1", "job-1")).toBe("cancelled");
    expect(refunds()).toHaveLength(0);
  });

  it("cancel after the charge: stopped and refunded once", async () => {
    answer = (q) => (q.op === "update-select" && fake.has(q, "is", "error", null) ? { data: [{ id: "job-1" }] } : undefined);
    expect(await cloud.cancelJob("u1", "job-1")).toBe("cancelled");
    expect(refunds()).toHaveLength(1);
  });

  it("cancel while the result is being saved: nothing happens (no free analysis)", async () => {
    answer = (q) => (q.op === "select" && q.table === "analysis_jobs" ? { data: { status: "running" } } : undefined);
    expect(await cloud.cancelJob("u1", "job-1")).toBe("done");
    expect(refunds()).toHaveLength(0);
  });

  it("markCharged / claimJob report a cancel that landed first", async () => {
    answer = (q) => (q.op === "select" && q.table === "analysis_jobs" ? { data: { status: "failed", error: "cancelled" } } : { data: [] });
    expect(await cloud.markCharged("job-1")).toBe(false);
    expect(await cloud.claimJob("job-1", "saving")).toBe(false);
    answer = (q) => (q.op === "update-select" ? { data: [{ id: "job-1" }] } : undefined);
    expect(await cloud.markCharged("job-1")).toBe(true);
    expect(await cloud.claimJob("job-1", "refunding")).toBe(true);
  });

  it("the sweep refunds a killed charged job, but not one killed before its charge", async () => {
    answer = (q) => {
      if (q.table === "analysis_jobs" && q.op === "select") return { data: [{ id: "a", user_id: "u1", error: null }, { id: "b", user_id: "u2", error: cloud.UNCHARGED }] };
      if (q.table === "analyses") return { data: null };
      if (q.op === "update-select") return { data: [{ id: "x" }] };
    };
    const out = await cloud.sweepStuckJobs();
    expect(out).toEqual({ refunded: 1, done: 0, users: ["u1"] });
    expect(refunds().map((r) => r.args.p_user)).toEqual(["u1"]);
    expect(ups("analysis_jobs").map((q) => (q.value as { status: string }).status)).toEqual(["refunded", "failed"]);
  });

  it("finishJob says whether it moved the job (a cancelled job keeps its state)", async () => {
    answer = (q) => (q.op === "update-select" ? { data: [] } : undefined);
    expect(await cloud.finishJob("job-1", "failed", "x")).toBe(false);
  });
});

describe("Paymob: one transaction approves one payment", () => {
  it("finds a transaction already used by ANOTHER payment", async () => {
    answer = (q) => (q.table === "payments" ? { data: [{ id: "other" }] } : undefined);
    expect(await cloud.paymobTxnUsed("123", "pay-1")).toBe(true);
    const q = fake.queries.find((x) => x.table === "payments")!;
    expect(fake.has(q, "eq", "reference", "123") && fake.has(q, "neq", "id", "pay-1")).toBe(true);
    answer = () => ({ data: [] });
    expect(await cloud.paymobTxnUsed("123", "pay-1")).toBe(false);
  });
  it("a failed check is an error (Paymob retries), never a silent approve", async () => {
    answer = () => ({ error: { message: "down" } });
    await expect(cloud.paymobTxnUsed("123", "pay-1")).rejects.toThrow(/down/);
  });
});

describe("abandoned whole-book jobs give the «book» credit back when nothing was read", () => {
  it("calls fail_unreadable_book for each before closing them", async () => {
    answer = (q) => (q.table === "book_jobs" && q.op === "select" ? { data: [{ id: "b1", user_id: "u1", path: "u1/x.pdf" }] } : undefined);
    fake.onRpc((fn) => (fn === "fail_unreadable_book" ? { data: true } : undefined));
    expect(await cloud.sweepBookJobs()).toBe(1);
    expect(fake.rpcs).toContainEqual({ fn: "fail_unreadable_book", args: { p_user: "u1", p_job: "b1" } });
    expect(ups("book_jobs")[0].value).toEqual({ status: "cancelled" });
  });
});

describe("gift analysis comes off the CURRENT period", () => {
  it("a subscriber with an old trial row: looks at this term's counter, not the trial", async () => {
    answer = (q) => {
      if (q.table === "profiles") return { data: { paid_until: new Date(Date.now() + 86_400_000).toISOString(), role: "student" } };
      if (q.table === "usage_counters") return { data: fake.has(q, "eq", "period", "trial") ? { used: 1 } : { used: 0 } };
    };
    expect(await cloud.giftAnalysis("u1")).toBe(false);
    expect(refunds()).toHaveLength(0);
  });
});

describe("reminder cron data: every page, no duplicate reminders", () => {
  it("reads past PostgREST's 1000-row cap (an «already sent» key on page 2 still counts)", async () => {
    answer = (q) => {
      const [a, b] = q.range ?? [0, 999];
      if (q.table === "reminders_sent") {
        const all = Array.from({ length: 1500 }, (_, i) => ({ key: `k${i}` }));
        return { data: all.slice(a, b + 1) };
      }
      if (q.table === "profiles") return { data: a === 0 ? [{ id: "u1", email: "a@b.c" }] : [] };
      if (q.table === "exams") return { data: a === 0 ? [{ id: "e1", user_id: "u1", subject: "Bio", exam_at: new Date(Date.now() + 86_400_000).toISOString() }] : [] };
      if (q.table === "analyses") return { data: a === 0 ? [{ user_id: "u1", subject: "Bio", topics: null, mastery: null, done: null }, { user_id: "u1", subject: "Bio", topics: [{ id: "t1", name: "Cells", probability: 0.9 }], mastery: {}, done: {} }] : [] };
      return { data: [] };
    };
    const d = await cloud.reminderData(new Date());
    expect(d.sent.has("k1400")).toBe(true);
    expect(d.focus).toEqual([{ user_id: "u1", subject: "Bio", topic: "Cells", probability: 0.9 }]);
    // Only the topic list is read, never the whole result JSON.
    const an = fake.queries.find((q) => q.table === "analyses")!;
    expect(String(an.value)).toContain("topics:result->topics");
    expect(String(an.value)).not.toMatch(/(^|,)result(,|$)/);
  });

  it("a failed read throws (the cron reports it) instead of looking like «nobody to remind»", async () => {
    answer = (q) => (q.table === "profiles" ? { error: { message: "timeout" } } : { data: [] });
    await expect(cloud.reminderData(new Date())).rejects.toThrow(/profiles/);
  });
});
