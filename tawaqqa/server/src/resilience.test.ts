/**
 * Ch.40 — resilience: every AI provider down at once (Gemini + the free chain: 429, 500, network error).
 * The platform must keep answering with clear JSON (queued / busy / saved), never a crash page, never an
 * invented answer, and the zero-AI routes must keep working.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { AddressInfo } from "node:net";

process.env.NODE_ENV = "test";
delete process.env.MOCK_AI;
process.env.GEMINI_API_KEY = "test-gemini";
process.env.GROQ_API_KEY = "test-groq";
// The last rung (Claude) is not configured on the platform; the CI shell may carry its own keys — drop them.
for (const k of Object.keys(process.env)) if (/^(ANTHROPIC_|CLAUDE_CODE_)/.test(k)) delete process.env[k];
process.env.QUOTA_FILE = `/tmp/tawaqqa-res-quota-${process.pid}.json`;
process.env.REPORTS_FILE = `/tmp/tawaqqa-res-reports-${process.pid}.jsonl`;
process.env.SUGGESTIONS_FILE = `/tmp/tawaqqa-res-sg-${process.pid}.json`;
process.env.BANK_DIR = `/tmp/tawaqqa-res-bank-${process.pid}`;

const realFetch = globalThis.fetch;
let outside = 0;
let mode: "429" | "500" | "throw" = "429";
vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  if (url.startsWith("http://127.0.0.1")) return realFetch(input, init);
  outside++;
  if (mode === "throw") throw new TypeError("fetch failed");
  return new Response(JSON.stringify({ error: { code: Number(mode), message: "down" } }), { status: Number(mode), headers: { "content-type": "application/json" } });
});

const { default: app } = await import("./index.js");
let base = "";
let srv: ReturnType<typeof app.listen>;
beforeAll(() => { srv = app.listen(0); base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`; });
afterAll(() => { srv.close(); vi.unstubAllGlobals(); });

const ask = (device: string, question: string) => fetch(`${base}/api/ask`, { method: "POST", headers: { "content-type": "application/json", "x-device-id": device }, body: JSON.stringify({ question, history: [], lang: "ar" }) });

describe("Ch.40 — all AI providers down", () => {
  for (const m of ["429", "500", "throw"] as ("429" | "500" | "throw")[]) {
    it(`«اسأل» answers with JSON, no invented text (${m})`, async () => {
      mode = m;
      const r = await ask(`device-res-${m}-0001`, "اشرحلي قانون أوم ببساطة");
      const j = await r.json() as Record<string, unknown>;
      console.log("ask", m, r.status, JSON.stringify(j).slice(0, 200));
      expect(r.status === 503 || r.status < 500).toBe(true);
      expect(r.headers.get("content-type") ?? "").toContain("json");
      // Either kept for later («📬») or a clear busy code — never a made-up explanation.
      expect(j.queued === true || typeof j.error === "string" || j.cached === true).toBe(true);
    }, 60_000);
  }

  it("an analysis does not crash: queued or a clear busy code", async () => {
    mode = "429";
    const fd = new FormData();
    fd.append("meta", JSON.stringify({ level: "university", track: "Engineering", subject: "Physics 101", lang: "ar", files: [{ kind: "lecture" }], hints: "" }));
    fd.append("files", new Blob(["Ohm's law: V = I R. ".repeat(200)], { type: "text/plain" }), "l1.txt");
    const t0 = Date.now();
    const r = await fetch(`${base}/api/analyze`, { method: "POST", body: fd, headers: { "x-device-id": "device-res-an-0001" } });
    console.log("analyze", r.status, Math.round((Date.now() - t0) / 1000) + "s", (await r.clone().text()).slice(0, 200), "outside calls", outside);
    const j = await r.json() as Record<string, unknown>;
    // A clear busy code fast (refunded), never a hang or a crash page; the free analysis comes back.
    expect(r.status === 503 || r.status < 500).toBe(true);
    expect(Date.now() - t0).toBeLessThan(60_000);
    expect(r.headers.get("content-type") ?? "").toContain("json");
    expect(typeof j.error === "string" || j.result !== undefined).toBe(true);
    const q = await (await fetch(`${base}/api/quota`, { headers: { "x-device-id": "device-res-an-0001" } })).json() as Record<string, unknown>;
    expect((q.analysis as { used: number }).used).toBe(0); // the failed analysis was given back
  }, 400_000);

  it("zero-AI routes keep working: health and the bank", async () => {
    const before = outside;
    expect((await fetch(`${base}/api/health`)).status).toBe(200);
    const b = await fetch(`${base}/api/bank?level=thanaweya&subject=فيزياء`, { headers: { "x-device-id": "device-res-bank-01" } });
    expect(b.status).toBe(200);
    expect(outside - before).toBe(0);
  });
});
