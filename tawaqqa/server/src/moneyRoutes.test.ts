import { EventEmitter } from "node:events";
import crypto from "node:crypto";
import type { AddressInfo } from "node:net";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb } from "./test/fakeDb.js";

process.env.NODE_ENV = "test";
process.env.MOCK_AI = "1";
process.env.PAYMOB_HMAC_SECRET = "hmac-test-secret";
process.env.PAYMOB_SECRET_KEY = "sk";
process.env.PAYMOB_PUBLIC_KEY = "pk";
process.env.PAYMOB_INTEGRATION_IDS = "1";
process.env.CRON_SECRET = "cron-test";

const fake = fakeDb();
// Cloud mode with every database touch replaced by a spy the test controls.
const c = vi.hoisted(() => ({
  userFrom: vi.fn(), profileOf: vi.fn(), touchDevice: vi.fn(), claimOnce: vi.fn(), rateHit: vi.fn(), paymobTxnUsed: vi.fn(),
  loadAnalysis: vi.fn(), sweepStuckJobs: vi.fn(), restartJob: vi.fn(), fetchUploads: vi.fn(), consume: vi.fn(), markCharged: vi.fn(),
  claimJob: vi.fn(), saveAnalysis: vi.fn(), finishJob: vi.fn(), refund: vi.fn(), removeUploads: vi.fn(), logActivity: vi.fn(),
  reminderData: vi.fn(), markSent: vi.fn(), quotaStatus: vi.fn(async () => ({ paid: false })),
}));
vi.mock("./engine.js", async (orig) => {
  const o = await orig<typeof import("./engine.js")>();
  return { ...o, analyze: vi.fn(o.analyze), freeAnswer: vi.fn(o.freeAnswer), gradeAnswer: vi.fn(o.gradeAnswer) };
});
vi.mock("./tts.js", async (orig) => ({ ...(await orig<typeof import("./tts.js")>()), ttsConfigured: () => true, synthesizeTeacher: vi.fn(async () => { throw new Error("Azure 401: key abc123 rejected at https://eastus.tts.speech.microsoft.com"); }) }));
vi.mock("./cloud.js", async (orig) => ({ ...(await orig<typeof import("./cloud.js")>()), cloudMode: true, admin: fake.db, ...c }));
const notify = vi.hoisted(() => ({ paymentReceived: vi.fn(async () => {}) }));
vi.mock("./agent/notify.js", async (orig) => ({ ...(await orig<typeof import("./agent/notify.js")>()), ...notify }));
const auto = vi.hoisted(() => ({ alertNewPayment: vi.fn(async () => 1), tellPaymentResult: vi.fn(async () => {}) }));
vi.mock("./agent/automation.js", async (orig) => ({ ...(await orig<typeof import("./agent/automation.js")>()), ...auto }));

const { default: app, _runAndRespond, _runQueuedAnalysis } = await import("./index.js");
const engine = await import("./engine.js");
const parent = await import("./parent.js");

