import { beforeEach, describe, expect, it, vi } from "vitest";

// A tiny stand-in for the Supabase client: records every update/insert, serves one pending row.
const calls: { table: string; op: string; value?: unknown }[] = [];
let pending: Record<string, unknown>[] = [];
function builder(table: string, op: string, value?: unknown) {
  calls.push({ table, op, value });
  const result = () =>
    op === "select" && table === "analysis_queue" ? { data: pending, count: pending.length, error: null }
    : op === "update-select" ? { data: [{ id: "q1" }], error: null }
    : { data: null, count: 0, error: null };
  const b: Record<string, unknown> = {};
  for (const m of ["eq", "in", "lte", "lt", "gte", "order", "limit", "is"]) b[m] = () => b;
  b.select = () => (op === "update" ? builder(table, "update-select", value) : b);
  b.then = (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve(result()).then(ok, bad);
  return b;
}
const admin = {
  from: (table: string) => ({
    select: () => builder(table, "select"),
    update: (v: unknown) => builder(table, "update", v),
    insert: (v: unknown) => builder(table, "insert", v),
  }),
};
const removeUploads = vi.fn(async () => {});
vi.mock("./cloud.js", () => ({ cloudMode: true, admin, removeUploads: (...a: unknown[]) => removeUploads(...(a as [])) }));
const everywhere = vi.fn(async () => ({ tg: true, email: true }));
vi.mock("./agent/notify.js", () => ({ tellStudentEverywhere: (...a: unknown[]) => everywhere(...(a as [])) }));
vi.mock("./agent/automation.js", () => ({ tellStudent: vi.fn(async () => false) }));

const { processNext, nextDelayMs, MAX_ATTEMPTS, MAX_KILLS, QUEUEABLE } = await import("./agent/analysisQueue.js");
const row = (attempts = 0) => ({ id: "q1", user_id: "u1", job_id: "job-1", refs: [{ path: "u1/a.pdf", mimetype: "application/pdf", name: "a.pdf" }], meta: { subject: "فسيولوجي" }, attempts });
const updates = () => calls.filter((c) => c.table === "analysis_queue" && c.op === "update").map((c) => c.value as Record<string, unknown>);

describe("⏳ analysis queue", () => {
  beforeEach(() => { calls.length = 0; removeUploads.mockClear(); everywhere.mockClear(); });

  it("only queues busy-AI failures, with a growing wait", () => {
    expect(QUEUEABLE.has("rate_limited")).toBe(true);
    expect(QUEUEABLE.has("too_large")).toBe(false);
    expect(nextDelayMs(0)).toBe(10 * 60_000);
    expect(nextDelayMs(99)).toBe(300 * 60_000);
  });

  it("a successful retry: marks done, deletes the files, tells the student on email + Telegram + inbox", async () => {
    pending = [row()];
    const out = await processNext("https://x.test", async () => ({ ok: true }));
    expect(out).toEqual({ ran: true, outcome: "done" });
    expect(updates().some((u) => u.status === "done")).toBe(true);
    expect(removeUploads).toHaveBeenCalledWith("u1", row().refs);
    expect(everywhere).toHaveBeenCalledWith("u1", expect.objectContaining({ subject: "✅ تحليل «فسيولوجي» جهز" }));
    expect(calls.some((c) => c.table === "ops_actions" && c.op === "insert")).toBe(true);
  });

  it("still busy: back to pending for later, files kept, nobody bothered", async () => {
    pending = [row(1)];
    const out = await processNext("https://x.test", async () => ({ ok: false, code: "rate_limited: busy", retry: true }));
    expect(out.outcome).toMatch(/^retry/);
    expect(updates().some((u) => u.status === "pending" && typeof u.next_at === "string")).toBe(true);
    expect(removeUploads).not.toHaveBeenCalled();
    expect(everywhere).not.toHaveBeenCalled();
  });

  it("gives up after the last attempt: failed, files deleted, student told", async () => {
    pending = [row(MAX_ATTEMPTS - 1)];
    const out = await processNext("https://x.test", async () => ({ ok: false, code: "rate_limited: busy", retry: true }));
    expect(out.outcome).toMatch(/^failed/);
    expect(updates().some((u) => u.status === "failed")).toBe(true);
    expect(removeUploads).toHaveBeenCalled();
    expect(everywhere).toHaveBeenCalledWith("u1", expect.objectContaining({ subject: "😔 تحليل «فسيولوجي» ماكملش" }));
  });

  it("killed again and again (huge files): stops without running, tells the student to use the book tool", async () => {
    pending = [{ ...row(MAX_KILLS), last_error: "killed" }];
    const run = vi.fn(async () => ({ ok: true as const }));
    const out = await processNext("https://x.test", run);
    expect(run).not.toHaveBeenCalled();
    expect(out.outcome).toMatch(/^failed: too_big/);
    expect(updates().some((u) => u.status === "failed")).toBe(true);
    expect(everywhere).toHaveBeenCalledWith("u1", expect.objectContaining({ text: expect.stringContaining("الكتاب") }));
  });

  it("nothing due: does nothing", async () => {
    pending = [];
    expect(await processNext("https://x.test", async () => ({ ok: true }))).toEqual({ ran: false });
  });
});

describe("paidFirst", () => {
  it("puts subscribers' retries before free ones, keeping each group's order", async () => {
    const { paidFirst } = await import("./agent/analysisQueue.js");
    const rows = [{ user_id: "f1" }, { user_id: "p1" }, { user_id: "f2" }, { user_id: "p2" }];
    expect(paidFirst(rows, new Set(["p1", "p2"])).map((r) => r.user_id)).toEqual(["p1", "p2", "f1", "f2"]);
  });
});
