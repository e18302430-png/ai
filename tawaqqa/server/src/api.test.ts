import { describe, expect, it, beforeAll } from "vitest";
import type { AddressInfo } from "node:net";

process.env.NODE_ENV = "test";
process.env.MOCK_AI = "1";
process.env.FREE_ANALYSES = "2";
process.env.QUOTA_FILE = `/tmp/tawaqqa-quota-${process.pid}.json`;
process.env.REPORTS_FILE = `/tmp/tawaqqa-reports-${process.pid}.jsonl`;
process.env.CHALLENGES_FILE = `/tmp/tawaqqa-ch-${process.pid}.json`;
process.env.SUGGESTIONS_FILE = `/tmp/tawaqqa-sg-${process.pid}.json`;
process.env.BANK_DIR = `/tmp/tawaqqa-bank-${process.pid}`;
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
  it("auto language mode resolves from the material and is stored on the result", async () => {
    const fd = new FormData();
    fd.append("meta", JSON.stringify({ ...meta, lang: "ar", out: "auto", university_id: "cairo", faculty_id: "eng" }));
    fd.append("files", new Blob(["notes"], { type: "text/plain" }), "l1.txt");
    const r = await fetch(`${base}/api/analyze`, { method: "POST", body: fd, headers: { "x-device-id": "device-langmode-1" } });
    expect(r.status).toBe(200);
    const { result } = await r.json();
    expect(result.meta.mode).toBe("ar"); // demo material is Arabic
    expect(result.meta.faculty_id).toBe("eng");
  });

  it("analyzes in demo mode and enforces the free quota", async () => {
    const r1 = await post("device-test-0001");
    expect(r1.status).toBe(200);
    const body = await r1.json();
    expect(body.result.topics.length).toBeGreaterThan(3);
    expect(body.result.examPapers.length).toBeGreaterThan(1);
    expect(body.result.examPapers[0].questions[0].summary).toBeTruthy();
    expect(body.result.examPapers[0].withoutPaper.map((topic: { rank: number }) => topic.rank))
      .toEqual(body.result.topics.map((_: unknown, index: number) => index + 1));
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

  it("class challenge: never leaks answers, scores server-side, ranks attempts", async () => {
    const q = (i: number) => ({ n: i, topic_id: "t1", type: "mcq", prompt: `Q${i}`, options: ["a", "b", "c", "d"], correct_option: i % 4, model_answer: `ans${i}`, marks: 1 });
    const create = await fetch(`${base}/api/challenges`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-device-id": "device-test-0009" },
      body: JSON.stringify({ analysisId: "x", subject: "Physics", questions: [1, 2, 3, 4].map(q) }),
    });
    expect(create.status).toBe(200);
    const { id } = await create.json();

    const pub = await (await fetch(`${base}/api/challenges/${id}`)).json();
    expect(pub.questions).toHaveLength(4);
    expect(JSON.stringify(pub)).not.toMatch(/ans1|correct/);

    const attempt = (name: string, answers: number[]) =>
      fetch(`${base}/api/challenges/${id}/attempt`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, answers, seconds: 30 }) }).then((r) => r.json());
    const a = await attempt("Mona", [1, 2, 3, 0]);
    expect(a.score).toBe(4);
    const b = await attempt("Omar", [0, 0, 0, 0]);
    expect(b.score).toBe(1);
    expect(b.rank).toBe(2);
    expect(b.board[0].name).toBe("Mona");
  });

  it("scan returns clean notes (demo)", async () => {
    const fd = new FormData();
    fd.append("lang", "ar");
    fd.append("files", new Blob(["x"], { type: "image/png" }), "p1.png");
    const r = await fetch(`${base}/api/scan`, { method: "POST", body: fd, headers: { "x-device-id": "device-test-0010" } });
    expect(r.status).toBe(200);
    const { notes } = await r.json();
    expect(notes.sections.length).toBeGreaterThan(0);
  });

  it("suggestions: parents can post without an account, one vote per visitor", async () => {
    const post = await fetch(`${base}/api/suggestions`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-visitor-id": "parent-1" },
      body: JSON.stringify({ author_name: "أم أحمد", role: "parent", category: "feature", title: "تقرير شهري مطبوع للأهل" }),
    });
    expect(post.status).toBe(200);
    const { item } = await post.json();
    expect(item.votes).toBe(1);
    expect(item.voted).toBe(true);
    const vote = (v: string) => fetch(`${base}/api/suggestions/${item.id}/vote`, { method: "POST", headers: { "x-visitor-id": v } }).then((r) => r.json());
    expect((await vote("student-2")).votes).toBe(2);
    expect((await vote("student-2")).votes).toBe(1); // toggle off
    const list = await (await fetch(`${base}/api/suggestions?sort=top`, { headers: { "x-visitor-id": "parent-1" } })).json();
    expect(list.items[0].title).toContain("تقرير");
    expect(list.items[0].voted).toBe(true);
    expect(JSON.stringify(list)).not.toContain("author_id");
    const spam = await fetch(`${base}/api/suggestions`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ author_name: "x", role: "other", category: "other", title: "visit https://spam.example" }) });
    expect(spam.status).toBe(400);
  });

  it("free tutor: 3 welcome questions, then 1 per day, then the paywall", async () => {
    const ask = () =>
      fetch(`${base}/api/tutor`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-device-id": "device-tutor-01" },
        body: JSON.stringify({ analysisId: "a", context: "Course: Physics\n- Ohm's law", history: [], question: "اشرحلي قانون أوم", lang: "ar" }),
      });
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) codes.push((await ask()).status);
    expect(codes).toEqual([200, 200, 200, 200, 402]);
  });

  it("open box «اسأل أي حاجة»: answers any task and shares the tutor quota", async () => {
    const ask = (question: string) =>
      fetch(`${base}/api/ask`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-device-id": "device-ask-0001" },
        body: JSON.stringify({ question, history: [], lang: "ar" }),
      });
    expect((await ask("x")).status).toBe(400);
    const r = await ask("اكتبلي برجراف إنجليزي عن التمريض");
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j.text).toContain("برجراف");
    expect(j.quota).toBeTruthy();
    expect(j.via).toBe("model"); // Ch.4–6: every answer says which ladder step served it
  });

  it("exam bank: contribute, search by faculty+subject, fetch into an analysis", async () => {
    const fd = new FormData();
    fd.append("meta", JSON.stringify({ level: "university", university_id: "cairo", faculty_id: "nurs", subject: "تمريض باطني", professor: "د. منى", year: "2024", term: "final" }));
    fd.append("file", new Blob(["%PDF-1.4 fake"], { type: "application/pdf" }), "exam.pdf");
    const up = await fetch(`${base}/api/bank`, { method: "POST", body: fd, headers: { "x-device-id": "device-bank-01" } });
    expect(up.status).toBe(200);
    const { item } = await up.json();
    const found = await (await fetch(`${base}/api/bank?level=university&university=cairo&faculty=nurs&subject=${encodeURIComponent("التمريض الباطني")}`)).json();
    expect(found.items.map((x: { id: string }) => x.id)).toContain(item.id);
    expect(JSON.stringify(found)).not.toContain("storage_path");
    const none = await (await fetch(`${base}/api/bank?university=cairo&faculty=eng`)).json();
    expect(none.items).toHaveLength(0);
    const file = await fetch(`${base}/api/bank/${item.id}/file`, { headers: { "x-device-id": "device-bank-02" } });
    expect(file.status).toBe(200);
    expect(file.headers.get("content-type")).toContain("application/pdf");
  });

  it("«مراحل المهم»: one stage = lesson + picture + checked questions (demo), counted like a tutor question", async () => {
    const st = (body: object) => fetch(`${base}/api/level`, { method: "POST", headers: { "content-type": "application/json", "x-device-id": "device-lv-001" }, body: JSON.stringify(body) });
    const r = await st({ analysisId: "a", topicId: "t1", context: "Course: Physics\n- Ohm's law", topic: "قانون أوم", keyPoints: ["V = IR"], level: "thanaweya", lang: "ar" });
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j.level.explain.length).toBeGreaterThan(10);
    expect(["compare", "steps", "analogy", "poster"]).toContain(j.level.visual.kind);
    expect(j.level.questions.length).toBeGreaterThanOrEqual(3);
    expect(j.quota).toBeTruthy();
    expect((await st({ analysisId: "a", topicId: "t1", lang: "ar" })).status).toBe(400); // no material
  });

  it("question bank, book summary and handwritten grading (demo) + free limits", async () => {
    const qb = (dev: string) =>
      fetch(`${base}/api/qbank`, { method: "POST", headers: { "content-type": "application/json", "x-device-id": dev }, body: JSON.stringify({ analysisId: "a", context: "Course: Nursing\n- shock", level: "university", track: "تمريض", count: 10, lang: "ar" }) });
    const r1 = await qb("device-qb-001");
    expect(r1.status).toBe(200);
    expect((await r1.json()).questions[0].type).toBe("case"); // nursing → clinical case
    expect((await qb("device-qb-001")).status).toBe(402); // free: 1 set

    const book = new FormData();
    book.append("meta", JSON.stringify({ lang: "ar", topicNames: ["قانون أوم"] }));
    book.append("files", new Blob(["%PDF fake"], { type: "application/pdf" }), "book.pdf");
    const b = await fetch(`${base}/api/book`, { method: "POST", body: book, headers: { "x-device-id": "device-bk-001" } });
    expect(b.status).toBe(200);
    expect((await b.json()).book.chapters.length).toBeGreaterThan(0);

    const g = new FormData();
    g.append("meta", JSON.stringify({ question: "احسب فرق الجهد", modelAnswer: "20 فولت", marks: 4, lang: "ar" }));
    g.append("files", new Blob(["x"], { type: "image/png" }), "answer.png");
    const gr = await fetch(`${base}/api/grade`, { method: "POST", body: g, headers: { "x-device-id": "device-gr-001" } });
    expect(gr.status).toBe(200);
    const { grade } = await gr.json();
    expect(grade.max).toBe(4);
    expect(grade.score).toBeLessThanOrEqual(4);
  });

  it("recorded lecture → transcript → notes with emphasis (demo); consent required; one free", async () => {
    const send = (device: string, consent: boolean, type = "audio/webm") => {
      const fd = new FormData();
      fd.append("meta", JSON.stringify({ subject: "Biology", lang: "mixed", consent }));
      fd.append("audio", new Blob([new Uint8Array(2048)], { type }), "lec.webm");
      return fetch(`${base}/api/lecture`, { method: "POST", body: fd, headers: { "x-device-id": device } });
    };
    expect((await send("device-lecture-01", false)).status).toBe(400);
    expect((await send("device-lecture-01", true, "application/zip")).status).toBe(415);
    const r = await send("device-lecture-01", true);
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body.transcript.segments.length).toBeGreaterThan(2);
    expect(body.notes.emphasis.length).toBeGreaterThan(0);
    expect(body.notes.emphasis[0].time).toMatch(/^\d\d:\d\d$/);
    expect(body.notes.mind_map.branches.length).toBeGreaterThan(2);
    expect(body.notes.quiz[0].options).toHaveLength(4);
    expect(body.notes.podcast.length).toBeGreaterThan(4);
    expect((await send("device-lecture-01", true)).status).toBe(402);
  });

  it("lecture studio from a PDF: sections, mind map, quiz, podcast", async () => {
    const fd = new FormData();
    fd.append("meta", JSON.stringify({ subject: "Biology", lang: "mixed" }));
    fd.append("files", new Blob(["%PDF-1.4 lecture"], { type: "application/pdf" }), "lec1.pdf");
    const r = await fetch(`${base}/api/lecture-doc`, { method: "POST", body: fd, headers: { "x-device-id": "device-lecdoc-01" } });
    expect(r.status).toBe(200);
    const { notes } = await r.json();
    expect(notes.tldr).toHaveLength(3);
    expect(notes.sections[0].simple.length).toBeGreaterThan(10);
  });

  it("health lists connected services; podcast voice falls back cleanly when not configured", async () => {
    const h = await (await fetch(`${base}/api/health`)).json();
    expect(h.services).toMatchObject({ supabase: false, claude: false, voice: false });
    const r = await fetch(`${base}/api/podcast-audio`, { method: "POST", headers: { "content-type": "application/json", "x-device-id": "device-voice-0001" }, body: JSON.stringify({ lines: [{ speaker: "A", line: "أهلًا" }] }) });
    expect(r.status).toBe(503);
    expect((await r.json()).error).toBe("tts_unconfigured");
  });

  it("rejects missing device id", async () => {
    const r = await fetch(`${base}/api/quota`);
    expect(r.status).toBe(400);
  });
});

