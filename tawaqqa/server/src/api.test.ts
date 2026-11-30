import { describe, expect, it, beforeAll } from "vitest";
import type { AddressInfo } from "node:net";

process.env.NODE_ENV = "test";
process.env.MOCK_AI = "1";
process.env.QUOTA_FILE = `/tmp/tawaqqa-quota-${process.pid}.json`;
process.env.REPORTS_FILE = `/tmp/tawaqqa-reports-${process.pid}.jsonl`;
const { default: app } = await import("./index.js");

let base = "";
beforeAll(() => {
  const srv = app.listen(0);
  base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
});

const meta = { level: "university", track: "Engineering", subject: "Physics 101", lang: "ar", files: [{ kind: "lecture" }], hints: "" };

async function post(device: string) {
  const fd = new FormData();
  fd.append("meta", JSON.stringify(meta));
  fd.append("files", new Blob(["Ohm's law lecture notes"], { type: "text/plain" }), "l1.txt");
  return fetch(`${base}/api/analyze`, { method: "POST", body: fd, headers: { "x-device-id": device } });
}

describe("api", () => {
  it("analyzes in demo mode and enforces the free quota", async () => {
    const r1 = await post("device-test-0001");
    expect(r1.status).toBe(200);
    const body = await r1.json();
    expect(body.result.topics.length).toBeGreaterThan(3);
    expect(body.result.mock_exam.questions.length).toBeGreaterThan(0);
    expect(body.result.disclaimer).toMatch(/ضمان/);
    expect((await post("device-test-0001")).status).toBe(200);
    expect((await post("device-test-0001")).status).toBe(402);
  });

  it("rejects unsupported file types instead of silently dropping them", async () => {
    const fd = new FormData();
    fd.append("meta", JSON.stringify({ ...meta, files: [{ kind: "lecture" }] }));
    fd.append("files", new Blob(["x"], { type: "image/heic" }), "a.heic");
    const r = await fetch(`${base}/api/analyze`, { method: "POST", body: fd, headers: { "x-device-id": "device-test-0002" } });
    expect(r.status).toBe(415);
    expect(await r.json()).toEqual({ error: "unsupported_type" });
  });

  it("rejects metadata that does not match the files", async () => {
    const fd = new FormData();
    fd.append("meta", JSON.stringify({ ...meta, files: [{ kind: "lecture" }, { kind: "past_exam" }] }));
    fd.append("files", new Blob(["notes"], { type: "text/plain" }), "a.txt");
    const r = await fetch(`${base}/api/analyze`, { method: "POST", body: fd, headers: { "x-device-id": "device-test-0003" } });
    expect(r.status).toBe(400);
  });

  it("limits free analyses per IP even with fresh device ids", async () => {
    const codes: number[] = [];
    for (let i = 0; i < 6; i++) codes.push((await post(`spoofed-device-${i}xx`)).status);
    expect(codes).toContain(429);
  });

  it("returns JSON (not HTML) for malformed report bodies", async () => {
    const r = await fetch(`${base}/api/report`, { method: "POST", headers: { "content-type": "application/json" }, body: "{bad" });
    expect(r.status).toBe(400);
    expect(r.headers.get("content-type")).toMatch(/json/);
  });

  it("rejects missing device id", async () => {
    const r = await fetch(`${base}/api/quota`);
    expect(r.status).toBe(400);
  });
});