let base = "";
beforeAll(() => {
  const srv = app.listen(0);
  base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
});
beforeEach(() => {
  vi.clearAllMocks();
  fake.queries.length = 0;
  fake.rpcs.length = 0;
  fake.onRpc(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  c.userFrom.mockResolvedValue({ id: "u1" });
  c.profileOf.mockResolvedValue({ role: "student", track: "Engineering", status: "active" });
  c.touchDevice.mockResolvedValue("ok");
  c.rateHit.mockResolvedValue(true);
  c.refund.mockResolvedValue(true);
  c.finishJob.mockResolvedValue(true);
  c.claimJob.mockResolvedValue(true);
  c.markCharged.mockResolvedValue(true);
  c.consume.mockResolvedValue(true);
  c.removeUploads.mockResolvedValue(undefined);
  c.sweepStuckJobs.mockResolvedValue({ refunded: 0, done: 0, users: [] });
  c.markSent.mockResolvedValue(undefined);
  delete process.env.ANALYSIS_BUDGET_MS;
});
const authed = { "content-type": "application/json", authorization: "Bearer t", "x-device-id": "device-test-9999" };

/* ───────── Paymob webhook ───────── */
const FIELDS = ["amount_cents", "created_at", "currency", "error_occured", "has_parent_transaction", "id", "integration_id", "is_3d_secure", "is_auth", "is_capture", "is_refunded", "is_standalone_payment", "is_voided", "order.id", "owner", "pending", "source_data.pan", "source_data.sub_type", "source_data.type", "success"];
function signed(id: unknown, paymentId: string) {
  const obj: Record<string, unknown> = {
    amount_cents: 12500, created_at: "2026-12-01T10:00:00", currency: "EGP", error_occured: false, has_parent_transaction: false, id, integration_id: 1,
    is_3d_secure: true, is_auth: false, is_capture: false, is_refunded: false, is_standalone_payment: true, is_voided: false,
    order: { id: 77, merchant_order_id: paymentId }, owner: 9, pending: false, source_data: { pan: "1234", sub_type: "Visa", type: "card" }, success: true,
  };
  const pick = (p: string) => p.split(".").reduce<unknown>((v, k) => (v as Record<string, unknown>)?.[k], obj);
  const hmac = crypto.createHmac("sha512", "hmac-test-secret").update(FIELDS.map((f) => String(pick(f) ?? "")).join("")).digest("hex");
  return fetch(`${base}/api/pay/paymob/webhook?hmac=${hmac}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: "TRANSACTION", obj }) });
}
const PAY = "11111111-2222-3333-4444-555555555555";

describe("Paymob webhook: a replayed transaction never approves a second payment", () => {
  it("transaction already used by another payment → ignored, nothing approved", async () => {
    c.paymobTxnUsed.mockResolvedValue(true);
    const r = await signed(4242, PAY);
    expect(r.status).toBe(200);
    expect(fake.rpcs.find((x) => x.fn === "paymob_approve")).toBeUndefined();
    expect(c.paymobTxnUsed).toHaveBeenCalledWith("4242", PAY);
  });
  it("a fresh transaction is approved", async () => {
    c.paymobTxnUsed.mockResolvedValue(false);
    fake.onRpc((fn) => (fn === "paymob_approve" ? { data: "u1" } : undefined));
    expect((await signed(4243, PAY)).status).toBe(200);
    expect(fake.rpcs.find((x) => x.fn === "paymob_approve")?.args).toEqual({ p_id: PAY, p_txn: "4243", p_amount_cents: 12500 });
  });
  it("a signed transaction without an id is never used to approve", async () => {
    expect((await signed(null, PAY)).status).toBe(200);
    expect(fake.rpcs).toHaveLength(0);
  });
  it("the check failing → 500 so Paymob retries (never a silent approve)", async () => {
    c.paymobTxnUsed.mockRejectedValue(new Error("db down"));
    expect((await signed(4244, PAY)).status).toBe(500);
    expect(fake.rpcs).toHaveLength(0);
  });
});

/* ───────── payment submitted ───────── */
describe("«استلمنا طلبك» emails go out once per payment", () => {
  const send = () => fetch(`${base}/api/payments/submitted`, { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer t", "x-device-id": "device-pay-0001" }, body: JSON.stringify({ id: PAY }) });
  it("first call emails, a repeated call doesn't", async () => {
    fake.onRpc(() => undefined);
    const own = fakeAnswerOwnPayment();
    c.claimOnce.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect((await send()).status).toBe(200);
    expect((await send()).status).toBe(200);
    expect(notify.paymentReceived).toHaveBeenCalledTimes(1);
    own.restore();
  });
  it("someone else's payment → 404, nobody emailed", async () => {
    expect((await send()).status).toBe(404);
    expect(notify.paymentReceived).not.toHaveBeenCalled();
    expect(auto.alertNewPayment).not.toHaveBeenCalled();
  });
});
function fakeAnswerOwnPayment() {
  const from = fake.db.from;
  fake.db.from = (table: string) => {
    const t = from(table);
    if (table !== "payments") return t;
    return { ...t, select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: PAY }, error: null }) }) }) }) } as unknown as ReturnType<typeof from>;
  };
  return { restore: () => { fake.db.from = from; } };
}

/* ───────── crashes become JSON errors, not hung requests ───────── */
describe("errors inside body-parser callbacks reach the error handler", () => {
  it("/api/analyze: sign-in check throwing → 500 JSON (it used to be an unhandled rejection and a hung request)", async () => {
    c.userFrom.mockRejectedValue(new Error("auth down"));
    const r = await fetch(`${base}/api/analyze`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}", signal: AbortSignal.timeout(4000) });
    expect(r.status).toBe(500);
    expect(await r.json()).toEqual({ error: "internal" });
  });
  it("a too-large JSON body is 413 too_large, not 500 internal", async () => {
    const r = await fetch(`${base}/api/report`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reason: "x".repeat(300_000) }) });
    expect(r.status).toBe(413);
    expect(await r.json()).toEqual({ error: "too_large" });
  });
});

/* ───────── the analysis charge ───────── */
const meta = { level: "university", track: "Engineering", subject: "Physics 101", lang: "ar", files: [{ kind: "lecture" }], hints: "" } as never;
const files = [{ buffer: Buffer.from("Ohm's law lecture notes"), mimetype: "text/plain", originalname: "l1.txt" }];
function fakeExchange() {
  const req = Object.assign(new EventEmitter(), { ip: "10.0.0.1", socket: {} });
  const res = Object.assign(new EventEmitter(), { statusCode: 200, body: undefined as unknown, writableEnded: false, status(n: number) { this.statusCode = n; return this; }, json(b: unknown) { this.body = b; this.writableEnded = true; return this; } });
  return { req, res };
}
const hooks = () => ({ charge: vi.fn(async () => true), refund: vi.fn(async () => true), quota: vi.fn(async () => ({})), save: vi.fn(async () => {}), finish: vi.fn(async () => true), cancelled: vi.fn(async () => false), markCharged: vi.fn(async () => true), claim: vi.fn(async () => true) });
const run = (h: ReturnType<typeof hooks>) => { const { req, res } = fakeExchange(); return _runAndRespond(res as never, req as never, "u1", files, meta, h).then(() => res); };

describe("analysis charge vs «إلغاء»", () => {
  it("cancelled while the files were downloading → never charged", async () => {
    const h = hooks();
    h.cancelled.mockResolvedValue(true);
    const res = await run(h);
    expect(res.statusCode).toBe(409);
    expect(h.charge).not.toHaveBeenCalled();
    expect(h.refund).not.toHaveBeenCalled();
  });
  it("cancelled between the check and the charge → the charge is given back here", async () => {
    const h = hooks();
    h.markCharged.mockResolvedValue(false);
    const res = await run(h);
    expect(res.statusCode).toBe(409);
    expect(h.refund).toHaveBeenCalledTimes(1);
    expect(h.save).not.toHaveBeenCalled();
  });
  it("cancelled just before saving → not saved (the cancel refunded it), no second refund", async () => {
    const h = hooks();
    h.claim.mockImplementation(async (m: string) => m !== "saving");
    const res = await run(h);
    expect(res.statusCode).toBe(409);
    expect(h.save).not.toHaveBeenCalled();
    expect(h.refund).not.toHaveBeenCalled();
  });
  it("a failure after a cancel already refunded → no second refund", async () => {
    const h = hooks();
    h.save.mockRejectedValue(new Error("insert failed"));
    h.claim.mockImplementation(async (m: string) => m === "saving");
    await run(h);
    expect(h.refund).not.toHaveBeenCalled();
  });
  it("a failure whose refund fails → the job stays «running» for the sweep (not marked failed)", async () => {
    const h = hooks();
    h.save.mockRejectedValue(new Error("insert failed"));
    h.refund.mockResolvedValue(false);
    const res = await run(h);
    expect(res.statusCode).toBe(500);
    expect(h.finish).not.toHaveBeenCalled();
  });
  it("a normal failure: refunded once and marked failed", async () => {
    const h = hooks();
    h.save.mockRejectedValue(new Error("insert failed"));
    await run(h);
    expect(h.refund).toHaveBeenCalledTimes(1);
    expect(h.finish).toHaveBeenCalledWith("failed", expect.stringMatching(/^internal/));
  });
});

describe("«⏳ طابور التحليل» retry charges once and refunds once", () => {
  const row = { id: "q1", user_id: "u1", job_id: "job-q", refs: [{ path: "u1/a.txt", mimetype: "text/plain", name: "a.txt" }], meta: meta as unknown as Record<string, unknown>, attempts: 1 };
  beforeEach(() => {
    c.loadAnalysis.mockResolvedValue(null);
    c.restartJob.mockResolvedValue(true);
    c.fetchUploads.mockResolvedValue(files);
    c.saveAnalysis.mockResolvedValue(undefined);
  });
  it("a killed earlier attempt is swept (refunded) before this one charges", async () => {
    expect(await _runQueuedAnalysis(row)).toEqual({ ok: true });
    expect(c.sweepStuckJobs).toHaveBeenCalledWith(6 * 60_000, "u1");
    expect(c.sweepStuckJobs.mock.invocationCallOrder[0]).toBeLessThan(c.consume.mock.invocationCallOrder[0]);
    expect(c.markCharged).toHaveBeenCalledWith("job-q");
    expect(c.claimJob).toHaveBeenCalledWith("job-q", "saving");
    expect(c.finishJob).toHaveBeenCalledWith("job-q", "done");
  });
  it("the same job is running elsewhere → try later, no charge", async () => {
    c.restartJob.mockResolvedValue(false);
    expect(await _runQueuedAnalysis(row)).toMatchObject({ ok: false, retry: true });
    expect(c.consume).not.toHaveBeenCalled();
  });
  it("failure: refunded once, job marked failed", async () => {
    c.saveAnalysis.mockRejectedValue(new Error("insert failed"));
    expect(await _runQueuedAnalysis(row)).toMatchObject({ ok: false });
    expect(c.refund).toHaveBeenCalledTimes(1);
    expect(c.finishJob).toHaveBeenCalledWith("job-q", "failed", expect.any(String));
  });
  it("failure whose refund fails: the job stays charged+running so the sweep refunds it", async () => {
    c.saveAnalysis.mockRejectedValue(new Error("insert failed"));
    c.refund.mockResolvedValue(false);
    await _runQueuedAnalysis(row);
    expect(c.finishJob).not.toHaveBeenCalledWith("job-q", "failed", expect.anything());
  });
  it("cancelled by the student meanwhile: no second refund", async () => {
    c.saveAnalysis.mockRejectedValue(new Error("insert failed"));
    c.claimJob.mockImplementation(async (_id: string, m: string) => m === "saving");
    await _runQueuedAnalysis(row);
    expect(c.refund).not.toHaveBeenCalled();
  });
});

describe("an analysis that ends before any charge closes its job (no 6-minute «running», no phantom refund)", () => {
  it("no analyses left (402) → job closed as quota_exceeded, nothing refunded", async () => {
    const h = { ...hooks(), close: vi.fn(async () => true) };
    h.charge.mockResolvedValue(false);
    const res = await run(h);
    expect(res.statusCode).toBe(402);
    expect(h.close).toHaveBeenCalledWith("quota_exceeded");
    expect(h.refund).not.toHaveBeenCalled();
  });
});

describe("charged AI calls end in a refund before Vercel's kill", () => {
  it("/api/ask: a hung AI → refunded (not kept), answered with an error or the queue", async () => {
    process.env.ANALYSIS_BUDGET_MS = "300";
    vi.mocked(engine.freeAnswer).mockImplementationOnce(() => new Promise(() => {}));
    const r = await fetch(`${base}/api/ask`, { method: "POST", headers: authed, body: JSON.stringify({ question: "اشرح قانون أوم" }), signal: AbortSignal.timeout(5000) });
    expect([200, 502]).toContain(r.status);
    expect(c.refund).toHaveBeenCalledWith("u1", "tutor");
  });
  it("runCharged (/api/grade): a hung AI → 502 and the «grade» credit refunded", async () => {
    process.env.ANALYSIS_BUDGET_MS = "300";
    c.fetchUploads.mockResolvedValue([{ buffer: Buffer.from("x"), mimetype: "image/png", originalname: "a.png" }]);
    vi.mocked(engine.gradeAnswer).mockImplementationOnce(() => new Promise(() => {}));
    const r = await fetch(`${base}/api/grade`, { method: "POST", headers: authed, body: JSON.stringify({ files: [{ path: "u1/a.png", mimetype: "image/png", name: "a.png" }], question: "Explain Ohm", marks: 5 }), signal: AbortSignal.timeout(5000) });
    expect(r.status).toBe(502);
    expect(c.refund).toHaveBeenCalledWith("u1", "grade");
  });
});

describe("no provider internals in error responses", () => {
  it("teacher voice failure → «tts_failed», never the provider's message", async () => {
    const r = await fetch(`${base}/api/teacher-voice`, { method: "POST", headers: authed, body: JSON.stringify({ text: "أهلا" }) });
    expect(r.status).toBe(502);
    expect(await r.json()).toEqual({ error: "tts_failed" });
  });
  it("a download failure shows a known code, not the network error", async () => {
    c.fetchUploads.mockRejectedValue(new Error("fetch failed: getaddrinfo ENOTFOUND abc.supabase.co"));
    const r = await fetch(`${base}/api/grade`, { method: "POST", headers: authed, body: JSON.stringify({ files: [{ path: "u1/a.png", mimetype: "image/png", name: "a.png" }], question: "Explain", marks: 5 }) });
    expect(await r.json()).toEqual({ error: "upload_failed" });
  });
});

describe("payment endpoints are limited across serverless instances", () => {
  it("Paymob checkout: the Postgres limit says no → 429", async () => {
    c.rateHit.mockResolvedValue(false);
    const r = await fetch(`${base}/api/pay/paymob`, { method: "POST", headers: authed, body: JSON.stringify({ plan: "all" }) });
    expect(r.status).toBe(429);
    expect(c.rateHit).toHaveBeenCalledWith("paymob:u1", 3600, 12);
  });
  it("parent pay: the Postgres limit says no → 429, nothing inserted", async () => {
    c.rateHit.mockResolvedValue(false);
    const token = parent.parentToken("11111111-2222-3333-4444-555555555555");
    const r = await fetch(`${base}/api/parent/${token}/pay`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({}) });
    expect(r.status).toBe(429);
    expect(fake.queries.some((q) => q.table === "payments" && q.op === "insert")).toBe(false);
  });
});

describe("the cron keeps going when the reminders part fails", () => {
  it("reminders throwing → 200 with remindersError, the rest still ran", async () => {
    c.reminderData.mockRejectedValue(new Error("reminders profiles: timeout"));
    const r = await fetch(`${base}/api/cron/reminders`, { headers: { authorization: "Bearer cron-test" } });
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body.remindersError).toMatch(/timeout/);
    expect(body).toHaveProperty("room");
    expect(body).toHaveProperty("queued");
  });
});

describe("queued retry that runs out of time is retried later, not given up", () => {
  it("our own budget aborting the AI (AnalysisError «aborted») counts as a timeout", async () => {
    const row = { id: "q1", user_id: "u1", job_id: "job-t", refs: [{ path: "u1/a.txt", mimetype: "text/plain", name: "a.txt" }], meta: meta as unknown as Record<string, unknown>, attempts: 1 };
    c.loadAnalysis.mockResolvedValue(null);
    c.restartJob.mockResolvedValue(true);
    c.fetchUploads.mockResolvedValue(files);
    vi.mocked(engine.analyze).mockImplementationOnce((_f, _m, signal) => new Promise((_ok, bad) => signal!.addEventListener("abort", () => bad(new engine.AnalysisError("aborted", "Cancelled")))));
    // Budget already spent: the abort fires at the 30 s minimum.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const p = _runQueuedAnalysis(row, Date.now() - 10 * 60_000);
      await vi.advanceTimersByTimeAsync(31_000);
      expect(await p).toMatchObject({ ok: false, retry: true, code: expect.stringMatching(/^timeout/) });
      expect(c.refund).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

/* ───────── «⏳ مراحل التحليل الحقيقية» ───────── */
describe("real analysis stages", () => {
  it("a run that works writes extracting → exercises → done, in order", async () => {
    const stages: string[] = [];
    const h = { ...hooks(), stage: (u: { stage: string }) => { stages.push(u.stage); } };
    const res = await run(h as never);
    expect(res.statusCode).toBe(200);
    expect(stages).toEqual(["extracting", "exercises", "done"]);
  });
  it("a busy-AI failure that went to the queue says «queued»; any other failure says «failed»", async () => {
    const { AnalysisError } = engine;
    const an = vi.mocked(engine.analyze);
    an.mockRejectedValueOnce(new AnalysisError("rate_limited", "all busy"));
    const q: string[] = [];
    await run({ ...hooks(), onFail: async () => "queued", stage: (u: { stage: string }) => { q.push(u.stage); } } as never);
    expect(q.at(-1)).toBe("queued");
    an.mockRejectedValueOnce(new AnalysisError("unreadable", "nothing"));
    const f: string[] = [];
    await run({ ...hooks(), onFail: async () => null, stage: (u: { stage: string }) => { f.push(u.stage); } } as never);
    expect(f.at(-1)).toBe("failed");
  });
  it("/api/analyze/progress shows a student only their own job", async () => {
    const { setStage } = await import("./jobProgress.js");
    setStage("job-own-1", "u1", { stage: "first_part", part: 1, parts: 3, topics: ["قانون أوم"] });
    c.userFrom.mockResolvedValue({ id: "u1" });
    const mine = await (await fetch(`${base}/api/analyze/progress?id=job-own-1`, { headers: authed })).json() as Record<string, unknown>;
    expect(mine).toMatchObject({ stage: "first_part", part: 1, parts: 3, topics: ["قانون أوم"] });
    c.userFrom.mockResolvedValue({ id: "u2" });
    const other = await (await fetch(`${base}/api/analyze/progress?id=job-own-1`, { headers: authed })).json();
    expect(other).toEqual({ stage: null });
    c.userFrom.mockResolvedValue(null);
    expect((await fetch(`${base}/api/analyze/progress?id=job-own-1`, { headers: authed })).status).toBe(401);
  });
});

describe("📱 sign-up by phone number (no SMS)", () => {
  it("a phone makes the internal address; same number again → exists; a bad number → bad_phone", async () => {
    const made = new Set<string>();
    const createUser = vi.fn(async ({ email }: { email: string }) => {
      if (made.has(email)) return { error: { message: "User already registered" } };
      made.add(email);
      return { error: null };
    });
    (fake.db as unknown as { auth: unknown }).auth = { admin: { createUser } };
    const post = (body: unknown) => fetch(`${base}/api/signup`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    let r = await post({ phone: "01012345678", password: "secret1" });
    expect(r.status).toBe(200);
    expect(createUser.mock.calls[0][0]).toMatchObject({ email: "p201012345678@phone.gaddedhaeg.com", email_confirm: true, user_metadata: { signup: "phone" } });
    r = await post({ phone: "+20 101 234 5678", password: "secret1" });
    expect(r.status).toBe(409);
    r = await post({ phone: "0551234567", password: "secret1" });
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: "bad_phone" });
    // Nobody can claim a phone account's address by typing it as an email.
    r = await post({ email: "p201099999999@phone.gaddedhaeg.com", password: "secret1" });
    expect(r.status).toBe(400);
    // Email sign-up still works as before.
    r = await post({ email: "a@b.com", password: "secret1" });
    expect(r.status).toBe(200);
    // An older email account already saved this number → no 2nd empty account.
    const db = fake.db as unknown as { from: (t: string) => unknown };
    const orig = db.from;
    db.from = (t: string) => t === "profiles" ? { select: () => ({ eq: (_c: string, v: string) => ({ limit: async () => ({ data: v === "+201122334455" ? [{ email: "old@gmail.com" }] : [] }) }) }) } : orig(t);
    try {
      const calls = createUser.mock.calls.length;
      r = await post({ phone: "01122334455", password: "secret1" });
      expect(r.status).toBe(409);
      expect(await r.json()).toEqual({ error: "phone_on_email" });
      expect(createUser.mock.calls.length).toBe(calls);
    } finally { db.from = orig; }
  });
});

describe("🔑 admin temp password for a phone account", () => {
  it("only phone accounts; the new password goes to Supabase and back to the admin once", async () => {
    c.profileOf.mockImplementation(async (id: string) => id === "11111111-1111-4111-8111-111111111111"
      ? { role: "student", email: "p201012345678@phone.gaddedhaeg.com", status: "active" }
      : id === "22222222-2222-4222-8222-222222222222" ? { role: "student", email: "a@b.com", status: "active" } : { role: "admin", status: "active" });
    c.userFrom.mockResolvedValue({ id: "admin1", email: "admin@x.com" });
    const updateUserById = vi.fn(async () => ({ error: null }));
    (fake.db as unknown as { auth: unknown }).auth = { admin: { updateUserById } };
    const post = (id: string) => fetch(`${base}/api/admin/students/${id}`, { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer t" }, body: JSON.stringify({ action: "temp_password" }) });
    let r = await post("11111111-1111-4111-8111-111111111111");
    const j = await r.json() as { password?: string };
    expect(r.status, JSON.stringify(j)).toBe(200);
    expect(j.password).toMatch(/^\d{8}$/);
    expect(updateUserById).toHaveBeenCalledWith("11111111-1111-4111-8111-111111111111", { password: j.password });
    r = await post("22222222-2222-4222-8222-222222222222");
    expect(r.status).toBe(400);
  });
});