describe("/api/learn (zero-upload, demo AI)", () => {
  const learn = (device: string, body: unknown) => fetch(`${base}/api/learn`, { method: "POST", headers: { "content-type": "application/json", "x-device-id": device }, body: JSON.stringify(body) });
  it("saves each diagnostic answer and reveals the grade only after completion", async () => {
    const exp = await learn("dev-learn-1", { action: "explain", system: "thanaweya", subject: "فيزياء", lesson: "قانون أوم" });
    expect(exp.status).toBe(200);
    expect((await exp.json()).text).toContain("شرح عام");
    const quiz = await learn("dev-learn-1", { action: "quiz", system: "university", subject: "Anatomy" });
    expect(quiz.status).toBe(200);
    const body = await quiz.json();
    expect(body.quiz.questions.length).toBeGreaterThanOrEqual(2);
    expect(body.quiz.id).toBeTruthy();
    expect(JSON.stringify(body.quiz)).not.toMatch(/correct_option|explanation/);
    const activeBefore = await fetch(`${base}/api/learn/quiz/active`, { headers: { "x-device-id": "dev-learn-1" } });
    expect(activeBefore.status).toBe(200);
    const activeBody = await activeBefore.json();
    expect(activeBody.attempt.quiz.id).toBe(body.quiz.id);
    expect(activeBody.attempt.answers).toEqual(Array(body.quiz.questions.length).fill(null));
    let last: any;
    for (let i = 0; i < body.quiz.questions.length; i++) {
      const answer = await fetch(`${base}/api/learn/quiz/${body.quiz.id}/answer`, {
        method: "POST", headers: { "content-type": "application/json", "x-device-id": "dev-learn-1" },
        body: JSON.stringify({ index: i, choice: i % 4 }),
      });
      expect(answer.status).toBe(200);
      last = await answer.json();
      if (i === 0) {
        const resumed = await fetch(`${base}/api/learn/quiz/active`, { headers: { "x-device-id": "dev-learn-1" } });
        const resumedBody = await resumed.json();
        expect(resumedBody.attempt.answers[0]).toBe(0);
      }
      if (i < body.quiz.questions.length - 1) expect(last.status).toBe("saved");
    }
    expect(last.status).toBe("completed");
    expect(last.result.total).toBe(body.quiz.questions.length);
    expect(last.result.results).toHaveLength(body.quiz.questions.length);
  });
  it("blocks Azhar sharia subjects in general mode", async () => {
    const r = await learn("dev-learn-2", { action: "concepts", system: "azhar", subject: "الفقه" });
    expect(r.status).toBe(422);
  });
});
