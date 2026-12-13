import { beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => new Map<string, string>());
vi.mock("./agent/aiCache.js", () => ({
  cacheGet: async (k: string) => store.get(k) ?? null,
  cachePut: async (k: string, v: string) => { store.set(k, v.slice(0, 12000)); },
  cacheDrop: async (k: string) => { store.delete(k); },
}));
import { askedOn, forgetPack, getPack, packJson, packKey, packToBoard, studyNext, studyList } from "./agent/brainStudy.js";
import type { AnalysisResult, Stage } from "./schemas.js";

const topic = (id: string, name: string, p: number) => ({ id, name, probability: p, key_points: [`${name} نقطة`] });
const mk = (id: string) => ({ id, meta: { subject: "فيزياء", level: "thanaweya", track: "علمي" }, course_title: "فيزياء", topics: [topic("t1", "الحث", 0.4), topic("t2", "قانون أوم", 0.9), topic("t3", "التوازي", 0.7)] }) as unknown as AnalysisResult;
const stage = (n: string): Stage => ({ explain: `${n} بيتشرح هنا. وده السطر التاني.`, example: "مثال محلول.", visual: { kind: "steps", title: "", left: "", right: "", rows: [], steps: ["اكتب المعطيات", "طبّق القانون"], everyday: "", pairs: [], cards: [] }, questions: [{ stem: "س؟", options: ["أ", "ب", "ج", "د"], answer: "أ", correct_option: 0, why: "علشان كده" }] });

describe("المخ بيذاكر (brain study)", () => {
  beforeEach(() => store.clear());

  it("studies the most likely topics first, one per call, and stops when done", async () => {
    const a = mk("A");
    const learn = vi.fn(async (t: { name: string }) => stage(t.name));
    expect(studyList(a, 2).map((t) => t.name)).toEqual(["قانون أوم", "التوازي"]);
    expect(await studyNext(a, "ar", 2, learn)).toMatchObject({ studied: "قانون أوم", done: 1, total: 2 });
    expect(await studyNext(a, "ar", 2, learn)).toMatchObject({ studied: "التوازي", done: 2, total: 2 });
    expect(await studyNext(a, "ar", 2, learn)).toMatchObject({ studied: null, done: 2 });
    expect(learn).toHaveBeenCalledTimes(2);
  });

  it("another student with the same material reuses what the brain studied (content hash, not the student)", async () => {
    const learn = vi.fn(async (t: { name: string }) => stage(t.name));
    await studyNext(mk("A"), "ar", 1, learn);
    expect(await studyNext(mk("B-other-student"), "ar", 1, learn)).toMatchObject({ studied: null, done: 1 });
    expect(learn).toHaveBeenCalledTimes(1);
    expect(packKey(mk("A"), topic("x", "قانون أوم", 1), "ar")).not.toBe(packKey(mk("A"), topic("x", "قانون أوم", 1), "en"));
  });

  it("turns a pack into a smart-board answer without AI", () => {
    const b = packToBoard(topic("t2", "قانون أوم", 0.9), stage("قانون أوم"), "ar");
    expect(b.startsWith("📋 السبورة\n# قانون أوم\n1. ")).toBe(true);
    expect(b).toContain("اكتب المعطيات");
    expect(b).toContain("💡 مثال: مثال محلول.");
    expect(b).toContain("✅ الخلاصة: قانون أوم نقطة");
    expect(b.trim().endsWith("؟")).toBe(true);
  });

  it("a huge pack still fits the cache and reads back (no endless re-study)", async () => {
    const a = mk("A");
    const big = stage("قانون أوم");
    big.explain = "شرح طويل جدا. ".repeat(900);
    big.questions = Array.from({ length: 8 }, () => ({ stem: "س طويل ".repeat(200), options: ["أ", "ب", "ج", "د"], answer: "أ", correct_option: 0, why: "سبب ".repeat(300) }));
    expect(packJson(big).length).toBeLessThanOrEqual(12000);
    const learn = vi.fn(async () => big);
    await studyNext(a, "ar", 1, learn);
    expect(await getPack(a, a.topics[1], "ar")).not.toBeNull();
    expect(await studyNext(a, "ar", 1, learn)).toMatchObject({ studied: null });
    expect(learn).toHaveBeenCalledTimes(1);
  });

  it("a reported wrong lesson is forgotten so the brain studies it again", async () => {
    const a = mk("A");
    const learn = vi.fn(async (t: { name: string }) => stage(t.name));
    await studyNext(a, "ar", 1, learn);
    const t = a.topics[1];
    const board = packToBoard(t, (await getPack(a, t, "ar"))!, "ar");
    expect(await forgetPack(a, "إجابة عادية مش من السبورة")).toBe(false);
    expect(await forgetPack(a, board)).toBe(true);
    expect(await getPack(a, t, "ar")).toBeNull();
  });

  it("studies what the doctor repeats first, around his own questions", async () => {
    const a = mk("A");
    (a.topics[0] as { times_asked: number }).times_asked = 4; // «الحث»: probability 0.4 but asked in 4 exams
    (a as { examPapers: unknown }).examPapers = [
      { label: "2023", withoutPaper: [], questions: [{ summary: "احسب القوة الدافعة المستحثة", topic_ids: ["t1"], type: "problem", marks: 5 }] },
      { label: "2024", withoutPaper: [], questions: [{ summary: "احسب القوة الدافعة المستحثة", topic_ids: ["t1"], type: "problem", marks: 5 }, { summary: "عرّف الحث الذاتي", topic_ids: ["t1"], type: "short", marks: 2 }] },
    ];
    expect(studyList(a, 3)[0].name).toBe("الحث");
    expect(askedOn(a, { id: "t1" })).toEqual(["احسب القوة الدافعة المستحثة (×2)", "عرّف الحث الذاتي"]);
    expect(askedOn(a, { id: "t2" })).toEqual([]);
    const b = packToBoard(a.topics[0], stage("الحث"), "ar", askedOn(a, a.topics[0]));
    expect(b).toContain("⚠️ الدكتور سأل فيها قبل كده: «احسب القوة الدافعة المستحثة (×2)»");
  });
});
